import { db } from '@/lib/supabase';
import ActionForm from '../learning/ActionForm';
import ExportPlan from '../learning/ExportPlan';
import { savePlan } from '../learning/actions';
import styles from '../admin/admin.module.css';

type Session={id:string;student_id:string;lesson_date:string;start_time:string;teacher_name:string;coaching_students:{name:string}|null};

export default async function TrainerCurriculum({month,teacherName,sessions}:{month:string;teacherName:string;sessions:Session[]}){
  const first=month+'-01';
  const next=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10);
  const client=db();
  const [classesResult,plansResult]=await Promise.all([
    client.from('learning_classes').select('id,name,student_ids,notice').eq('month',first).order('name'),
    client.from('learning_plans').select('class_id,lesson_date,start_time,teacher_name,topic,content,preparation').gte('lesson_date',first).lt('lesson_date',next),
  ]);
  if(classesResult.error||plansResult.error)throw new Error('월간 커리큘럼을 불러오지 못했습니다.');
  const monthSessions=sessions.filter(s=>s.lesson_date.startsWith(month));
  const names=new Map(sessions.map(s=>[s.student_id,s.coaching_students?.name??'학생']));
  const classes=(classesResult.data??[]).filter(c=>monthSessions.some(s=>s.teacher_name===teacherName&&c.student_ids.includes(s.student_id)));
  const plans=plansResult.data??[];
  return <section className={styles.block}><h2>{month} 월간 커리큘럼</h2><p>관리자와 같은 반별 내용을 봅니다. 담당 날짜의 수업만 작성할 수 있습니다.</p>
    {!classes.length&&<p>이번 달에 담당 수업이 배정된 반이 없습니다.</p>}
    {classes.map(c=>{
      const lessons=monthSessions.filter(s=>c.student_ids.includes(s.student_id));
      const unique=[...new Map(lessons.map(s=>[`${s.lesson_date}|${s.start_time}|${s.teacher_name}`,s])).values()];
      const rows=unique.map(s=>{const p=plans.find(p=>p.class_id===c.id&&p.lesson_date===s.lesson_date&&p.start_time===s.start_time&&p.teacher_name===s.teacher_name);return {date:s.lesson_date,time:s.start_time.slice(0,5),teacher:s.teacher_name,topic:p?.topic??'',content:p?.content??'',preparation:p?.preparation??''};});
      return <article key={c.id} style={{borderTop:'1px solid #eadde5',padding:'14px 0'}}><h3>{c.name}</h3><p>{c.student_ids.map((id:string)=>names.get(id)??'학생').join(' · ')}</p><ExportPlan name={c.name} month={month} notice={c.notice??''} rows={rows}/>
        {!unique.length&&<p>시간표에 수업을 먼저 배정해 주세요.</p>}
        {unique.map(s=>{const p=plans.find(p=>p.class_id===c.id&&p.lesson_date===s.lesson_date&&p.start_time===s.start_time&&p.teacher_name===s.teacher_name);return <details key={s.id} style={{padding:12,borderBottom:'1px solid #eadde5'}}><summary>{s.lesson_date} {s.start_time.slice(0,5)} · {s.teacher_name} · {p?.topic||'미작성'}</summary>{s.teacher_name===teacherName?<ActionForm action={savePlan}><input type="hidden" name="classId" value={c.id}/><input type="hidden" name="sessionId" value={s.id}/><label>주제<input name="topic" maxLength={120} defaultValue={p?.topic??''} className={styles.input}/></label><label>수업 내용<textarea name="content" maxLength={2000} defaultValue={p?.content??''} className={styles.input} rows={4}/></label><label>준비물·과제<input name="preparation" maxLength={500} defaultValue={p?.preparation??''} className={styles.input}/></label><button>커리큘럼 저장</button></ActionForm>:<p style={{whiteSpace:'pre-wrap'}}>{p?.content||'담당 선생님 작성 대기'}</p>}</details>})}
      </article>;
    })}
  </section>;
}
