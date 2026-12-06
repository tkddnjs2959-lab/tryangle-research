import { db } from '@/lib/supabase';
import { koreanToday } from '@/lib/learning';
import ActionForm from '@/app/learning/ActionForm';
import ClassDetails from '@/app/learning/ClassDetails';
import { saveClass } from '@/app/learning/actions';
import styles from '../admin.module.css';

export default async function ClassManagement({month = koreanToday().slice(0, 7)}:{month?:string}) {
  const [classes, students] = await Promise.all([
    db().from('learning_classes').select('id,name,month,student_ids,notice').eq('month',month+'-01').order('name').limit(100),
    db().from('coaching_students').select('id,name,lesson_plan').eq('status', 'active').order('name').limit(10000),
  ]);
  if (classes.error || students.error) throw new Error('반 배정 정보를 불러오지 못했습니다.');
  const names = new Map((students.data ?? []).map(s => [s.id, s.name]));
  return <section className={styles.block}>
    <h2>반 배정</h2>
    <p>1:1은 학생 한 명, 2:1은 함께 수업받는 두 명을 배정합니다. 날짜와 선생님은 실제 시간표에서 연결됩니다.</p>
    <ActionForm action={saveClass}>
      <label className={styles.formField}>적용 월 <input className={styles.input} type="month" name="month" defaultValue={month} required /></label>
      <label className={styles.formField}>반 이름 <input className={styles.input} name="name" maxLength={80} placeholder="월·수 14시 A반" required /></label>
      <fieldset className={styles.studentPicker}><legend>학생 선택 (1:1은 1명, 2:1은 2명)</legend>{(students.data ?? []).map(s => <label key={s.id}><input type="checkbox" name="students" value={s.id}/>{s.name} · {s.lesson_plan?.startsWith('one_') ? '1:1' : '2:1'}</label>)}</fieldset>
      <label className={styles.formField}>학생 안내 공지 <textarea className={styles.input} name="notice" maxLength={2000} rows={3} /></label>
      <button className={styles.btn}>반 등록</button>
    </ActionForm>
    <h3>배정된 반</h3>
    {(classes.data ?? []).map(c => <article key={c.id} style={{ borderTop: '1px solid #eadde5', padding: '12px 0' }}>
      <strong>{c.student_ids.map((id: string) => names.get(id) ?? '학생').join(', ')} ({c.name})</strong><p>{c.month.slice(0, 7)} 반</p>
      <ClassDetails id={c.id} name={c.name} month={c.month.slice(0, 7)} ids={c.student_ids} notice={c.notice} students={students.data ?? []} />
    </article>)}
  </section>;
}
