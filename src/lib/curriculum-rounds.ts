import 'server-only';
import { isClosureText } from './lesson-format';
import { readAll } from './read-all';
import { db } from './supabase';

type Lesson = { id: string; student_id: string; lesson_date: string; start_time: string };

/** 1:1 학생이 이 달 전에 진행한 횟수. 커리큘럼을 처음 쓴 달의 첫 수업을 1회차로 보고, 휴강과 차감하지 않은 수업은 뺀다. */
export async function loadRoundsBefore(month: string, studentIds: string[], skippedIds: Set<string>) {
  const used = new Map<string, number>();
  if (!studentIds.length) return used;
  const first = `${month}-01`;
  const classes = await readAll<{ id: string; month: string; student_ids: string[] }>((a, b) => db().from('learning_classes').select('id,month,student_ids').lt('month', first).order('id').range(a, b));
  if (classes.error) throw new Error('지난 반을 불러오지 못했습니다.');
  const own = new Map(classes.data.filter(row => row.student_ids.length === 1 && studentIds.includes(row.student_ids[0])).map(row => [row.id, row]));
  if (!own.size) return used;
  const plans = await readAll<{ class_id: string; lesson_date: string; start_time: string; content: string }>((a, b) => db().from('learning_plans').select('class_id,lesson_date,start_time,content').in('class_id', [...own.keys()]).neq('content', '').order('class_id').order('lesson_date').order('start_time').range(a, b));
  if (plans.error) throw new Error('지난 커리큘럼을 불러오지 못했습니다.');
  const start = new Map<string, string>(), closed = new Set<string>();
  for (const row of plans.data) {
    const { month: classMonth, student_ids: [student] } = own.get(row.class_id)!;
    if (classMonth < (start.get(student) ?? first)) start.set(student, classMonth);
    if (isClosureText(row.content)) closed.add(`${student}|${row.lesson_date}|${row.start_time}`);
  }
  if (!start.size) return used;
  const lessons = await readAll<Lesson>((a, b) => db().from('lesson_sessions').select('id,student_id,lesson_date,start_time').in('student_id', [...start.keys()]).gte('lesson_date', [...start.values()].sort()[0]).lt('lesson_date', first).order('id').range(a, b));
  if (lessons.error) throw new Error('지난 수업을 불러오지 못했습니다.');
  for (const lesson of lessons.data) if (lesson.lesson_date >= start.get(lesson.student_id)! && !skippedIds.has(lesson.id) && !closed.has(`${lesson.student_id}|${lesson.lesson_date}|${lesson.start_time}`)) used.set(lesson.student_id, (used.get(lesson.student_id) ?? 0) + 1);
  return used;
}
