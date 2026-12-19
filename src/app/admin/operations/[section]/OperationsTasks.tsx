import Link from 'next/link';
import { db } from '@/lib/supabase';
import { monthlyDueForMonth } from '@/lib/monthly-tuition';
import { recurringTuitionDue, pairAnchors } from '@/lib/tuition-recurring';
import { privatePaymentSchedule, privateEffectiveDue } from '@/lib/private-payment-schedule';
import styles from '../../admin.module.css';
export default async function OperationsTasks(){
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
 const month=today.slice(0,7),until=new Date(Date.parse(today)+7*86400000).toISOString().slice(0,10);
 const [students,registrations,packages,sessions,attendance,deferrals,overrides,consultations,starts]=await Promise.all([
  db().from('coaching_students').select('id,name,lesson_plan,first_start_date').eq('status','active').limit(10000),
  db().from('coaching_monthly_registrations').select('student_id,service_month,paid_date,deferral_status,deferral_requested_due_on').limit(10000),
  db().from('lesson_packages').select('student_id,starts_on').limit(10000),
  db().from('lesson_sessions').select('id,student_id,lesson_date,start_time').limit(10000),
  db().from('lesson_attendance').select('session_id,status,deduct').limit(10000),
  db().from('private_tuition_deferrals').select('student_id,due_on,requested_due_on,status').limit(10000),
  db().from('tuition_due_overrides').select('student_id,kind,cycle_on,due_on').limit(10000),
  db().from('coaching_consultations').select('student_id,consultation_date,consultation_time,follow_up_date,follow_up_time,status,coaching_students(name)').neq('status','canceled').or(`follow_up_date.gte.${today},and(status.eq.planned,consultation_date.gte.${today})`).limit(10000),
  db().from('coaching_first_lesson_dates').select('student_id,first_lesson_date').limit(10000)
 ]);
 if([students,registrations,packages,sessions,attendance,deferrals,overrides,consultations,starts].some(r=>r.error))return <p role="status">오늘 처리할 일을 불러오지 못했습니다. 각 관리 탭에서 확인해 주세요.</p>;
 const byId=new Map((attendance.data??[]).map(a=>[a.session_id,a]));
 const firsts=new Map((starts.data??[]).map(s=>[s.student_id,s.first_lesson_date]));
 const dues=(students.data??[]).map(s=>{
  const o=(overrides.data??[]).filter(r=>r.student_id===s.id);
  let due:string|null=null,tab='pair';
  if(['pair_once','pair_twice'].includes(s.lesson_plan??'')){
   const r=(registrations.data??[]).filter(r=>r.student_id===s.id);
   if(!r.some(r=>r.service_month===month+'-01'&&r.paid_date))due=recurringTuitionDue(month+'-01',monthlyDueForMonth(s.first_start_date??firsts.get(s.id),month),pairAnchors(o.filter(x=>x.kind==='pair'),r));
  }else if(['one_lead','one_team'].includes(s.lesson_plan??'')){
   tab='one';const schedule=privatePaymentSchedule(s.first_start_date,(packages.data??[]).filter(p=>p.student_id===s.id),(sessions.data??[]).filter(x=>x.student_id===s.id),byId);
   due=privateEffectiveDue(schedule.cycle,schedule.due,o.filter(x=>x.kind==='private'),(deferrals.data??[]).filter(d=>d.student_id===s.id),schedule.legacyCycle);
  }
  return {name:s.name,due,tab};
 });
 const overdue=dues.filter(d=>d.due&&d.due<today),soon=dues.filter(d=>d.due&&d.due>=today&&d.due<=until);
 const pending=(registrations.data??[]).filter(r=>r.deferral_status==='pending').length+(deferrals.data??[]).filter(r=>r.status==='pending').length;
 const decisions=(attendance.data??[]).filter(a=>['absent','canceled'].includes(a.status)&&a.deduct===null);
 const nextConsultations=(consultations.data??[]).flatMap(c=>{
  const student=c.coaching_students as unknown as {name:string}|null;
  return [...(c.status==='planned'&&c.consultation_date>=today?[{date:c.consultation_date,time:c.consultation_time,name:student?.name??'학생'}]:[]),...(c.follow_up_date&&c.follow_up_date>=today?[{date:c.follow_up_date,time:c.follow_up_time,name:student?.name??'학생'}]:[])];
 }).sort((a,b)=>(a.date+(a.time??'99')).localeCompare(b.date+(b.time??'99')));
 return <section className={styles.block}><h2 className={styles.blockTitle}>오늘 처리할 일</h2><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:12}}>
 {[["기한 초과",overdue.length,'/admin/operations/receipts'],['7일 이내 납부',soon.length,'/admin/operations/receipts'],['연기 승인 대기',pending,'/admin/operations/receipts'],['출결 결정 대기',decisions.length,'/learning'],['오늘 상담',nextConsultations.filter(c=>c.date===today).length,'/admin/calendar']].map(([label,count,href])=><Link key={String(label)} href={String(href)} style={{padding:14,border:'1px solid #eadde5',borderRadius:10,color:'#372332',textDecoration:'none'}}><small>{label}</small><strong style={{display:'block',fontSize:28,marginTop:6}}>{count}</strong></Link>)}
 </div><details style={{marginTop:12}}><summary style={{cursor:'pointer'}}>납부·상담 예정 보기</summary>
 {[...overdue,...soon].sort((a,b)=>(a.due??'').localeCompare(b.due??'')).slice(0,20).map((d,i)=><p key={i}><Link href={`/admin/operations/receipts?tab=${d.tab}&q=${encodeURIComponent(d.name)}`}>{d.due} · {d.name} · 납부 확인</Link></p>)}
 {nextConsultations.slice(0,5).map((c,i)=><p key={'c'+i}><Link href={`/admin/calendar?month=${c.date.slice(0,7)}&day=${c.date}`}>{c.date} {c.time?.slice(0,5)??'시간 미정'} · {c.name} · 상담</Link></p>)}
 {!overdue.length&&!soon.length&&!nextConsultations.length&&<p>다가오는 납부·상담 일정이 없습니다.</p>}
 </details></section>;
}
