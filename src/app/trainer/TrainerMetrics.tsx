import { averagePaidMonths, renewalRate } from '@/lib/retention';
import { loadRetentionData } from '@/lib/retention-data';
import { teacherResults } from '@/lib/teacher-metrics';
import styles from '../admin/admin.module.css';
import chart from '../admin/revenue/revenue.module.css';

/** 로그인한 선생님 본인의 지표만 보여 준다. 금액과 다른 선생님의 숫자는 내보내지 않는다. */
export default async function TrainerMetrics({ month, today, teacherName }: { month: string; today: string; teacherName: string }) {
  const { students, registrations, packages, lessons, attendanceById, renewals } = await loadRetentionData(today);
  const studentById = new Map(students.map(row => [row.id, row]));
  const active = students.filter(row => row.status === 'active' && row.homeroom_teacher === teacherName);
  const pair = active.filter(row => row.lesson_plan?.startsWith('pair_')).length;
  const single = active.filter(row => row.lesson_plan?.startsWith('one_')).length;

  const own = renewals.filter(row => row.teacher === teacherName);
  const targets = own.filter(row => row.due.startsWith(month));
  const monthly = renewalRate(targets, today);
  const total = renewalRate(own, today);

  // 손익 보고의 '선생님별 평균 유지 개월수'와 같은 기준: 오늘까지 결제한, 조회 월까지의 수강 월.
  const paid = [
    ...registrations.filter(row => (row.lesson_plan ?? studentById.get(row.student_id)?.lesson_plan)?.startsWith('pair_'))
      .map(row => ({ student_id: row.student_id, teacher: row.teacher ?? studentById.get(row.student_id)?.homeroom_teacher, service_month: row.service_month, paid_on: row.paid_date })),
    ...packages.map(row => ({ student_id: row.student_id, teacher: studentById.get(row.student_id)?.homeroom_teacher, service_month: row.starts_on, paid_on: row.paid_on })),
  ].filter(row => row.teacher === teacherName && row.paid_on && row.paid_on <= today && row.paid_on.slice(0, 7) <= month && row.service_month.slice(0, 7) <= month);
  const kept = averagePaidMonths(paid);
  const taught = teacherResults({ month, today, lessons, students: studentById, attendance: attendanceById }).find(row => row.teacher === teacherName);
  const monthLabel = `${Number(month.slice(5))}월`;
  const rateText = (value: { rate: number | null }) => value.rate === null ? '집계 전' : `${value.rate}%`;
  const rateNote = (value: { decided: number; renewed: number }) => value.decided ? `${value.decided}건 중 ${value.renewed}건 결제` : '납부일이 지난 학생이 없습니다';

  return <section className={styles.block}>
    <h2>내 지표</h2>
    <p className={chart.hint}>담임을 맡은 학생 기준이며 본인 숫자만 보입니다.</p>
    <div className={chart.renewalCards}>
      <div><span>담당 학생</span><strong>{active.length}명</strong><small>지금 수강 중 · 1:1 {single}명 · 2:1 {pair}명</small></div>
      <div><span>평균 유지기간</span><strong>{kept.students ? `${kept.average.toFixed(1)}개월` : '집계 전'}</strong><small>{kept.students ? `${monthLabel}까지 결제한 학생 ${kept.students}명 평균` : '결제 기록이 없습니다'}</small></div>
      <div><span>{monthLabel} 재등록률</span><strong>{rateText(monthly)}</strong><small>{rateNote(monthly)}</small></div>
      <div><span>전체 기간 재등록률</span><strong>{rateText(total)}</strong><small>{rateNote(total)}</small></div>
      <div><span>{monthLabel} 재등록 대상</span><strong>{targets.length}건</strong><small>결제 완료 {targets.filter(row => row.state === 'renewed').length}건 · 결제 전 {targets.filter(row => row.state === 'waiting').length}건 · 기한 지남 {targets.filter(row => row.state === 'overdue').length}건 · 그만둠 {targets.filter(row => row.state === 'left').length}건</small></div>
      <div><span>{monthLabel} 내 수업</span><strong>{taught?.slots ?? 0}타임</strong><small>예정 포함 · 휴강 제외 · 학생 {taught?.students ?? 0}명</small></div>
    </div>
    <p className={chart.hint}>재등록률은 다시 결제할 날이 지났거나 그만둔 학생 중 결제한 비율입니다. 유지기간은 학생마다 결제한 수강 월을 센 평균입니다.</p>
  </section>;
}
