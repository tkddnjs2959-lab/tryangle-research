import Link from 'next/link';
import { db } from '@/lib/supabase';
import { payrollGross } from '@/lib/payroll';
import { readAll } from '@/lib/read-all';
import { missingFirstPackage, renewalRate, renewals, type Renewal, type RenewalState } from '@/lib/retention';
import { teacherResults } from '@/lib/teacher-metrics';
import styles from '../admin.module.css';
import chart from './revenue.module.css';

const money = (amount: number) => `${Math.round(amount).toLocaleString('ko-KR')}원`;
const planNames: Record<string, string> = { one_lead: '1:1 대표', one_team: '1:1 소속', pair_once: '2:1 주 1회', pair_twice: '2:1 주 2회' };
const stateNames: Record<RenewalState, string> = { renewed: '결제 완료', waiting: '결제 전', overdue: '기한 지남', left: '휴학·퇴원' };
const stateOrder: RenewalState[] = ['overdue', 'waiting', 'left', 'renewed'];

/** 선생님별 손익과 결제 기준 재등록. 조회만 하며 상단의 상품·선생님 필터는 적용하지 않는다. */
export default async function CoreMetrics({ month, today, canSeePayroll }: { month: string; today: string; canSeePayroll: boolean }) {
  const [students, registrations, packages, lessons, attendance, overrides, deferrals, starts, payroll, trainers] = await Promise.all([
    readAll((a, b) => db().from('coaching_students').select('id,name,status,lesson_plan,homeroom_teacher,monthly_tuition,first_start_date').order('id').range(a, b)),
    readAll((a, b) => db().from('coaching_monthly_registrations').select('student_id,service_month,paid_date,lesson_plan,teacher,deferral_status,deferral_requested_due_on').order('id').range(a, b)),
    readAll((a, b) => db().from('lesson_packages').select('student_id,starts_on').order('id').range(a, b)),
    readAll((a, b) => db().from('lesson_sessions').select('id,student_id,lesson_date,start_time,teacher_name,tuition_amount,tuition_session_count').order('id').range(a, b)),
    readAll((a, b) => db().from('lesson_attendance').select('session_id,status,deduct').order('session_id').range(a, b)),
    db().from('tuition_due_overrides').select('student_id,kind,cycle_on,due_on').limit(1000),
    db().from('private_tuition_deferrals').select('student_id,due_on,requested_due_on,status').limit(1000),
    db().from('coaching_first_lesson_dates').select('student_id,first_lesson_date').limit(1000),
    canSeePayroll ? db().from('trainer_payroll').select('trainer_id,base_amount,lesson_amount,allowance_amount,bonus_amount').eq('payroll_month', `${month}-01`) : null,
    canSeePayroll ? db().from('trainer_accounts').select('id,teacher_name') : null,
  ]);
  if ([students, registrations, packages, lessons, attendance, overrides, deferrals, starts].some(result => result.error) || payroll?.error || trainers?.error) throw new Error('선생님별 손익과 재등록 자료를 불러오지 못했습니다.');

  const attendanceById = new Map(attendance.data.map(row => [row.session_id, row]));
  const taught = teacherResults({ month, today, lessons: lessons.data, students: new Map(students.data.map(row => [row.id, row])), attendance: attendanceById });
  const teacherByTrainer = new Map((trainers?.data ?? []).map(row => [row.id, row.teacher_name]));
  const payByTeacher = new Map<string, number>();
  for (const row of payroll?.data ?? []) {
    const name = teacherByTrainer.get(row.trainer_id);
    if (name) payByTeacher.set(name, (payByTeacher.get(name) ?? 0) + payrollGross(row));
  }
  const idlePaid = [...payByTeacher.keys()].filter(name => !taught.some(row => row.teacher === name)).map(teacher => ({ teacher, value: 0, taughtValue: 0, slots: 0, students: 0 }));
  const teachers = [...taught, ...idlePaid];
  const totalValue = teachers.reduce((sum, row) => sum + row.value, 0);
  const maxValue = Math.max(1, ...teachers.map(row => Math.max(row.value, payByTeacher.get(row.teacher) ?? 0)));
  const monthOpen = month >= today.slice(0, 7);

  const all = renewals({
    today, students: students.data, registrations: registrations.data, packages: packages.data, lessons: lessons.data, attendance: attendanceById,
    overrides: overrides.data ?? [], deferrals: deferrals.data ?? [], firstDates: new Map((starts.data ?? []).map(row => [row.student_id, row.first_lesson_date])),
  });
  const targets = all.filter(row => row.due.startsWith(month));
  const listed = [...targets].sort((a, b) => stateOrder.indexOf(a.state) - stateOrder.indexOf(b.state) || a.due.localeCompare(b.due));
  const count = (state: RenewalState) => targets.filter(row => row.state === state).length;
  const total = renewalRate(targets, today);
  const breakdown = (label: string, key: (row: Renewal) => string) => ({ label, rows: [...new Set(targets.map(key))].sort((a, b) => a.localeCompare(b, 'ko')).map(name => {
    const rows = targets.filter(row => key(row) === name);
    return { name, targets: rows.length, ...renewalRate(rows, today) };
  }) });
  const missing = missingFirstPackage({ students: students.data, packages: packages.data, lessons: lessons.data, attendance: attendanceById });
  const monthLabel = `${Number(month.slice(5))}월`;

  return <>
    <section className={styles.block} aria-labelledby="teacher-pnl">
      <h2 id="teacher-pnl" className={styles.blockTitle}>{monthLabel} 선생님별 손익</h2>
      <p className={chart.hint}>실제로 가르친 수업 금액에서 급여를 뺀 금액입니다. 수강료를 회당으로 나눠 수업한 선생님에게 넣고, 휴강과 차감하지 않은 결석은 뺍니다. 임차료·광고비 같은 공통 비용은 빼지 않았습니다.{monthOpen && ' 아직 하지 않은 예정 수업도 포함합니다.'}</p>
      <div className={chart.teacherPnl}>{teachers.map(row => {
        const pay = payByTeacher.get(row.teacher);
        return <article key={row.teacher}>
          <header><strong>{row.teacher}</strong><span>{row.slots}타임 · 학생 {row.students}명 · 전체 수업 금액의 {totalValue ? Math.round(row.value / totalValue * 100) : 0}%</span></header>
          <div className={chart.pnlBar}><span>수업 금액</span><i style={{ width: `${row.value / maxValue * 100}%` }}/><b>{money(row.value)}</b></div>
          {canSeePayroll && <div className={`${chart.pnlBar} ${chart.pnlPay}`}><span>급여</span><i style={{ width: `${(pay ?? 0) / maxValue * 100}%` }}/><b>{pay === undefined ? '기록 없음' : `− ${money(pay)}`}</b></div>}
          <footer>{canSeePayroll && (pay === undefined
            ? <span>급여 기록이 없어 남은 금액을 계산하지 않았습니다.</span>
            : <span>남은 금액 <strong className={row.value < pay ? styles.danger : undefined}>{money(row.value - pay)}</strong></span>)}
            <small>{row.slots ? `타임당 ${money(row.value / row.slots)}` : '수업 없음'}{monthOpen && ` · 지난 수업 ${money(row.taughtValue)}`}</small></footer>
        </article>;
      })}</div>
      {!teachers.length && <p>이 달에 배정된 수업이 없습니다.</p>}
      {canSeePayroll ? <p className={chart.hint}>급여는 <Link href={`/admin/payroll?month=${month}`}>급여</Link>에 저장한 공제 전 금액입니다.</p> : <p className={chart.hint}>급여는 열람 권한이 없어 표시하지 않았습니다.</p>}
    </section>
    <section className={styles.block} aria-labelledby="renewal">
      <h2 id="renewal" className={styles.blockTitle}>{monthLabel} 재등록</h2>
      <p className={chart.hint}>한 번 이상 결제한 학생이 이 달에 다시 결제할 차례를 셉니다. 2:1은 매월 납부일, 1:1은 수강권 4회를 다 쓰는 날이 기준입니다. 시간표에 수업이 있어도 결제하지 않으면 재등록으로 세지 않습니다.</p>
      <div className={chart.renewalCards}>
        <div><span>재등록률</span><strong>{total.rate === null ? '집계 전' : `${total.rate}%`}</strong><small>{total.decided ? `납부일이 지났거나 그만둔 ${total.decided}건 중 ${total.renewed}건 결제` : '납부일이 지난 학생이 없습니다'}</small></div>
        <div><span>재등록 대상</span><strong>{targets.length}건</strong><small>결제 완료 {count('renewed')}건</small></div>
        <div><span>결제 전</span><strong>{count('waiting')}건</strong><small>납부일이 남음</small></div>
        <div><span>기한 지남·그만둠</span><strong className={count('overdue') + count('left') ? styles.danger : undefined}>{count('overdue') + count('left')}건</strong><small>기한 지남 {count('overdue')} · 휴학·퇴원 {count('left')}</small></div>
      </div>
      {targets.length > 0 && <div className={chart.columns}>{[breakdown('담임별', row => row.teacher), breakdown('상품별', row => planNames[row.plan] ?? '미설정')].map(group => <div key={group.label}><h3>{group.label}</h3>{group.rows.map(row => <p key={row.name} className={chart.renewalRow}><strong>{row.name}</strong><span>대상 {row.targets}건 · {row.rate === null ? '집계 전' : `재등록률 ${row.rate}% (${row.renewed}/${row.decided})`}</span></p>)}</div>)}</div>}
      <h3>재등록 대상</h3>
      {listed.length ? <ul className={chart.renewalList}>{listed.map(row => <li key={`${row.studentId}-${row.due}-${row.plan}`}>
        <div><Link href={`/admin/operations/receipts?tab=${row.plan.startsWith('pair_') ? 'pair' : 'one'}&month=${month}&q=${encodeURIComponent(row.name)}`}>{row.name}</Link><small>{planNames[row.plan] ?? '미설정'} · {row.teacher}</small></div>
        <span>납부일 {Number(row.due.slice(5, 7))}월 {Number(row.due.slice(8))}일</span>
        <strong className={row.state === 'renewed' ? styles.ok : row.state === 'waiting' ? undefined : styles.danger}>{stateNames[row.state]}</strong>
      </li>)}</ul> : <p>이 달에 다시 결제할 학생이 없습니다.</p>}
      {missing.length > 0 && <p className={styles.warn}>첫 수강권보다 먼저 들은 수업이 있는 1:1 학생: {missing.join(', ')}. 첫 결제가 기록되지 않았을 수 있고, 이 학생의 첫 재등록은 집계에서 빠집니다.</p>}
    </section>
  </>;
}
