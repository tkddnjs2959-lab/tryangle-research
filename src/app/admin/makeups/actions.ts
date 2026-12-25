'use server';
import { revalidatePath } from 'next/cache';
import { friendly } from '@/lib/friendly-action';
import { isPair, teachers } from '@/lib/lesson-format';
import { koreanNow, requireLearning, uuid, validDate } from '@/lib/learning';
import { mondayOf } from '@/lib/recurring-schedule';
import { hm, overlaps } from '@/lib/seats';
import { db } from '@/lib/supabase';

async function authorize() {
  const me = await requireLearning();
  if (!me.admin) throw new Error('관리자만 휴강과 보강을 관리할 수 있습니다.');
  return `admin:${me.id}`;
}
const refresh = () => { for (const path of ['/admin/makeups', '/admin/seats', '/admin/dashboard', '/admin/operations/schedule', '/learning', '/trainer', '/admin/operations/receipts']) revalidatePath(path); };

function selected(form: FormData) {
  const ids = [...new Set(form.getAll('session').map(String))];
  if (!ids.length) throw new Error('학생을 한 명 이상 선택해 주세요.');
  if (ids.length > 100 || !ids.every(uuid)) throw new Error('선택한 수업을 확인해 주세요.');
  return ids;
}

/** 선택한 수업을 휴강으로 저장한다. 이미 입력된 출결은 바꾸지 않는다. */
export const closeLessons = friendly(async (form: FormData) => {
  const writer = await authorize();
  const ids = selected(form);
  const date = String(form.get('date') ?? ''), reason = String(form.get('reason') ?? '').trim();
  if (!reason || reason.length > 500) throw new Error('휴강 사유를 500자 안에서 적어 주세요.');
  const lessons = await db().from('lesson_sessions').select('id,lesson_date').in('id', ids);
  if (lessons.error || lessons.data.length !== ids.length || lessons.data.some(lesson => lesson.lesson_date !== date)) throw new Error('시간표가 바뀌었습니다. 새로고침한 뒤 다시 선택해 주세요.');
  const saved = await db().from('lesson_attendance').upsert(ids.map(id => ({ session_id: id, status: 'closure', deduct: false, reason, makeup_for: null, updated_by: writer, updated_at: new Date().toISOString() })), { onConflict: 'session_id', ignoreDuplicates: true }).select('session_id');
  if (saved.error) throw new Error('휴강을 저장하지 못했습니다. 다시 시도해 주세요.');
  refresh();
  if (saved.data.length < ids.length) throw new Error(`${saved.data.length}건을 휴강 처리했습니다. ${ids.length - saved.data.length}건은 이미 출결이 있어 그대로 두었습니다.`);
});

/** 2:1 휴강·결석이고 아직 보강을 정하지 않은 수업만 통과시킨다. */
async function waiting(ids: string[]) {
  const [lessons, attendance, makeups, linked] = await Promise.all([
    db().from('lesson_sessions').select('id,student_id,lesson_date,coaching_students(name,lesson_plan)').in('id', ids),
    db().from('lesson_attendance').select('session_id,status').in('session_id', ids),
    db().from('lesson_makeups').select('original_session_id').in('original_session_id', ids),
    db().from('lesson_attendance').select('session_id').in('makeup_for', ids),
  ]);
  if (lessons.error || attendance.error || makeups.error || linked.error) throw new Error('보강 대상을 확인하지 못했습니다.');
  const status = new Map(attendance.data.map(row => [row.session_id, row.status]));
  const students = lessons.data.map(lesson => ({ ...lesson, plan: (lesson.coaching_students as unknown as { lesson_plan: string | null } | null)?.lesson_plan }));
  if (students.length !== ids.length || makeups.data.length || linked.data.length || students.some(lesson => !isPair(lesson.plan) || !['closure', 'absent'].includes(status.get(lesson.id) ?? ''))) throw new Error('보강 상태가 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.');
  return students;
}

export const waiveMakeups = friendly(async (form: FormData) => {
  const writer = await authorize();
  const ids = selected(form);
  await waiting(ids);
  const saved = await db().from('lesson_makeups').insert(ids.map(id => ({ original_session_id: id, status: 'waived', makeup_session_id: null, updated_by: writer })));
  if (saved.error) throw new Error('저장하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.');
  refresh();
});

export const restoreMakeup = friendly(async (form: FormData) => {
  await authorize();
  const id = String(form.get('session') ?? '');
  if (!uuid(id)) throw new Error('수업을 확인해 주세요.');
  const removed = await db().from('lesson_makeups').delete().eq('original_session_id', id).eq('status', 'waived');
  if (removed.error) throw new Error('되돌리지 못했습니다.');
  refresh();
});

/** 보강 수업을 시간표에 넣고 원래 수업과 잇는다. */
export const bookMakeup = friendly(async (form: FormData) => {
  const writer = await authorize();
  const original = String(form.get('session') ?? '');
  if (!uuid(original)) throw new Error('원래 수업을 확인해 주세요.');
  const [date, start, end, teacher] = String(form.get('slot') ?? '') ? String(form.get('slot')).split('|') : ['date', 'start', 'end', 'teacher'].map(key => String(form.get(key) ?? ''));
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!validDate(date ?? '') || !time.test(start ?? '') || !time.test(end ?? '') || start >= end || !teachers.includes(teacher)) throw new Error('보강 날짜, 시간, 선생님을 확인해 주세요.');
  if (`${date} ${start}:00` <= koreanNow()) throw new Error('보강은 지금 이후의 시간으로 잡아 주세요.');
  const [lesson] = await waiting([original]);
  const [locks, sameDay] = await Promise.all([
    db().from('schedule_period_closures').select('period_key').in('period_key', [date.slice(0, 7), mondayOf(date)]),
    db().from('lesson_sessions').select('id,student_id,start_time,end_time,teacher_name,coaching_students(lesson_plan)').eq('lesson_date', date),
  ]);
  if (locks.error || sameDay.error) throw new Error('시간표를 확인하지 못했습니다.');
  if (locks.data.length) throw new Error('마감된 시간표에는 보강을 넣을 수 없습니다.');
  const closed = await db().from('lesson_attendance').select('session_id').in('session_id', sameDay.data.map(row => row.id)).in('status', ['closure', 'canceled']);
  if (closed.error) throw new Error('휴강 여부를 확인하지 못했습니다.');
  const conflicts = sameDay.data.filter(row => overlaps({ start, end }, { start: hm(row.start_time), end: hm(row.end_time) }));
  if (conflicts.some(row => row.student_id === lesson.student_id)) throw new Error('이 학생은 그 시간에 다른 수업이 있습니다.');
  const together = conflicts.filter(row => row.teacher_name === teacher);
  if (together.some(row => closed.data.some(item => item.session_id === row.id))) throw new Error('그 시간에는 휴강한 수업이 있습니다. 다른 시간을 골라 주세요.');
  if (together.length >= 2 || together.some(row => hm(row.start_time) !== start || hm(row.end_time) !== end || !isPair((row.coaching_students as unknown as { lesson_plan: string | null } | null)?.lesson_plan))) throw new Error('선생님의 다른 수업과 시간이 겹칩니다.');

  const created = await db().from('lesson_sessions').insert({ lesson_date: date, start_time: start, end_time: end, teacher_name: teacher, student_id: lesson.student_id }).select('id').single();
  if (created.error) throw new Error('보강 수업을 시간표에 넣지 못했습니다.');
  const linked = await db().from('lesson_makeups').insert({ original_session_id: original, status: 'planned', makeup_session_id: created.data.id, updated_by: writer });
  if (linked.error) {
    await db().from('lesson_sessions').delete().eq('id', created.data.id);
    throw new Error('보강을 저장하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.');
  }
  refresh();
});
