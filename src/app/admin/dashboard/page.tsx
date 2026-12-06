import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import AdminTabs from '../AdminTabs';
import styles from '../admin.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'운영 현황 · 어드민',robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{month?:string}>}) {
  if (!(await currentAdminIdentity())) redirect('/admin/login');
  const search=await searchParams;
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
  const month=/^20\d{2}-(0[1-9]|1[0-2])$/.test(search.month??'')?search.month!:today.slice(0,7);
  const previousMonth=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-2,1)).toISOString().slice(0,7);
  const [registrationsResult,packagesResult,studentsResult,sessionsResult,attendanceResult,inquiriesResult,workflowResult]=await Promise.all([
    db().from('coaching_monthly_registrations').select('student_id,service_month,paid_date,tuition,lesson_plan').limit(10000),
    db().from('lesson_packages').select('student_id,paid_on,starts_on,amount').order('starts_on').limit(10000),
    db().from('coaching_students').select('id,status,lesson_plan,monthly_tuition').eq('status','active').limit(10000),
    db().from('lesson_sessions').select('id,student_id,lesson_date,tuition_amount,tuition_session_count').order('lesson_date').limit(10000),
    db().from('lesson_attendance').select('session_id,deduct').limit(10000),
    db().from('inquiries').select('id,created_at').limit(10000),
    db().from('inquiry_workflow').select('inquiry_id,stage,next_contact_on').limit(10000),
  ]);
  if ([registrationsResult,packagesResult,studentsResult,sessionsResult,attendanceResult,inquiriesResult,workflowResult].some(result=>result.error)) throw new Error('운영 현황을 불러오지 못했습니다.');
  const registrations=registrationsResult.data??[],packages=packagesResult.data??[],students=studentsResult.data??[],sessions=sessionsResult.data??[],attendance=new Map((attendanceResult.data??[]).map(row=>[row.session_id,row.deduct]));
  const studentById=new Map(students.map(row=>[row.id,row]));
  const isPair=(row:typeof registrations[number])=>['pair_once','pair_twice'].includes(row.lesson_plan??studentById.get(row.student_id)?.lesson_plan??'');
  const paidPair=registrations.filter(row=>row.paid_date?.startsWith(month)&&isPair(row));
  const paidPrivate=packages.filter(row=>row.paid_on.startsWith(month));
  const receivedPair=paidPair.reduce((sum,row)=>sum+Number(row.tuition??0),0);
  const receivedPrivate=paidPrivate.reduce((sum,row)=>sum+Number(row.amount),0);
  const pairStudents=students.filter(row=>['pair_once','pair_twice'].includes(row.lesson_plan??''));
  const unpaidPair=pairStudents.map(student=>{const reg=registrations.find(row=>row.student_id===student.id&&row.service_month.startsWith(month));return {paid:Boolean(reg?.paid_date),amount:reg?.tuition??student.monthly_tuition};}).filter(row=>!row.paid&&row.amount!=null);
  const outstanding=unpaidPair.reduce((sum,row)=>sum+Number(row.amount),0);
  const privateStudents=students.filter(row=>['one_lead','one_team'].includes(row.lesson_plan??''));
  const duePrivate=privateStudents.filter(student=>{const own=packages.filter(row=>row.student_id===student.id);if(!own.length)return true;const used=sessions.filter(row=>row.student_id===student.id&&row.lesson_date>=own[0].starts_on&&attendance.get(row.id)===true).length;return own.length*4-used<=1;}).length;
  const monthSessions=sessions.filter(row=>row.lesson_date.startsWith(month));
  const scheduledValue=monthSessions.reduce((sum,row)=>{const student=studentById.get(row.student_id);const amount=row.tuition_amount??student?.monthly_tuition;const count=row.tuition_session_count??(student?.lesson_plan==='pair_twice'?8:student?.lesson_plan?4:null);return sum+(amount!=null&&count?Number(amount)/Number(count):0);},0);
  const inquiryIds=new Set((inquiriesResult.data??[]).map(row=>row.id));
  const workflows=(workflowResult.data??[]).filter(row=>inquiryIds.has(row.inquiry_id));
  const workflowById=new Map(workflows.map(row=>[row.inquiry_id,row]));
  const newInquiries=[...(inquiriesResult.data??[])].filter(row=>(workflowById.get(row.id)?.stage??'new')==='new').length;
  const followups=workflows.filter(row=>row.next_contact_on&&row.next_contact_on<=today&&!['registered','closed'].includes(row.stage)).length;
  const previousReceived=registrations.filter(row=>row.paid_date?.startsWith(previousMonth)&&isPair(row)).reduce((sum,row)=>sum+Number(row.tuition??0),0)+packages.filter(row=>row.paid_on.startsWith(previousMonth)).reduce((sum,row)=>sum+Number(row.amount),0);
  const won=(amount:number)=>`${Math.round(amount).toLocaleString('ko-KR')}원`;
  return <main className={styles.page}>
    <header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>운영 현황</h1></div></header>
    <AdminTabs active="dashboard"/>
    <form className={styles.toolbar}><label>조회 월 <input className={styles.input} type="month" name="month" defaultValue={month}/></label><button className={styles.btn}>조회</button></form>
    <section className={styles.block}><h2 className={styles.blockTitle}>{month} 수납 현황</h2>
      <div className={styles.metrics}><div>실제 입금 합계<strong>{won(receivedPair+receivedPrivate)}</strong><small>전월 대비 {won(receivedPair+receivedPrivate-previousReceived)}</small></div><div>2:1 월 수납<strong>{won(receivedPair)}</strong></div><div>1:1 4회 결제<strong>{won(receivedPrivate)}</strong></div><div>2:1 미수 · {unpaidPair.length}명<strong className={styles.danger}>{won(outstanding)}</strong></div></div>
      <p>실제 입금은 기록된 납부일이 이달인 건만 계산합니다. 미수는 이달 2:1 청구액 중 납부 기록이 없는 금액입니다.</p><Link href={`/admin/operations/receipts?month=${month}`}>월 수납에서 관리 →</Link>
    </section>
    <section className={styles.block}><h2 className={styles.blockTitle}>오늘 처리할 일</h2><div className={styles.metrics}><div>1:1 잔여 1회 이하·초기 미등록<strong>{duePrivate}명</strong></div><div>상담 신규<strong>{newInquiries}건</strong></div><div>오늘까지 연락 예정<strong>{followups}건</strong></div></div><p><Link href={`/admin/operations/receipts?month=${month}&tab=one`}>1:1 결제 확인 →</Link> · <Link href="/admin/inquiries">상담 진행 확인 →</Link></p></section>
    <section className={styles.block}><h2 className={styles.blockTitle}>수업 배정 기준 금액</h2><div className={styles.metrics}><div>이번 달 배정 금액<strong>{won(scheduledValue)}</strong></div><div>배정 수업<strong>{monthSessions.length}타임</strong></div></div><p>수업 배정 금액은 입금액과 다릅니다. 수업별 등록 금액을 기준 회차로 나눈 참고 지표입니다.</p><Link href={`/admin/operations/closing?month=${month}`}>월 마감 상세 →</Link></section>
  </main>;
}
