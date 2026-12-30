import 'server-only';
import { isClosureText } from './lesson-format';
import { readAll } from './read-all';
import { db } from './supabase';

type Lesson = { id: string; student_id: string; lesson_date: string; start_time: string; teacher_name: string };
type Neighbor = { id: string; date: string; time: string; teacher: string; content: string };

/**
 * 1:1을 4회씩 묶을 때 이 달 앞뒤에서 이어 붙일 수업.
 * 커리큘럼을 처음 쓴 달의 첫 수업을 1회차로 보고, 휴강과 차감하지 않은 수업은 뺀다.
 * used는 완성된 묶음까지의 횟수(4의 배수), before는 아직 4회가 안 된 묶음의 지난 수업, after는 다음 달 수업이다.
 */
export async function loadSetNeighbors(month: string, studentIds: string[], skippedIds: Set<string>) {
  const result = new Map<string, { used: number; before: Neighbor[]; after: Neighbor[] }>();
  if (!studentIds.length) return result;
  const at = (offset: number) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + offset, 1)).toISOString().slice(0, 10);
  const first = at(0), next = at(1), end = at(2);
  const classes = await readAll<{ id: string; month: string; student_ids: string[] }>((a, b) => db().from('learning_classes').select('id,month,student_ids').lt('month', end).order('id').range(a, b));
  if (classes.error) throw new Error('앞뒤 달의 반을 불러오지 못했습니다.');
  const own = new Map(classes.data.filter(row => row.month !== first && row.student_ids.length === 1 && studentIds.includes(row.student_ids[0])).map(row => [row.id, row]));
  const plans = own.size ? await readAll<{ class_id: string; lesson_date: string; start_time: string; teacher_name: string; content: string }>((a, b) => db().from('learning_plans').select('class_id,lesson_date,start_time,teacher_name,content').in('class_id', [...own.keys()]).neq('content', '').order('class_id').order('lesson_date').order('start_time').range(a, b)) : { data: [], error: null };
  if (plans.error) throw new Error('앞뒤 달의 커리큘럼을 불러오지 못했습니다.');
  const start = new Map<string, string>(), contents = new Map<string, string>();
  for (const row of plans.data) {
    const { month: classMonth, student_ids: [student] } = own.get(row.class_id)!;
    if (classMonth < (start.get(student) ?? first)) start.set(student, classMonth);
    contents.set(`${student}|${row.lesson_date}|${row.start_time}|${row.teacher_name}`, row.content);
  }
  const lessons = await readAll<Lesson>((a, b) => db().from('lesson_sessions').select('id,student_id,lesson_date,start_time,teacher_name').in('student_id', studentIds).gte('lesson_date', [...start.values(), next].sort()[0]).lt('lesson_date', end).order('lesson_date').order('start_time').order('id').range(a, b));
  if (lessons.error) throw new Error('앞뒤 달의 수업을 불러오지 못했습니다.');
  for (const student of studentIds) {
    const list = lessons.data.filter(row => row.student_id === student && !skippedIds.has(row.id))
      .map(row => ({ id: row.id, date: row.lesson_date, time: row.start_time.slice(0, 5), teacher: row.teacher_name, content: contents.get(`${student}|${row.lesson_date}|${row.start_time}|${row.teacher_name}`) ?? '' }));
    const from = start.get(student), past = from ? list.filter(row => row.date >= from && row.date < first && !isClosureText(row.content)) : [];
    const used = past.length - past.length % 4;
    result.set(student, { used, before: past.slice(used), after: list.filter(row => row.date >= next).slice(0, 8) });
  }
  return result;
}
