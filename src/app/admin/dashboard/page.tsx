import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { lastBackupAt } from '@/lib/backup';
import { cardFee } from '@/lib/card-fee';
import { loadAdminTasks } from '@/lib/admin-tasks';
import { monthlySales } from '@/lib/monthly-sales';
import { readAll } from '@/lib/read-all';
import { renewalRate } from '@/lib/retention';
import { loadRetentionData } from '@/lib/retention-data';
import { studentFlow, type FlowKind } from '@/lib/student-flow';
import { loadTeacherPnl } from '@/lib/teacher-pnl';
import { salesVat } from '@/lib/vat';
import AdminTabs from '../AdminTabs';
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
  const retentionLoad=loadRetentionData(today);
  const [tasks,retention,teacherPnl,registrationsResult,packagesResult,studentsResult,sessionsResult,expensesResult,adsResult,changesResult,firstDatesResult,lastBackup]=await Promise.all([
    loadAdminTasks(today),
    retentionLoad,
    canEdit?retentionLoad.then(data=>loadTeacherPnl({month,today,canSeePayroll:true,data})):undefined,
    readAll((a,b)=>db().from('coaching_monthly_registrations').select('student_id,service_month,paid_date,tuition,lesson_plan,teacher').order('id').range(a,b)),
    readAll((a,b)=>db().from('lesson_packages').select('student_id,starts_on,paid_on,amount').order('id').range(a,b)),
    db().from('coaching_students').select('id,name,status,lesson_plan,homeroom_teacher,monthly_tuition,first_start_date').limit(1000),
    readAll((a,b)=>db().from('lesson_sessions').select('id,student_id,lesson_date,tuition_amount,tuition_session_count').gte('lesson_date',previousMonth+'-01').lt('lesson_date',nextMonthStart).order('id').range(a,b)),
    db().from('operating_expenses').select('amount').gte('expense_date',month+'-01').lt('expense_date',nextMonthStart).limit(1000),
    db().from('marketing_spend_daily').select('spend').gte('spend_date',month+'-01').lt('spend_date',nextMonthStart).limit(1000),
    readAll((a,b)=>db().from('student_status_changes').select('id,student_id,previous_status,status,changed_on,reason,created_at').order('id').range(a,b)),
    db().from('coaching_first_lesson_dates').select('student_id,first_lesson_date').limit(1000),
    identity.role==='owner'?lastBackupAt():undefined,
  ]);
  if ([registrationsResult,packagesResult,studentsResult,sessionsResult,expensesResult,adsResult,changesResult,firstDatesResult].some(result=>result.error)) throw new Error('운영 현황을 불러오지 못했습니다.');
  const registrations=registrationsResult.data,packages=packagesResult.data,allStudents=studentsResult.data??[];
  const monthSessions=sessionsResult.data.filter(row=>row.lesson_date.startsWith(month));
  const students=allStudents.filter(row=>row.status==='active');
  const firstDates=new Map((firstDatesResult.data??[]).map(row=>[row.student_id,row.first_lesson_date]));
  const studentById=new Map(allStudents.map(row=>[row.id,row]));
  // 손익 보고의 '월 매출'과 같은 계산이다. 수강 월 기준이며 미납을 포함한다.
  const sales=monthlySales({students:allStudents,registrations,packages,firstDates,lessonMonths:new Set(sessionsResult.data.map(row=>`${row.student_id}|${row.lesson_date.slice(0,7)}`)),months:[previousMonth,month],viewMonth:month,today});
  const salesOf=(key:string,kind?:'pair'|'one')=>sales.filter(row=>row.service_month===key&&(!kind||row.kind===kind)).reduce((sum,row)=>sum+row.amount,0);
  const monthSales=salesOf(month),delta=monthSales-salesOf(previousMonth);
  const operating=(expensesResult.data??[]).reduce((sum,row)=>sum+Number(row.amount),0)+(adsResult.data??[]).reduce((sum,row)=>sum+Number(row.spend),0);
  const vat=salesVat(month,monthSales),fee=cardFee(monthSales);
  const profit=monthSales-vat-fee-operating-(teacherPnl?.payrollTotal??0);
  const renewalTargets=retention.renewals.filter(row=>row.due.startsWith(month)),renewal=renewalRate(renewalTargets,today);
  const flow=studentFlow({students:allStudents,changes:changesResult.data,firstDates}).filter(event=>event.on.startsWith(month));
  const flowCount=(kind:FlowKind)=>flow.filter(event=>event.kind===kind).length;
  const pairStudents=students.filter(row=>['pair_once','pair_twice'].includes(row.lesson_plan??'')&&(row.first_start_date??firstDates.get(row.id)??'').slice(0,7)<=month);
  const unpaidPair=pairStudents.map(student=>{const reg=registrations.find(row=>row.student_id===student.id&&row.service_month.startsWith(month));return {paid:Boolean(reg?.paid_date),amount:reg?.tuition??student.monthly_tuition};}).filter(row=>!row.paid&&row.amount!=null);
  const outstanding=unpaidPair.reduce((sum,row)=>sum+Number(row.amount),0);
  const scheduledValue=monthSessions.reduce((sum,row)=>{const student=studentById.get(row.student_id);const amount=row.tuition_amount??student?.monthly_tuition;const count=row.tuition_session_count??(student?.lesson_plan==='pair_twice'?8:student?.lesson_plan?4:null);return sum+(amount!=null&&count?Number(amount)/Number(count):0);},0);
  const won=(amount:number)=>`${Math.round(amount).toLocaleString('ko-KR')}원`;
  const report=`/admin/revenue?month=${month}`;
  const monthLabel=`${month.slice(0,4)}년 ${Number(month.slice(5))}월`;
  return <main className={styles.page}>
    <header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>홈</h1></div></header>
    <AdminTabs active="dashboard"/>
    <TaskBox tasks={tasks} canEdit={canEdit} backupDue={lastBackup===null||(lastBackup!==undefined&&Date.now()-Date.parse(lastBackup)>30*86400000)}/>
    <div className={dashboard.heading}><h2>{monthLabel} 현황</h2><form className={dashboard.monthForm}><label htmlFor="dashboard-month">조회 월</label><div><input id="dashboard-month" type="month" name="month" defaultValue={month}/><button type="submit">조회</button></div></form></div>
    <div className={dashboard.kpiGrid}>
      <section className={`${dashboard.kpiCard} ${dashboard.primary}`}><span className={dashboard.kpiLabel}>월 매출</span><strong className={dashboard.kpiValue}>{won(monthSales)}</strong><span className={dashboard.kpiMeta}>1:1 {won(salesOf(month,'one'))} · 2:1 {won(salesOf(month,'pair'))}<br/>전월 대비 {delta>0?'+':''}{won(delta)}</span><Link href={report}>손익 보고 보기</Link></section>
      {teacherPnl&&<section className={dashboard.kpiCard}><span className={dashboard.kpiLabel}>영업이익</span><strong className={dashboard.kpiValue}>{won(profit)}</strong><span className={dashboard.kpiMeta}>매출 부가세 {won(vat)}<br/>카드수수료 {won(fee)}<br/>{operating?`운영비·광고 ${won(operating)}`:'운영비 입력 전'}<br/>{teacherPnl.payrollTotal?`급여 ${won(teacherPnl.payrollTotal)}`:'급여 입력 전'}</span><Link href={`/admin/operations/costs?month=${month}`}>비용 보기</Link></section>}
      <section className={dashboard.kpiCard}><span className={dashboard.kpiLabel}>재등록률</span><strong className={dashboard.kpiValue}>{renewal.rate===null?'집계 전':<>{renewal.rate}<small>%</small></>}</strong><span className={dashboard.kpiMeta}>{renewal.decided?`납부일이 지났거나 그만둔 ${renewal.decided}건 중 ${renewal.renewed}건 결제`:'납부일이 지난 학생 없음'}<br/>이달 대상 {renewalTargets.length}건</span><Link href={`${report}#renewal`}>재등록 대상 보기</Link></section>
      <section className={dashboard.kpiCard}><span className={dashboard.kpiLabel}>신규·퇴원</span><strong className={dashboard.kpiValue}>{flowCount('joined')}<small>명</small> · {flowCount('withdrawn')}<small>명</small></strong><span className={dashboard.kpiMeta}>복귀 {flowCount('returned')}명 · 휴학 {flowCount('leave')}명</span><Link href={`${report}#student-flow`}>학생 변동 보기</Link></section>
      <section className={dashboard.kpiCard}><span className={dashboard.kpiLabel}>2:1 납부 전 금액</span><strong className={dashboard.kpiValue}>{won(outstanding)}</strong><span className={dashboard.kpiMeta}>{unpaidPair.length}명 · 아직 기한 전인 학생 포함</span><Link href={`/admin/operations/receipts?month=${month}&tab=pair&status=unpaid`}>납부 전 학생 보기</Link></section>
      <section className={dashboard.kpiCard}><span className={dashboard.kpiLabel}>수업 배정</span><strong className={dashboard.kpiValue}>{monthSessions.length}<small>건</small></strong><span className={dashboard.kpiMeta}>배정 기준 금액 {won(scheduledValue)}</span><Link href={`/admin/operations/schedule?month=${month}`}>시간표 보기</Link></section>
    </div>
    {teacherPnl&&<section className={dashboard.teachers} aria-labelledby="home-teachers">
      <header><h3 id="home-teachers">선생님별 손익</h3><Link href={`${report}#teacher-pnl`}>자세히 보기</Link></header>
      {teacherPnl.teachers.length?<table><thead><tr><th scope="col">선생님</th><th scope="col">수업 금액</th><th scope="col">급여</th><th scope="col">공헌이익</th></tr></thead>
        <tbody>{teacherPnl.teachers.map(row=><tr key={row.teacher}><th scope="row">{row.teacher}</th><td>{won(row.value)}<small>부가세 {won(row.vat)}</small></td><td>{row.pay===undefined?'기록 없음':won(row.pay)}</td><td><b>{row.profit===undefined?'–':won(row.profit)}</b></td></tr>)}</tbody></table>:<p>이 달에 배정된 수업이 없습니다.</p>}
    </section>}
    <p className={dashboard.note}>월 매출은 그 달 수강분이며 아직 못 받은 금액도 넣습니다. 1:1은 수강권을 시작한 달에 전액 넣습니다.{teacherPnl&&' 영업이익은 월 매출에서 매출 부가세(11분의 1), 카드수수료(0.4%), 운영비·광고비·급여를 뺀 금액이고, 공헌이익은 수업 금액에서 매출 부가세와 그 선생님 급여만 뺀 금액입니다. 선생님별 수업 금액은 가르친 수업과 예정된 수업을 회당 금액으로 나눈 값이라 합계가 월 매출과 다릅니다.'}</p>
  </main>;
}
