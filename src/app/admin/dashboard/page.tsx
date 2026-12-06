import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import AdminTabs from '../AdminTabs';
import styles from '../admin.module.css';
import dashboard from './dashboard.module.css';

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
  const received=receivedPair+receivedPrivate;
  const delta=received-previousReceived;
  const monthLabel=`${month.slice(0,4)}년 ${Number(month.slice(5))}월`;
  return <main className={styles.page}>
    <header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>운영 현황</h1></div></header>
    <AdminTabs active="dashboard"/>
    <div className={dashboard.heading}><div><span className={dashboard.eyebrow}>운영 요약</span><h2>{monthLabel}</h2><p>가장 먼저 확인할 숫자만 모았습니다.</p></div><form className={dashboard.monthForm}><label htmlFor="dashboard-month">조회 월</label><div><input id="dashboard-month" type="month" name="month" defaultValue={month}/><button type="submit">조회</button></div></form></div>
    <div className={dashboard.kpiGrid}>
      <section className={`${dashboard.kpiCard} ${dashboard.primary}`}><span className={dashboard.kpiLabel}>이번 달 실제 입금</span><strong className={dashboard.kpiValue}>{won(received)}</strong><span className={dashboard.kpiMeta}>전월 대비 {delta>0?'+':''}{won(delta)}</span><Link href={`/admin/operations/receipts?month=${month}`}>월 수납 보기 <span aria-hidden="true">→</span></Link></section>
      <section className={dashboard.kpiCard}><span className={dashboard.kpiLabel}>2:1 미수 금액</span><strong className={dashboard.kpiValue}>{won(outstanding)}</strong><span className={dashboard.kpiMeta}>미납 {unpaidPair.length}명</span><Link href={`/admin/operations/receipts?month=${month}&tab=pair&status=unpaid`}>미납 확인 <span aria-hidden="true">→</span></Link></section>
      <section className={dashboard.kpiCard}><span className={dashboard.kpiLabel}>1:1 결제 확인</span><strong className={dashboard.kpiValue}>{duePrivate}<small>명</small></strong><span className={dashboard.kpiMeta}>잔여 1회 이하 · 초기 결제 미등록</span><Link href={`/admin/operations/receipts?month=${month}&tab=one`}>대상 학생 보기 <span aria-hidden="true">→</span></Link></section>
      <section className={dashboard.kpiCard}><span className={dashboard.kpiLabel}>상담 연락 기한 도래</span><strong className={dashboard.kpiValue}>{followups}<small>건</small></strong><span className={dashboard.kpiMeta}>오늘까지 연락 예정</span><Link href="/admin/inquiries?stage=due">상담 확인 <span aria-hidden="true">→</span></Link></section>
    </div>
    <section className={dashboard.detailSection}><div className={dashboard.detailHead}><div><span className={dashboard.eyebrow}>상세 지표</span><h3>수납과 수업 배정</h3></div><Link href={`/admin/operations/closing?month=${month}`}>월 마감 상세 →</Link></div><div className={dashboard.detailGrid}><div><span>2:1 입금</span><strong>{won(receivedPair)}</strong></div><div><span>1:1 입금</span><strong>{won(receivedPrivate)}</strong></div><div><span>신규 상담</span><strong>{newInquiries}건</strong></div><div><span>수업 배정 기준 금액</span><strong>{won(scheduledValue)}</strong><small>{monthSessions.length}타임 배정</small></div></div><p className={dashboard.note}>입금은 해당 월에 기록된 납부일 기준입니다. 수업 배정 금액은 실제 입금과 별개의 참고 지표입니다.</p></section>
  </main>;
}
