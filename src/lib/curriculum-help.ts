import 'server-only';
import { loadPastLogs } from './lesson-log';
import { readAll } from './read-all';
import { db } from './supabase';

type Plan = { class_id: string; lesson_date: string; start_time: string; teacher_name: string; content: string };
export type Source = { classId: string; month: string; studentIds: string[]; contents: string[] };

/** 커리큘럼을 채울 때 쓸 자료. 이번 달과 지난달에 쓴 내용, 자주 쓴 문구, 일지의 다음 계획. teacher를 주면 그 선생님의 수업만 쓴다. */
export async function loadCurriculumHelp(month: string, studentIds: string[], teacher: string | null) {
  const year = Number(month.slice(0, 4)), index = Number(month.slice(5));
  const day = (offset: number) => new Date(Date.UTC(year, index - 1 + offset, 1)).toISOString().slice(0, 10);
  const [plans, logs] = await Promise.all([
    readAll<Plan>((a, b) => {
      const query = db().from('learning_plans').select('class_id,lesson_date,start_time,teacher_name,content').gte('lesson_date', day(-1)).lt('lesson_date', day(1)).neq('content', '');
      return (teacher === null ? query : query.eq('teacher_name', teacher)).order('lesson_date').order('start_time').order('class_id').range(a, b);
    }),
    loadPastLogs([...new Set(studentIds)]),
  ]);
  if (plans.error) throw new Error('지난 커리큘럼을 불러오지 못했습니다.');
  const classIds = [...new Set(plans.data.map(plan => plan.class_id))];
  const classes = classIds.length ? await db().from('learning_classes').select('id,month,student_ids').in('id', classIds) : { data: [], error: null };
  if (classes.error) throw new Error('지난 반을 불러오지 못했습니다.');
  const people = [...new Set(classes.data.flatMap(row => row.student_ids as string[]))];
  const students = people.length ? await db().from('coaching_students').select('id,name').in('id', people) : { data: [], error: null };
  if (students.error) throw new Error('학생을 불러오지 못했습니다.');

  const sources: Source[] = classes.data.map(row => ({ classId: row.id as string, month: row.month.slice(0, 7), studentIds: row.student_ids as string[], contents: plans.data.filter(plan => plan.class_id === row.id).map(plan => plan.content) }))
    .sort((a, b) => b.month.localeCompare(a.month));
  const counts = new Map<string, number>();
  for (const line of plans.data.flatMap(plan => plan.content.split('\n')).map(line => line.trim())) if (line && line.length <= 40) counts.set(line, (counts.get(line) ?? 0) + 1);
  const phrases = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([line]) => line);
  const nextPlans = new Map<string, string>();
  for (const log of logs) if (log.next_plan && !nextPlans.has(log.student_id) && (teacher === null || log.teacher === teacher)) nextPlans.set(log.student_id, log.next_plan);
  return { sources, phrases, nextPlans, names: new Map(students.data.map(row => [row.id as string, row.name as string])) };
}
