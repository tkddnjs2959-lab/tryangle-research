import type { Metadata } from 'next';
import Link from 'next/link';
import ScheduleBoard from './ScheduleBoard';
import CostLedger from './CostLedger';
import MonthlyManagement from './MonthlyManagement';
import PrivateReceipts from './PrivateReceipts';
import { notFound, redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { koreanNow } from '@/lib/learning';
import { payrollGross } from '@/lib/payroll';
import { ensureRecurringSchedule } from '@/lib/recurring-schedule';
import AdminTabs from '../../AdminTabs';
import styles from '../../admin.module.css';

export const dynamic = 'force-dynamic';

const sections = {
  schedule: '수업 시간표',
  receipts: '수납',
  costs: '비용',
  closing: '월 마감 상세',
} as const;

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  const { section } = await params;
  const title = Object.hasOwn(sections, section) ? sections[section as keyof typeof sections] : '관리자';
  return { title: `${title} · 매체연기 어드민`, robots: { index: false, follow: false } };
}

export default async function Page({ params, searchParams }: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ month?: string; focus?: string; q?: string; status?: string; plan?: string; teacher?: string; dueFrom?: string; dueTo?: string; tab?: string }>;
}) {
  const identity = await currentAdminIdentity();
  if (!identity) redirect('/admin/login');
  const { section } = await params;
  if (!(section === 'schedule' || section === 'receipts' || section === 'costs' || section === 'closing')) notFound();
  const search = await searchParams;
  const requested = search.month;
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const month = requested && /^20\d\d-(0[1-9]|1[0-2])$/.test(requested) ? requested : today.slice(0, 7);
  const start = month + '-01';
  const next = new Date(Date.UTC(Number(month.slice(0,4)), Number(month.slice(5)), 1)).toISOString().slice(0,10);
  const scheduleStart = new Date(Date.UTC(Number(month.slice(0,4)), Number(month.slice(5)) - 1, -6)).toISOString().slice(0,10);
  const scheduleEnd = new Date(Date.UTC(Number(month.slice(0,4)), Number(month.slice(5)), 8)).toISOString().slice(0,10);
  if(section==='schedule')await ensureRecurringSchedule(scheduleStart,scheduleEnd);
  const canSeePayroll = ['owner','admin'].includes(identity.role);
  const needsSpend = section === 'costs' || section === 'closing';
  const previousMonth = new Date(Date.UTC(Number(month.slice(0,4)), Number(month.slice(5))-2, 1)).toISOString().slice(0,7);
  const nextMonth = next.slice(0,7);
  const receiptTab = section==='receipts' ? `&tab=${search.tab==='pair'?'pair':'one'}` : '';
  const [spend, scheduleData, studentsData, revenueData, closuresData, expensesData, clearedData, payrollData] = await Promise.all([
    needsSpend ? db().from('marketing_spend_daily').select('spend_date, platform, spend').gte('spend_date', start).lt('spend_date', next).order('spend_date') : null,
    section === 'schedule' ? db().from('lesson_sessions').select('id, lesson_date, start_time, end_time, teacher_name, student_id, schedule_source, recurrence_key').gte('lesson_date', scheduleStart).lt('lesson_date', scheduleEnd).order('lesson_date') : null,
    section === 'schedule' ? db().from('coaching_students').select('id, name, lesson_plan, homeroom_teacher, assistant_teacher, first_start_date').eq('status', 'active').order('name').limit(5000) : null,
    (section === 'closing' || section === 'costs') ? db().from('lesson_sessions').select('id, lesson_date, student_id, tuition_amount, tuition_session_count, coaching_students(name, monthly_tuition, lesson_plan)').gte('lesson_date', start).lt('lesson_date', next).order('lesson_date').limit(10000) : null,
    section === 'schedule' ? db().from('schedule_period_closures').select('period_type, period_key').limit(2000) : null,
    needsSpend ? db().from('operating_expenses').select('id, expense_date, category, description, amount').gte('expense_date', start).lt('expense_date', next).order('expense_date', {ascending:false}) : null,
    section === 'schedule' ? db().from('schedule_cleared_weeks').select('week_start').gte('week_start',scheduleStart).lt('week_start',scheduleEnd) : null,
    section === 'costs' && canSeePayroll ? db().from('trainer_payroll').select('base_amount,lesson_amount,allowance_amount,bonus_amount').eq('payroll_month', start) : null,
  ]);
  if (spend?.error || scheduleData?.error || studentsData?.error || revenueData?.error || closuresData?.error || expensesData?.error || clearedData?.error || payrollData?.error) throw new Error('월별 자료를 조회하지 못했습니다.');
  const scheduleIds=(scheduleData?.data??[]).map(s=>s.id);
  const scheduleAttendance=section==='schedule'&&scheduleIds.length?await db().from('lesson_attendance').select('session_id,status').in('session_id',scheduleIds).limit(10000):null;
  if(scheduleAttendance?.error)throw new Error('시간표 출결을 조회하지 못했습니다.');
  const attendanceStatuses=Object.fromEntries((scheduleAttendance?.data??[]).map(a=>[a.session_id,a.status]));
  const firstDatesResult = section === 'schedule' ? await db().from('coaching_first_lesson_dates').select('student_id, first_lesson_date').in('student_id', (studentsData?.data ?? []).map(x => x.id)) : null;
  if (firstDatesResult?.error) throw new Error('첫 수업일을 조회하지 못했습니다.');
  const firstDates = Object.fromEntries((firstDatesResult?.data ?? []).map(row => [row.student_id,row.first_lesson_date]));
  const scheduled = revenueData?.data ?? [];
  const effectiveRows = scheduled.map(row => {
    const student = row.coaching_students as unknown as { name: string; monthly_tuition: number | null; lesson_plan: string | null } | null;
    const amount = row.tuition_amount ?? student?.monthly_tuition ?? null;
    const count = row.tuition_session_count ?? (student?.lesson_plan === 'pair_twice' ? 8 : student?.lesson_plan ? 4 : null);
    return { ...row, student, amount, count, estimatedFromCurrent: row.tuition_amount === null && amount !== null };
  });
  const priced = effectiveRows.filter(row => row.amount !== null && row.count);
  const confirmedRevenue = priced.filter(row => row.lesson_date < today).reduce((sum, row) => sum + Number(row.amount) / Number(row.count), 0);
  const estimatedRevenue = priced.filter(row => row.lesson_date >= today).reduce((sum, row) => sum + Number(row.amount) / Number(row.count), 0);
  return <main className={styles.page}>
    <header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>{sections[section]}</h1></div></header>
    <AdminTabs active={section}/>
    {section==='closing'&&<p><Link href={`/admin/revenue?month=${month}`}>‹ 손익 보고로 돌아가기</Link></p>}
    {section!=='schedule'&&<div className={styles.searchForm} style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>
      <Link className={`${styles.btn} ${styles.ghost}`} href={`/admin/operations/${section}?month=${previousMonth}${receiptTab}`} aria-label="이전 달">‹</Link>
      <strong>{month.slice(0,4)}년 {Number(month.slice(5))}월</strong>
      <Link className={`${styles.btn} ${styles.ghost}`} href={`/admin/operations/${section}?month=${nextMonth}${receiptTab}`} aria-label="다음 달">›</Link>
      <form className={styles.toolbar}>{section==='receipts'&&<input type="hidden" name="tab" value={search.tab==='pair'?'pair':'one'}/>}<label>조회 월 <input className={styles.input} type="month" name="month" defaultValue={month}/></label> <button className={styles.btn}>조회</button></form>
    </div>}
    {section==='receipts'&&<nav className={styles.subTabs} aria-label="수납 구분"><Link className={`${styles.tab} ${search.tab!=='pair'?styles.tabOn:''}`} href={`/admin/operations/receipts?month=${month}&tab=one`}>1:1 · 4회 결제</Link><Link className={`${styles.tab} ${search.tab==='pair'?styles.tabOn:''}`} href={`/admin/operations/receipts?month=${month}&tab=pair`}>2:1 · 월별 수납</Link></nav>}
    {section==='receipts' && search.tab!=='pair' && <PrivateReceipts canApprove={identity.role==='owner'} month={month} query={search.q ?? ''} status={search.status ?? 'all'} plan={search.plan ?? 'all'} teacher={search.teacher ?? 'all'} dueFrom={search.dueFrom ?? ''} dueTo={search.dueTo ?? ''}/>}
    {(section === 'closing' || (section==='receipts'&&search.tab==='pair')) && <MonthlyManagement canApprove={identity.role==='owner'} month={month} section={section} query={search.q ?? ''} status={search.status ?? 'all'} plan={search.plan ?? 'all'} teacher={search.teacher ?? 'all'} dueFrom={search.dueFrom ?? ''} dueTo={search.dueTo ?? ''} />}
    {section === 'schedule' && <ScheduleBoard key={month} month={month} initialDate={search.focus&&/^20\d\d-\d\d-\d\d$/.test(search.focus)&&!Number.isNaN(Date.parse(search.focus))?search.focus:undefined} initialNow={koreanNow().slice(0, 16)} sessions={scheduleData?.data ?? []} students={studentsData?.data ?? []} closures={closuresData?.data ?? []} clearedWeeks={(clearedData?.data??[]).map(row=>row.week_start)} firstLessonDates={firstDates} attendanceStatuses={attendanceStatuses} /> }
    {section === 'closing' && <section className={styles.block}><h2 className={styles.blockTitle}>수업 배정 기준 월 매출</h2><div className={styles.metrics}><div>전체 배정<strong>{scheduled.length.toLocaleString('ko-KR')}타임</strong></div><div>지난 수업 금액<strong>{Math.round(confirmedRevenue).toLocaleString('ko-KR')}원</strong></div><div>예정 수업 금액<strong>{Math.round(estimatedRevenue).toLocaleString('ko-KR')}원</strong></div><div>합계<strong>{Math.round(confirmedRevenue+estimatedRevenue).toLocaleString('ko-KR')}원</strong></div></div><p>시간표 배정 금액입니다. 월 수강료를 주 1회는 4타임, 주 2회는 8타임으로 나누어 계산하며 실제 입금액과 다릅니다.</p>{priced.length < scheduled.length && <p>금액 미설정 {scheduled.length-priced.length}타임은 합계에서 제외됩니다.</p>}<details className={styles.revenueDetail}><summary>수업별 내역 펼쳐보기 · {scheduled.length.toLocaleString('ko-KR')}타임</summary><div className={styles.revenueDetailTable}><table className={styles.table}><thead><tr><th>수업일</th><th>학생</th><th>구분</th><th>타임당 금액</th></tr></thead><tbody>{effectiveRows.map(row => <tr key={row.id}><td>{row.lesson_date}</td><td>{row.student?.name ?? '학생'}</td><td>{row.lesson_date < today ? '지난 수업' : '예정'}</td><td>{row.amount !== null && row.count ? Math.round(row.amount / row.count).toLocaleString('ko-KR') + '원' + (row.estimatedFromCurrent ? ' (현재 수강료 기준)' : '') : '금액 미설정'}</td></tr>)}</tbody></table></div></details></section>}
    {section === 'costs' && <CostLedger month={month} expenses={expensesData?.data ?? []} marketing={spend?.data ?? []} revenue={confirmedRevenue+estimatedRevenue} payroll={payrollData ? (payrollData.data ?? []).reduce((sum, row) => sum + payrollGross(row), 0) : null} />}
    {section === 'closing' && <section className={styles.block}><h2>이번 달 회계상 비용</h2><p>운영 비용 {Math.round((expensesData?.data ?? []).reduce((sum, x) => sum + Number(x.amount),0)).toLocaleString('ko-KR')}원 · 기존 광고 집행 {Math.round((spend?.data ?? []).reduce((sum,x) => sum + Number(x.spend),0)).toLocaleString('ko-KR')}원</p><p>비용 탭에 입력한 발생일 기준입니다. 기존 광고 집행 기록과 중복 입력하지 마세요.</p></section>}
    {needsSpend && section === 'closing' && <section><h2>기존 광고 집행 내역</h2>{spend?.data?.length ? <table><thead><tr><th>집행일</th><th>매체</th><th>금액</th></tr></thead><tbody>
      {spend.data.map((s,i) => <tr key={i}><td>{s.spend_date}</td><td>{s.platform}</td><td>{Number(s.spend).toLocaleString('ko-KR')}</td></tr>)}</tbody></table> : <p>해당 월의 광고 집행 기록이 없습니다.</p>}</section>}
  </main>;
}
