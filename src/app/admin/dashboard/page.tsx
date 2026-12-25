import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { lastBackupAt } from '@/lib/backup';
import { loadAdminTasks } from '@/lib/admin-tasks';
import { inquiryStage, registeredContacts } from '@/lib/inquiry-stage';
import { readAll } from '@/lib/read-all';
import AdminTabs from '../AdminTabs';
import TodayLessons from '@/app/lessons/TodayLessons';
import { loadLessonSummary } from '@/lib/lesson-log';
import TaskBox from './TaskBox';
import styles from '../admin.module.css';
import dashboard from './dashboard.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'홈 · 매체연기 어드민',robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{month?:string}>}) {
  const identity=await currentAdminIdentity();
  if (!identity) redirect('/admin/login');
  const search=await searchParams;
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
  const month=/^20\d{2}-(0[1-9]|1[0-2])$/.test(search.month??'')?search.month!:today.slice(0,7);
  const previousMonth=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-2,1)).toISOString().slice(0,7);
  const nextMonthStart=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10);
  const canEdit=['owner','admin'].includes(identity.role);
  const [tasks,lessonSummary,registrationsResult,packagesResult,studentsResult,sessionsResult,inquiriesResult,workflowResult,firstDatesResult,lastBackup]=await Promise.all([
    loadAdminTasks(today),
    canEdit?loadLessonSummary({admin:true,id:identity.accountId,teacher:''},today):undefined,
    readAll((a,b)=>db().from('coaching_monthly_registrations').select('student_id,service_month,paid_date,tuition,lesson_plan').order('id').range(a,b)),
    readAll((a,b)=>db().from('lesson_packages').select('student_id,paid_on,amount').order('id').range(a,b)),
    db().from('coaching_students').select('id,status,contact,lesson_plan,monthly_tuition,first_start_date').limit(1000),
    readAll((a,b)=>db().from('lesson_sessions').select('id,student_id,tuition_amount,tuition_session_count').gte('lesson_date',month+'-01').lt('lesson_date',nextMonthStart).order('id').range(a,b)),
    db().from('inquiries').select('id,contact').limit(1000),
    db().from('inquiry_workflow').select('inquiry_id,stage,next_contact_on').limit(1000),
    db().from('coaching_first_lesson_dates').select('student_id,first_lesson_date').limit(1000),
    identity.role==='owner'?lastBackupAt():undefined,
  ]);
  if ([registrationsResult,packagesResult,studentsResult,sessionsResult,inquiriesResult,workflowResult,firstDatesResult].some(result=>result.error)) throw new Error('운영 현황을 불러오지 못했습니다.');
  const registrations=registrationsResult.data,packages=packagesResult.data,allStudents=studentsResult.data??[],monthSessions=sessionsResult.data;
  const students=allStudents.filter(row=>row.status==='active');
  const firstDates=new Map((firstDatesResult.data??[]).map(row=>[row.student_id,row.first_lesson_date]));
  const studentById=new Map(allStudents.map(row=>[row.id,row]));
  const isPair=(row:typeof registrations[number])=>['pair_once','pair_twice'].includes(row.lesson_plan??studentById.get(row.student_id)?.lesson_plan??'');
  const paidPair=registrations.filter(row=>row.paid_date?.startsWith(month)&&isPair(row));
  const paidPrivate=packages.filter(row=>row.paid_on.startsWith(month));
  const receivedPair=paidPair.reduce((sum,row)=>sum+Number(row.tuition??studentById.get(row.student_id)?.monthly_tuition??0),0);
  const receivedPrivate=paidPrivate.reduce((sum,row)=>sum+Number(row.amount),0);
  const pairStudents=students.filter(row=>['pair_once','pair_twice'].includes(row.lesson_plan??'')&&(row.first_start_date??firstDates.get(row.id)??'').slice(0,7)<=month);
  const unpaidPair=pairStudents.map(student=>{const reg=registrations.find(row=>row.student_id===student.id&&row.service_month.startsWith(month));return {paid:Boolean(reg?.paid_date),amount:reg?.tuition??student.monthly_tuition};}).filter(row=>!row.paid&&row.amount!=null);
  const outstanding=unpaidPair.reduce((sum,row)=>sum+Number(row.amount),0);
  const scheduledValue=monthSessions.reduce((sum,row)=>{const student=studentById.get(row.student_id);const amount=row.tuition_amount??student?.monthly_tuition;const count=row.tuition_session_count??(student?.lesson_plan==='pair_twice'?8:student?.lesson_plan?4:null);return sum+(amount!=null&&count?Number(amount)/Number(count):0);},0);
  const inquiryIds=new Set((inquiriesResult.data??[]).map(row=>row.id));
  const workflows=(workflowResult.data??[]).filter(row=>inquiryIds.has(row.inquiry_id));
  const workflowById=new Map(workflows.map(row=>[row.inquiry_id,row]));
  const registered=registeredContacts(allStudents);
  const newInquiries=(inquiriesResult.data??[]).filter(row=>inquiryStage(workflowById.get(row.id)?.stage,row.contact,registered).stage==='new').length;
  const followups=workflows.filter(row=>row.next_contact_on&&row.next_contact_on<=today&&!['registered','closed'].includes(row.stage)).length;
  const previousReceived=registrations.filter(row=>row.paid_date?.startsWith(previousMonth)&&isPair(row)).reduce((sum,row)=>sum+Number(row.tuition??studentById.get(row.student_id)?.monthly_tuition??0),0)+packages.filter(row=>row.paid_on.startsWith(previousMonth)).reduce((sum,row)=>sum+Number(row.amount),0);
  const won=(amount:number)=>`${Math.round(amount).toLocaleString('ko-KR')}원`;
  const received=receivedPair+receivedPrivate;
  const delta=received-previousReceived;
  const monthLabel=`${month.slice(0,4)}년 ${Number(month.slice(5))}월`;
  return <main className={styles.page}>
    <header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>홈</h1></div></header>
    <AdminTabs active="dashboard"/>
    {lessonSummary!==undefined&&<TodayLessons data={lessonSummary} showTeacher/>}
    <TaskBox tasks={tasks} canEdit={canEdit} backupDue={lastBackup===null||(lastBackup!==undefined&&Date.now()-Date.parse(lastBackup)>30*86400000)}/>
    <div className={dashboard.heading}><h2>{monthLabel} 현황</h2><form className={dashboard.monthForm}><label htmlFor="dashboard-month">조회 월</label><div><input id="dashboard-month" type="month" name="month" defaultValue={month}/><button type="submit">조회</button></div></form></div>
    <div className={dashboard.kpiGrid}>
      <section className={`${dashboard.kpiCard} ${dashboard.primary}`}><span className={dashboard.kpiLabel}>실제 입금</span><strong className={dashboard.kpiValue}>{won(received)}</strong><span className={dashboard.kpiMeta}>1:1 {won(receivedPrivate)} · 2:1 {won(receivedPair)}<br/>전월 대비 {delta>0?'+':''}{won(delta)}</span><Link href={`/admin/revenue?month=${month}`}>손익 보고 보기</Link></section>
      <section className={dashboard.kpiCard}><span className={dashboard.kpiLabel}>2:1 납부 전 금액</span><strong className={dashboard.kpiValue}>{won(outstanding)}</strong><span className={dashboard.kpiMeta}>{unpaidPair.length}명 · 아직 기한 전인 학생 포함</span><Link href={`/admin/operations/receipts?month=${month}&tab=pair&status=unpaid`}>납부 전 학생 보기</Link></section>
      <section className={dashboard.kpiCard}><span className={dashboard.kpiLabel}>수업 배정</span><strong className={dashboard.kpiValue}>{monthSessions.length}<small>건</small></strong><span className={dashboard.kpiMeta}>배정 기준 금액 {won(scheduledValue)}</span><Link href={`/admin/operations/schedule?month=${month}`}>시간표 보기</Link></section>
      <section className={dashboard.kpiCard}><span className={dashboard.kpiLabel}>새 상담 문의</span><strong className={dashboard.kpiValue}>{newInquiries}<small>건</small></strong><span className={dashboard.kpiMeta}>{followups?`오늘까지 연락할 문의 ${followups}건`:'오늘까지 연락 예정 없음'}</span><Link href={followups?'/admin/inquiries?stage=due':'/admin/inquiries?stage=new'}>상담 문의 보기</Link></section>
    </div>
    <p className={dashboard.note}>입금은 실제 납부일 기준입니다. 배정 금액은 학생별로 수업 건수를 나눈 참고 지표이며 입금과 다릅니다.</p>
  </main>;
}
