import 'server-only';
import { db } from './supabase';
import { addDays, splitLessons } from './lesson-format';
import { koreanNow, requireLearning, requireLesson, uuid } from './learning';

export type Script = { id: string; title: string; source: string; mood: string; fits: string; link: string; memo: string; archived: boolean };
export type StudentCard = { goal: string; image: string; strengths: string; improvements: string; avoid: string };
export type LessonLog = { session_id: string; student_id: string; did: string; improve: string; next_plan: string; script_id: string | null; script_fit: string | null; author_name: string };
export type PastLog = LessonLog & { date: string; time: string; teacher: string };
type Me = Awaited<ReturnType<typeof requireLearning>>;

export const cardFields: [keyof StudentCard, string, string][] = [
  ['goal', '목표', '예) 단편영화 오디션, 카메라 앞에서 편해지기'],
  ['image', '어울리는 이미지', '예) 차분한 직장인, 밝은 친구'],
  ['strengths', '강점', '예) 목소리가 안정적임'],
  ['improvements', '보완할 점', '예) 시선이 자주 흔들림'],
  ['avoid', '피할 소재', '예) 폭력 장면'],
];

/** 같은 시간에 같은 선생님이 가르치는 수업(2:1이면 두 건). */
export async function lessonGroup(id: string) {
  if (!uuid(id)) throw new Error('수업을 확인해 주세요.');
  const { me, lesson } = await requireLesson(id);
  const group = await db().from('lesson_sessions').select('id,student_id,coaching_students(name,lesson_plan,level,first_start_date)')
    .eq('lesson_date', lesson.lesson_date).eq('start_time', lesson.start_time).eq('teacher_name', lesson.teacher_name).order('id').limit(10);
  if (group.error) throw new Error('수업을 불러오지 못했습니다.');
  type Row = { name: string; lesson_plan: string | null; level: string | null; first_start_date: string | null } | null;
  const together = splitLessons(group.data, row => { const student = row.coaching_students as unknown as Row; return { id: row.student_id, plan: student?.lesson_plan, since: student?.first_start_date }; }).find(rows => rows.some(row => row.id === id)) ?? [];
  const students = together.map(row => {
    const student = row.coaching_students as unknown as Row;
    return { sessionId: row.id as string, id: row.student_id as string, name: student?.name ?? '학생', plan: student?.lesson_plan ?? null, level: student?.level ?? null };
  }).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return { me, lesson, students, started: `${lesson.lesson_date} ${lesson.start_time}` <= koreanNow() };
}

/** 담임·부담임이거나 수업을 맡은 학생만 볼 수 있다. */
export async function requireStudent(id: string) {
  const me = await requireLearning();
  if (!uuid(id)) throw new Error('학생을 확인해 주세요.');
  const student = await db().from('coaching_students').select('id,name,lesson_plan,level,status,homeroom_teacher,assistant_teacher').eq('id', id).neq('status', 'archived').maybeSingle();
  if (student.error || !student.data) throw new Error('학생을 찾지 못했습니다.');
  if (!me.admin && ![student.data.homeroom_teacher, student.data.assistant_teacher].includes(me.teacher)) {
    const taught = await db().from('lesson_sessions').select('id').eq('student_id', id).eq('teacher_name', me.teacher).limit(1);
    if (taught.error || !taught.data.length) throw new Error('담당 학생만 볼 수 있습니다.');
  }
  return { me, student: student.data };
}

/** 학생들의 일지를 최근 수업부터 돌려준다. */
export async function loadPastLogs(studentIds: string[]): Promise<PastLog[]> {
  if (!studentIds.length) return [];
  const logs = await db().from('lesson_logs').select('session_id,student_id,did,improve,next_plan,script_id,script_fit,author_name,lesson_sessions(lesson_date,start_time,teacher_name)')
    .in('student_id', studentIds).order('created_at', { ascending: false }).limit(1000);
  if (logs.error) throw new Error('수업 일지를 불러오지 못했습니다.');
  return logs.data.map(({ lesson_sessions, ...log }) => {
    const lesson = lesson_sessions as unknown as { lesson_date: string; start_time: string; teacher_name: string } | null;
    return { ...log, date: lesson?.lesson_date ?? '', time: lesson?.start_time.slice(0, 5) ?? '', teacher: lesson?.teacher_name ?? '' };
  }).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
}

export async function loadScripts(): Promise<Script[]> {
  const scripts = await db().from('scripts').select('id,title,source,mood,fits,link,memo,archived').order('title').limit(1000);
  if (scripts.error) throw new Error('대본을 불러오지 못했습니다.');
  return scripts.data;
}

export async function loadCards(studentIds: string[]): Promise<Map<string, StudentCard>> {
  const cards = await db().from('student_cards').select('student_id,goal,image,strengths,improvements,avoid').in('student_id', studentIds);
  if (cards.error) throw new Error('학생 카드를 불러오지 못했습니다.');
  return new Map(cards.data.map(({ student_id, ...card }) => [student_id as string, card]));
}

export type LessonSummary = { id: string; date: string; time: string; teacher: string; names: string[]; next: { name: string; text: string }[] };

/** 오늘 수업과 최근 7일 중 일지가 없는 수업. 조회에 실패하면 null. */
export async function loadLessonSummary(me: Me, today: string): Promise<{ today: LessonSummary[]; missing: LessonSummary[] } | null> {
  let query = db().from('lesson_sessions').select('id,student_id,lesson_date,start_time,teacher_name,coaching_students(name,lesson_plan,first_start_date)').gte('lesson_date', addDays(today, -7)).lte('lesson_date', today);
  if (!me.admin) query = query.eq('teacher_name', me.teacher);
  const sessions = await query.order('lesson_date').order('start_time').order('id').limit(1000);
  if (sessions.error) return null;
  const ids = sessions.data.map(row => row.id);
  if (!ids.length) return { today: [], missing: [] };
  const todayStudents = [...new Set(sessions.data.filter(row => row.lesson_date === today).map(row => row.student_id as string))];
  const [attendance, logs, past] = await Promise.all([
    db().from('lesson_attendance').select('session_id,status').in('session_id', ids),
    db().from('lesson_logs').select('session_id').in('session_id', ids),
    loadPastLogs(todayStudents).catch(() => null),
  ]);
  if (attendance.error || logs.error || !past) return null;
  const status = new Map(attendance.data.map(row => [row.session_id, row.status]));
  const logged = new Set(logs.data.map(row => row.session_id));
  const slots = new Map<string, typeof sessions.data>();
  for (const row of sessions.data) {
    const key = `${row.lesson_date}|${row.start_time}|${row.teacher_name}`;
    slots.set(key, [...(slots.get(key) ?? []), row]);
  }
  const lessonOf = new Map([...slots.entries()].flatMap(([key, rows]) => splitLessons(rows, row => {
    const student = row.coaching_students as unknown as { lesson_plan: string | null; first_start_date: string | null } | null;
    return { id: row.student_id, plan: student?.lesson_plan, since: student?.first_start_date };
  }).flatMap((lesson, index) => lesson.map(row => [row.id as string, `${key}|${index}`] as const))));
  const group = (rows: typeof sessions.data) => {
    const result = new Map<string, LessonSummary>();
    for (const row of rows) {
      const key = lessonOf.get(row.id)!;
      const name = (row.coaching_students as unknown as { name: string } | null)?.name ?? '학생';
      const item: LessonSummary = result.get(key) ?? { id: row.id as string, date: row.lesson_date, time: row.start_time.slice(0, 5), teacher: row.teacher_name, names: [], next: [] };
      item.names.push(name);
      const next = row.lesson_date === today ? past.find(log => log.student_id === row.student_id && log.date < today && log.next_plan)?.next_plan : undefined;
      if (next) item.next.push({ name, text: next });
      result.set(key, item);
    }
    return [...result.values()];
  };
  return {
    today: group(sessions.data.filter(row => row.lesson_date === today && !['closure', 'canceled'].includes(status.get(row.id) ?? ''))),
    missing: group(sessions.data.filter(row => row.lesson_date < today && ['present', 'late'].includes(status.get(row.id) ?? '') && !logged.has(row.id))).reverse(),
  };
}
