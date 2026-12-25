import { notFound, redirect } from 'next/navigation';
import ActionForm from '@/app/learning/ActionForm';
import { learningIdentity } from '@/lib/learning';
import { dayLabel, fitLabels, planLabels } from '@/lib/lesson-format';
import { cardFields, loadCards, loadPastLogs, loadScripts, requireStudent } from '@/lib/lesson-log';
import { db } from '@/lib/supabase';
import styles from '../../../admin/admin.module.css';
import LessonShell from '../../LessonShell';
import { LogList } from '../../LogList';
import { saveStudentCard } from '../../actions';
import lessons from '../../lessons.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '학생 카드 · JAUT 매체연기', robots: { index: false, follow: false } };

export default async function StudentCardPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await learningIdentity())) redirect('/admin/login');
  const found = await requireStudent((await params).id).catch(() => null);
  if (!found) notFound();
  const { me, student } = found;
  let consulted = db().from('coaching_consultations').select('id,consultation_date,teacher,note').eq('student_id', student.id).not('note', 'is', null);
  // 소속 선생님에게는 본인이 적은 상담만 보여 준다.
  if (!me.admin) consulted = consulted.eq('teacher', me.teacher);
  const [cards, logs, scripts, consultations] = await Promise.all([loadCards([student.id]), loadPastLogs([student.id]), loadScripts(), consulted.order('consultation_date', { ascending: false }).limit(20)]);
  if (consultations.error) throw new Error('상담 기록을 불러오지 못했습니다.');
  const card = cards.get(student.id);
  const titles = new Map(scripts.map(script => [script.id, script.title]));
  const used = logs.filter(log => log.script_id);
  return <LessonShell admin={me.admin} title={`${student.name} 학생 카드`} active="coaching">
    <section className={styles.block}>
      <div className={lessons.head}><h2>학생 특징</h2><span className={lessons.badge}>{planLabels[student.lesson_plan ?? ''] ?? '상품 미정'}{student.level ? ` · 레벨 ${student.level}` : ''}</span></div>
      <p className={lessons.hint}>대본을 고르거나 다른 선생님이 수업할 때 봅니다. 아는 것만 적어도 됩니다.</p>
      <ActionForm action={saveStudentCard} className={lessons.form}>
        <input type="hidden" name="studentId" value={student.id} />
        <div className={lessons.pair}>{cardFields.map(([key, label, example]) => <label key={key}>{label}<textarea name={key} rows={2} maxLength={500} defaultValue={card?.[key] ?? ''} placeholder={example} /></label>)}</div>
        <button className={lessons.save}>학생 카드 저장</button>
      </ActionForm>
      {consultations.data.length > 0 && <details className={lessons.missing} open={!card}><summary>상담 기록 보며 옮겨 적기 ({consultations.data.length}건)</summary>
        <ul className={lessons.logs}>{consultations.data.map(item => <li key={item.id}><strong>{dayLabel(item.consultation_date)} · {item.teacher ?? '담당 미정'}</strong><p style={{ whiteSpace: 'pre-wrap', margin: '6px 0 0' }}>{item.note}</p></li>)}</ul>
      </details>}
    </section>
    <section className={styles.block}>
      <h2 className={styles.blockTitle}>사용한 대본 · {new Set(used.map(log => log.script_id)).size}개</h2>
      {used.length ? <ul className={lessons.logs}>{used.map(log => <li key={log.session_id}><strong>{titles.get(log.script_id!) ?? '삭제된 대본'}</strong> · {dayLabel(log.date)}{log.script_fit && <> · <span className={`${lessons.badge} ${log.script_fit === 'good' ? lessons.good : ''}`}>{fitLabels[log.script_fit]}</span></>}</li>)}</ul> : <p className={lessons.hint}>수업 일지에서 대본을 고르면 여기에 쌓입니다.</p>}
    </section>
    <section className={styles.block}><h2 className={styles.blockTitle}>수업 일지 · {logs.length}건</h2><LogList logs={logs} titles={titles} /></section>
  </LessonShell>;
}
