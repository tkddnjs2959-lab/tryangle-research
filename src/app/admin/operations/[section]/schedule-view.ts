import { splitLessons } from '@/lib/lesson-format';

export type Student = { id: string; name: string; lesson_plan: string | null; homeroom_teacher: string | null; assistant_teacher: string | null; first_start_date: string | null };
export type Session = { id: string; lesson_date: string; start_time: string; end_time: string; teacher_name: string; student_id: string; schedule_source: string | null; recurrence_key: string | null };
/** 같은 날짜·시간·선생님의 회차를 한 수업으로 묶은 것. */
export type Lesson = {
  key: string; items: Session[]; names: string[]; date: string; start: string; end: string; teacher: string;
  plan: string | null; pair: boolean; vacancy: boolean; first: boolean; closed: boolean;
  /** 이미 시작했는데 출결이 없는 회차 */
  missing: string[];
};

export const teachers = ['이주아 T', '김유리 T'];
export const colors: Record<string, string> = { '이주아 T': '#ec4899', '김유리 T': '#2563eb' };
export const plans: Record<string, string> = { one_lead: '1:1 대표', one_team: '1:1 소속', pair_once: '2:1 주 1회', pair_twice: '2:1 주 2회' };
export const statusLabels: Record<string, string> = { present: '출석', late: '지각', absent: '결석', canceled: '취소', closure: '휴강' };
export const requiredTeacher = (plan: string | null | undefined) => plan === 'one_lead' ? '이주아 T' : plan === 'one_team' ? '김유리 T' : null;

export const plusDays = (day: string, count: number) => {
  const date = new Date(day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
};
export const weekday = (day: string) => new Date(day + 'T12:00:00Z').getUTCDay();
export const mondayOf = (day: string) => plusDays(day, -((weekday(day) + 6) % 7));
export const dayName = (day: string) => '일월화수목금토'[weekday(day)];
export const shortDay = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8))}(${dayName(day)})`;

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
/** 시작 시각에 수업 길이를 더한다. 자정을 넘으면 빈 문자열. */
export const addMinutes = (time: string, count: number) => {
  const total = minutes(time) + count;
  return total >= 24 * 60 ? '' : String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
};
export const duration = (lesson: { start: string; end: string }) => minutes(lesson.end) - minutes(lesson.start);
export const overlaps = (a: { start: string; end: string }, b: { start: string; end: string }) => a.start < b.end && a.end > b.start;

export function groupLessons(sessions: Session[], students: Map<string, Student>, attendance: Record<string, string>, firstDates: Record<string, string>, now: string): Lesson[] {
  const grouped = new Map<string, Session[]>();
  for (const item of sessions) {
    const key = [item.lesson_date, item.start_time, item.end_time, item.teacher_name].join('|');
    grouped.set(key, [...(grouped.get(key) ?? []), item]);
  }
  const nameOf = (item: Session) => students.get(item.student_id)?.name ?? '학생';
  const split = [...grouped.entries()].flatMap(([key, rows]) => {
    const lessons = splitLessons(rows, item => { const student = students.get(item.student_id); return { id: item.student_id, plan: student?.lesson_plan, since: student?.first_start_date }; });
    return lessons.map((items, index) => ({ key: `${key}|${index}`, unsorted: items, alone: lessons.length === 1 }));
  });
  return split.map(({ key, unsorted, alone }) => {
    const items = [...unsorted].sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'ko') || a.student_id.localeCompare(b.student_id));
    const { lesson_date: date, teacher_name: teacher } = items[0];
    const start = items[0].start_time.slice(0, 5);
    const plan = students.get(items[0].student_id)?.lesson_plan ?? null;
    const pair = Boolean(plan?.startsWith('pair_'));
    return {
      key, items, date, start, teacher, plan, pair,
      end: items[0].end_time.slice(0, 5),
      names: items.map(nameOf),
      vacancy: pair && items.length === 1 && alone,
      first: items.some(item => date === (students.get(item.student_id)?.first_start_date ?? firstDates[item.student_id])),
      closed: items.every(item => attendance[item.id] === 'closure'),
      missing: `${date} ${start}` <= now ? items.filter(item => students.has(item.student_id) && !attendance[item.id]).map(item => item.id) : [],
    };
  }).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.names[0].localeCompare(b.names[0], 'ko') || a.teacher.localeCompare(b.teacher, 'ko'));
}

export type Move = { lesson: Lesson; ids: string[] };
/** open: 비어 있음, join: 2:1 빈자리에 합침, overlap: 다른 선생님 수업과 같은 시간, null: 옮길 수 없음 */
export type Spot = 'open' | 'join' | 'overlap' | null;

export function moveSpot({ lesson, ids }: Move, day: string, start: string, lessons: Lesson[], students: Map<string, Student>, today: string): Spot {
  const end = addMinutes(start, duration(lesson));
  if (!end || (day === lesson.date && start === lesson.start) || (day < today && lesson.date >= today)) return null;
  const moving = new Set(ids);
  const movingStudents = new Set(lesson.items.filter(item => moving.has(item.id)).map(item => item.student_id));
  let spot: Spot = 'open';
  for (const other of lessons) {
    const rest = other.items.filter(item => !moving.has(item.id));
    if (other.date !== day || !rest.length || !overlaps(other, { start, end })) continue;
    if (rest.some(item => movingStudents.has(item.student_id))) return null;
    if (other.teacher !== lesson.teacher) { spot = 'overlap'; continue; }
    const allPairs = lesson.pair && rest.every(item => students.get(item.student_id)?.lesson_plan?.startsWith('pair_'));
    if (other.start !== start || other.end !== end || !allPairs || rest.length + ids.length > 2) return null;
    if (spot === 'open') spot = 'join';
  }
  return spot;
}
