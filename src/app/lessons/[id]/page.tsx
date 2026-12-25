import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { learningIdentity } from '@/lib/learning';
import { dayLabel, planLabels } from '@/lib/lesson-format';
import { lessonGroup, loadCards, loadPastLogs, loadScripts } from '@/lib/lesson-log';
import { db } from '@/lib/supabase';
import styles from '../../admin/admin.module.css';
import LessonShell from '../LessonShell';
import { CardFacts, LogList } from '../LogList';
import lessons from '../lessons.module.css';
import LessonLogForm from './LessonLogForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: '수업 일지 · JAUT 매체연기', robots: { index: false, follow: false } };

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await learningIdentity())) redirect('/admin/login');
  const group = await lessonGroup((await params).id).catch(() => null);
  if (!group) notFound();
  const { me, lesson, students, started } = group;
  const studentIds = students.map(student => student.id);
  const [cards, logs, scripts, attendance, plans, classes] = await Promise.all([
    loadCards(studentIds), loadPastLogs(studentIds), loadScripts(),
    db().from('lesson_attendance').select('session_id,status').in('session_id', students.map(student => student.sessionId)),
    db().from('learning_plans').select('class_id,content').eq('lesson_date', lesson.lesson_date).eq('start_time', lesson.start_time).eq('teacher_name', lesson.teacher_name),
    db().from('learning_classes').select('id,student_ids').eq('month', `${lesson.lesson_date.slice(0, 7)}-01`),
  ]);
  if (plans.error || classes.error) throw new Error('커리큘럼을 불러오지 못했습니다.');
  const classIds = new Set(classes.data.filter(row => row.student_ids.some((id: string) => studentIds.includes(id))).map(row => row.id));
  const plan = [...new Set(plans.data.filter(row => classIds.has(row.class_id) && row.content).map(row => row.content as string))].join('\n');
  if (attendance.error) throw new Error('출결을 불러오지 못했습니다.');
  const status = new Map(attendance.data.map(row => [row.session_id, row.status as string]));
  const titles = new Map(scripts.map(script => [script.id, script.title]));
  const at = lesson.lesson_date + lesson.start_time.slice(0, 5);
  const saved = new Map(logs.map(log => [log.session_id, log]));
  const entries = students.map(student => {
    const log = saved.get(student.sessionId);
    return {
      sessionId: student.sessionId, name: student.name, status: status.get(student.sessionId) ?? null,
      improve: log?.improve ?? '', next: log?.next_plan ?? '', script: log?.script_id ?? '', fit: log?.script_fit ?? '',
      used: [...new Set(logs.filter(item => item.student_id === student.id && item.session_id !== student.sessionId && item.script_id).map(item => item.script_id!))],
    };
  });
  const chosen = new Set(entries.map(entry => entry.script));
  return <LessonShell admin={me.admin} title="수업 일지" active="learning">
    <section className={styles.block}>
      <div className={lessons.head}><h2>{dayLabel(lesson.lesson_date)} {lesson.start_time.slice(0, 5)} · {lesson.teacher_name}</h2></div>
      <div className={lessons.students}>{students.map(student => <article key={student.id} className={lessons.student}>
        <div className={lessons.head}><h2>{student.name}</h2><span className={lessons.badge}>{planLabels[student.plan ?? ''] ?? '상품 미정'}{student.level ? ` · 레벨 ${student.level}` : ''}</span><Link href={`/lessons/students/${student.id}`}>학생 카드</Link></div>
        <CardFacts card={cards.get(student.id)} />
        <h3 className={styles.blockTitle}>지난 수업</h3>
        <LogList logs={logs.filter(log => log.student_id === student.id && log.date + log.time < at).slice(0, 3)} titles={titles} />
      </article>)}</div>
    </section>
    <section className={styles.block}>
      <h2 className={styles.blockTitle}>오늘 수업 기록</h2>
      {plan && <div className={lessons.facts}><div><dt>커리큘럼</dt><dd>{plan}</dd></div></div>}
      {started ? <LessonLogForm plan={plan.slice(0, 1000)} sessionId={lesson.id} did={entries.map(entry => saved.get(entry.sessionId)?.did).find(Boolean) ?? ''} entries={entries} scripts={scripts.filter(script => !script.archived || chosen.has(script.id)).map(({ id, title }) => ({ id, title }))} />
        : <p className={lessons.hint}>수업이 시작되면 출결과 일지를 적을 수 있습니다.</p>}
    </section>
  </LessonShell>;
}
