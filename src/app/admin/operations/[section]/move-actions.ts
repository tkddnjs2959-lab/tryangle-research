'use server';
import { revalidatePath } from 'next/cache';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { koreanToday, uuid, validDate } from '@/lib/learning';
import { readableError } from '@/lib/action-result';
import { mondayOf, validWeeklySchedule, type WeeklySlot } from '@/lib/recurring-schedule';
import { addMinutes, duration, overlaps, plusDays, shortDay, weekday } from './schedule-view';

type Place = { date: string; start: string; end: string; source: string; key: string | null };
type Weekly = { slots: WeeklySlot[]; effectiveOn: string };
/** 되돌리기에 필요한 이동 전후 상태 */
export type MovedRow = {
  id: string; studentId: string; from: Place; to: Place;
  /** 이번 이동으로 새로 만든 주차 예외 */
  exceptions: { week: string; slot: string }[];
  weekly?: { from: Weekly; to: Weekly };
  /** 옮기기 전 자리에 같은 선생님의 다른 수업이 함께 있었는지 */
  shared?: boolean;
};
export type MoveResult = { ok: boolean; message: string; undo?: MovedRow[] };

const time = /^([01]\d|2[0-3]):[0-5]\d$/;
const path = '/admin/operations/schedule';
const refresh = () => { for (const target of [path, '/admin/coaching', '/learning', '/trainer']) revalidatePath(target); };

async function requireManager() {
  const admin = await currentAdminIdentity();
  if (!admin || !['owner', 'admin'].includes(admin.role)) throw new Error('관리자 로그인이 필요합니다. 다시 로그인해 주세요.');
}

async function requireOpen(days: string[]) {
  const keys = days.flatMap(day => [day.slice(0, 7), mondayOf(day)]);
  const closed = await db().from('schedule_period_closures').select('period_key').in('period_key', keys).limit(1);
  if (closed.error) throw new Error('마감 상태를 확인하지 못했습니다.');
  if (closed.data.length) throw new Error('마감된 시간표는 수정할 수 없습니다.');
}

type Taken = { student_id: string; start: string; end: string; teacher: string };
type Mover = { students: string[]; pair: boolean; start: string; end: string; teacher: string };
/** 같은 학생이나 같은 선생님의 수업과 겹치면 안내 문구를, 괜찮으면 null을 준다. 2:1 빈자리는 합칠 수 있다. */
function conflict(mover: Mover, taken: Taken[], pairIds: Set<string>) {
  const busy = taken.filter(row => overlaps(row, mover));
  if (busy.some(row => mover.students.includes(row.student_id))) return '이 학생의 다른 수업이 이미 있습니다.';
  const same = busy.filter(row => row.teacher === mover.teacher);
  if (!same.length) return null;
  const joinable = mover.pair && same.length + mover.students.length <= 2 && same.every(row => pairIds.has(row.student_id) && row.start === mover.start && row.end === mover.end);
  return joinable ? null : `${mover.teacher}의 다른 수업이 이미 있습니다.`;
}

async function loadPairIds() {
  const result = await db().from('coaching_students').select('id').like('lesson_plan', 'pair_%').limit(5000);
  if (result.error) throw new Error('학생 정보를 확인하지 못했습니다.');
  return new Set(result.data.map(row => row.id as string));
}

const slotKey = (slot: { day: number; start: string }) => `${slot.day}:${slot.start}`;
const sameSlots = (a: WeeklySlot[], b: WeeklySlot[]) => a.length === b.length && a.every((slot, i) => slot.day === b[i].day && slot.start === b[i].start && slot.end === b[i].end && slot.teacher === b[i].teacher);

async function setWeekly(studentId: string, weekly: Weekly) {
  const saved = await db().from('coaching_students').update({ weekly_schedule: weekly.slots, weekly_schedule_effective_on: weekly.effectiveOn }).eq('id', studentId).select('id');
  if (saved.error || !saved.data.length) throw new Error('학생의 고정 시간표를 저장하지 못했습니다.');
}

async function setPlace(id: string, from: Place, to: Place) {
  const saved = await db().from('lesson_sessions')
    .update({ lesson_date: to.date, start_time: to.start, end_time: to.end, schedule_source: to.source, recurrence_key: to.key })
    .eq('id', id).eq('lesson_date', from.date).eq('start_time', from.start).select('id');
  if (saved.error) throw new Error(saved.error.code === '23505' ? '이미 배정된 시간입니다.' : '수업 시간을 저장하지 못했습니다.');
  if (!saved.data.length) throw new Error('시간표가 바뀌었습니다. 새로고침한 뒤 다시 시도해 주세요.');
}

async function addExceptions(studentId: string, exceptions: MovedRow['exceptions']) {
  if (!exceptions.length) return [];
  const saved = await db().from('schedule_week_exceptions')
    .upsert(exceptions.map(item => ({ student_id: studentId, week_start: item.week, slot_key: item.slot })), { onConflict: 'student_id,week_start,slot_key', ignoreDuplicates: true })
    .select('week_start,slot_key');
  if (saved.error) throw new Error('해당 주차 예외를 저장하지 못했습니다.');
  return saved.data.map(row => ({ week: row.week_start as string, slot: row.slot_key as string }));
}

async function removeExceptions(studentId: string, exceptions: MovedRow['exceptions']) {
  for (const item of exceptions) {
    const removed = await db().from('schedule_week_exceptions').delete().eq('student_id', studentId).eq('week_start', item.week).eq('slot_key', item.slot);
    if (removed.error) throw new Error('해당 주차 예외를 되돌리지 못했습니다.');
  }
}

/** 이동 한 건을 저장한다. 중간에 실패하면 이미 바꾼 것을 되돌린다. */
async function apply(row: MovedRow): Promise<MovedRow> {
  let added: MovedRow['exceptions'] = [];
  let weeklySaved = false;
  try {
    added = await addExceptions(row.studentId, row.exceptions);
    if (row.weekly) { await setWeekly(row.studentId, row.weekly.to); weeklySaved = true; }
    await setPlace(row.id, row.from, row.to);
    return { ...row, exceptions: added };
  } catch (cause) {
    if (weeklySaved && row.weekly) await setWeekly(row.studentId, row.weekly.from).catch(console.error);
    await removeExceptions(row.studentId, added).catch(console.error);
    throw cause;
  }
}

async function revert(row: MovedRow) {
  // 예외를 먼저 지우면 그 사이 화면을 연 사람이 원래 자리에 수업을 다시 만들 수 있어 마지막에 지운다.
  if (row.weekly) await setWeekly(row.studentId, row.weekly.from);
  await setPlace(row.id, row.to, row.from);
  await removeExceptions(row.studentId, row.exceptions);
}

async function dayRows(date: string, exclude: string[]): Promise<Taken[]> {
  const rows = await db().from('lesson_sessions').select('id,student_id,start_time,end_time,teacher_name').eq('lesson_date', date);
  if (rows.error) throw new Error('해당 시간의 기존 수업을 확인하지 못했습니다.');
  return rows.data.filter(row => !exclude.includes(row.id)).map(row => ({ student_id: row.student_id, start: row.start_time.slice(0, 5), end: row.end_time.slice(0, 5), teacher: row.teacher_name }));
}

/** 다음 주부터 같은 요일·시간에 부딪히는 수업이 있으면 막는다. 그대로 두면 매주 두 수업이 겹친다. */
async function requireFutureFree(mover: Mover, date: string, oldSlots: Map<string, string>, pairIds: Set<string>) {
  const nextWeek = plusDays(mondayOf(date), 7);
  const [others, sessions] = await Promise.all([
    db().from('coaching_students').select('id,name,weekly_schedule').eq('status', 'active').limit(5000),
    db().from('lesson_sessions').select('student_id,lesson_date,start_time,end_time,teacher_name,recurrence_key').gte('lesson_date', nextWeek).lt('start_time', mover.end).gt('end_time', mover.start).order('lesson_date').limit(5000),
  ]);
  if (others.error || sessions.error) throw new Error('다음 주 이후 시간표를 확인하지 못했습니다.');
  const day = weekday(date);
  const fixed = others.data.filter(row => !mover.students.includes(row.id) && validWeeklySchedule(row.weekly_schedule))
    .flatMap(row => (row.weekly_schedule as WeeklySlot[]).filter(slot => slot.day === day).map(slot => ({ student_id: row.id as string, name: row.name as string, ...slot })));
  if (conflict(mover, fixed, pairIds)) {
    const names = fixed.filter(slot => slot.teacher === mover.teacher && overlaps(slot, mover)).map(slot => slot.name).join(', ');
    throw new Error(`매주 이 시간에는 ${names} 학생의 고정 수업이 있습니다. 이번 주만 옮기거나 다른 시간을 골라 주세요.`);
  }
  const byDate = new Map<string, Taken[]>();
  for (const row of sessions.data) {
    if (weekday(row.lesson_date) !== day) continue;
    // 지금 옮기는 고정 수업에서 나온 다음 주 회차는 새 시간으로 함께 바뀐다.
    if (row.recurrence_key && oldSlots.get(row.student_id) === row.recurrence_key.split('|').at(-1)) continue;
    byDate.set(row.lesson_date, [...(byDate.get(row.lesson_date) ?? []), { student_id: row.student_id, start: row.start_time.slice(0, 5), end: row.end_time.slice(0, 5), teacher: row.teacher_name }]);
  }
  for (const [when, taken] of byDate) {
    const reason = conflict(mover, taken, pairIds);
    if (reason) throw new Error(`${shortDay(when)} ${mover.start}에 ${reason} 그 수업을 먼저 옮기거나 이번 주만 바꿔 주세요.`);
  }
}

export async function moveLessons(input: { ids: string[]; date: string; start: string; weekly: boolean }): Promise<MoveResult> {
  try {
    await requireManager();
    const { ids, date, start } = input;
    const weekly = input.weekly === true;
    if (!Array.isArray(ids) || !ids.length || ids.length > 2 || new Set(ids).size !== ids.length || !ids.every(uuid) || !validDate(date) || !time.test(start)) throw new Error('옮길 수업과 시간을 확인해 주세요.');
    const client = db();
    const sessions = await client.from('lesson_sessions').select('id,student_id,lesson_date,start_time,end_time,teacher_name,schedule_source,recurrence_key').in('id', ids);
    if (sessions.error || sessions.data.length !== ids.length) throw new Error('이동할 수업을 찾을 수 없습니다. 새로고침해 주세요.');
    const first = sessions.data[0];
    if (sessions.data.some(row => row.lesson_date !== first.lesson_date || row.start_time !== first.start_time || row.end_time !== first.end_time || row.teacher_name !== first.teacher_name)) throw new Error('같은 수업의 학생만 함께 옮길 수 있습니다.');
    const oldDate: string = first.lesson_date, oldStart = first.start_time.slice(0, 5), oldEnd = first.end_time.slice(0, 5);
    const end = addMinutes(start, duration({ start: oldStart, end: oldEnd }));
    if (!end) throw new Error('수업이 자정을 넘지 않도록 시간을 확인해 주세요.');
    if (oldDate === date && oldStart === start) throw new Error('지금과 같은 시간입니다.');
    const week = mondayOf(oldDate);
    if (week !== mondayOf(date)) throw new Error('같은 주 안에서만 옮길 수 있습니다.');
    await requireOpen([oldDate, date]);

    const students = await client.from('coaching_students').select('id,lesson_plan,first_start_date,weekly_schedule,weekly_schedule_effective_on').in('id', sessions.data.map(row => row.student_id));
    if (students.error || students.data.length !== ids.length) throw new Error('학생 정보를 찾을 수 없습니다.');
    const pairIds = await loadPairIds();
    const mover: Mover = { students: students.data.map(row => row.id), pair: students.data.every(row => pairIds.has(row.id)), start, end, teacher: first.teacher_name };
    const reason = conflict(mover, await dayRows(date, ids), pairIds);
    if (reason) throw new Error(`${shortDay(date)} ${start}에 ${reason}`);

    const shared = Boolean(conflict({ ...mover, start: oldStart, end: oldEnd }, await dayRows(oldDate, ids), pairIds));

    const oldSlots = new Map<string, string>();
    const rows = sessions.data.map((session): MovedRow => {
      const student = students.data.find(row => row.id === session.student_id)!;
      const recurring = session.schedule_source === 'recurring' && session.recurrence_key;
      const oldSlot: string | null = session.recurrence_key?.split('|').at(-1) ?? null;
      const from: Place = { date: oldDate, start: oldStart, end: oldEnd, source: session.schedule_source, key: session.recurrence_key };
      const base = { id: session.id, studentId: student.id, from, shared };
      if (!weekly) return { ...base, to: { date, start, end, source: 'manual', key: null }, exceptions: oldSlot ? [{ week, slot: oldSlot }] : [] };

      const today = koreanToday();
      if (!recurring || !oldSlot) throw new Error('이 주에만 따로 배정한 수업입니다. 매주 시간은 학생 화면에서 바꿔 주세요.');
      if (oldDate < today || date < today) throw new Error('지난 날짜로는 매주 시간을 바꿀 수 없습니다.');
      if (student.first_start_date && date < student.first_start_date) throw new Error('학생의 첫 시작일보다 앞선 날짜입니다.');
      const current = student.weekly_schedule as unknown;
      const effective: string = student.weekly_schedule_effective_on;
      const effectiveOn = effective > week ? effective : week;
      const index = validWeeklySchedule(current) ? current.findIndex(slot => slotKey(slot) === oldSlot) : -1;
      if (index < 0 || oldDate < effectiveOn || date < effectiveOn) throw new Error('이 학생은 예정된 시간표 변경이 있습니다. 매주 시간은 학생 화면에서 바꿔 주세요.');
      const before = current as WeeklySlot[];
      const next = before.map((slot, i) => i === index ? { ...slot, day: weekday(date), start, end } : slot);
      if (!validWeeklySchedule(next)) throw new Error('이 학생의 다른 고정 수업과 시간이 겹칩니다.');
      oldSlots.set(student.id, oldSlot);
      return {
        ...base, exceptions: [],
        to: { date, start, end, source: 'recurring', key: `${student.id}|${week}|${slotKey(next[index])}` },
        weekly: { from: { slots: before, effectiveOn: effective }, to: { slots: next, effectiveOn } },
      };
    });

    if (weekly) {
      await requireFutureFree(mover, date, oldSlots, pairIds);
      const saved = await client.from('schedule_week_exceptions').select('student_id,week_start,slot_key').in('student_id', mover.students).gte('week_start', week);
      if (saved.error) throw new Error('주차 예외를 확인하지 못했습니다.');
      for (const row of rows) {
        const newSlot = row.to.key!.split('|').at(-1)!;
        const own = saved.data.filter(item => item.student_id === row.studentId);
        if (own.some(item => item.week_start === week && item.slot_key === newSlot)) throw new Error('이번 주에 이 시간 수업을 따로 바꾼 기록이 있습니다. 매주 시간은 학생 화면에서 바꿔 주세요.');
        // 이미 따로 옮기거나 취소한 다음 주차는 새 시간에서도 다시 생기지 않게 한다.
        row.exceptions = own.filter(item => item.week_start > week && item.slot_key === oldSlots.get(row.studentId)).map(item => ({ week: item.week_start, slot: newSlot }));
      }
    }

    const done: MovedRow[] = [];
    try {
      for (const row of rows) done.push(await apply(row));
    } catch (cause) {
      for (const row of done) await revert(row).catch(console.error);
      throw cause;
    }
    refresh();
    return { ok: true, message: `${shortDay(date)} ${start}으로 옮겼습니다.${weekly ? ' 다음 주부터도 이 시간입니다.' : ''}`, undo: done };
  } catch (cause) {
    console.error('[admin-action]', cause);
    return { ok: false, message: readableError(cause) };
  }
}

const validPlace = (place: Place) => validDate(place?.date) && time.test(place.start) && time.test(place.end) && place.start < place.end && ['manual', 'recurring'].includes(place.source) && (place.key === null || typeof place.key === 'string');

export async function undoMove(rows: MovedRow[]): Promise<MoveResult> {
  try {
    await requireManager();
    if (!Array.isArray(rows) || !rows.length || rows.length > 2 || !rows.every(row => uuid(row?.id) && uuid(row.studentId) && validPlace(row.from) && validPlace(row.to) && Array.isArray(row.exceptions)
      && (!row.weekly || (validWeeklySchedule(row.weekly.from?.slots) && validWeeklySchedule(row.weekly.to?.slots) && validDate(row.weekly.from.effectiveOn))))) throw new Error('되돌릴 내용을 확인해 주세요.');
    const changed = '그 뒤에 바뀐 내용이 있어 되돌릴 수 없습니다. 시간표에서 직접 옮겨 주세요.';
    const client = db();
    await requireOpen(rows.flatMap(row => [row.from.date, row.to.date]));
    const [sessions, students, pairIds] = await Promise.all([
      client.from('lesson_sessions').select('id,student_id,teacher_name,lesson_date,start_time,recurrence_key').in('id', rows.map(row => row.id)),
      client.from('coaching_students').select('id,weekly_schedule').in('id', rows.map(row => row.studentId)),
      loadPairIds(),
    ]);
    if (sessions.error || students.error) throw new Error('현재 시간표를 확인하지 못했습니다.');
    for (const row of rows) {
      const session = sessions.data.find(item => item.id === row.id);
      if (!session || session.student_id !== row.studentId || session.lesson_date !== row.to.date || session.start_time.slice(0, 5) !== row.to.start || session.recurrence_key !== row.to.key) throw new Error(changed);
      const slots = students.data.find(item => item.id === row.studentId)?.weekly_schedule as unknown;
      if (row.weekly && !(validWeeklySchedule(slots) && sameSlots(slots, row.weekly.to.slots))) throw new Error(changed);
    }
    const { from } = rows[0];
    const mover: Mover = { students: rows.map(row => row.studentId), pair: rows.every(row => pairIds.has(row.studentId)), start: from.start, end: from.end, teacher: sessions.data[0].teacher_name };
    const taken = await dayRows(from.date, rows.map(row => row.id));
    // 원래 다른 수업과 함께 있던 자리로는 그대로 돌아갈 수 있다. 같은 학생의 수업이 새로 생겼으면 막는다.
    if (conflict(mover, rows[0].shared ? taken.filter(row => mover.students.includes(row.student_id)) : taken, pairIds)) throw new Error(changed);
    for (const row of rows) await revert(row);
    refresh();
    return { ok: true, message: '원래 시간으로 되돌렸습니다.' };
  } catch (cause) {
    console.error('[admin-action]', cause);
    return { ok: false, message: readableError(cause) };
  }
}
