import Link from 'next/link';
import type { AdminTasks, PaymentTask } from '@/lib/admin-tasks';
import { tuitionUrgency } from '@/lib/tuition-urgency';
import AttendanceBox from './AttendanceBox';
import { CopyPaymentMessage, PaymentMessageFooter } from './PaymentMessage';
import dashboard from './dashboard.module.css';

const won = (amount: number) => `${Math.round(amount).toLocaleString('ko-KR')}원`;
const total = (rows: PaymentTask[]) => rows.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
const dayLabel = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}(${'일월화수목금토'[new Date(`${date}T12:00:00Z`).getUTCDay()]})`;

function paymentMessage(payment: PaymentTask, today: string) {
  const amount = payment.amount == null ? '수강료' : `수강료 ${won(Number(payment.amount))}`;
  const greeting = `안녕하세요, JAUT 매체연기입니다.\n${payment.name}님, `;
  if (payment.due < today) return `${greeting}${dayLabel(payment.due)}까지였던 ${amount} 납부가 아직 확인되지 않아 안내드립니다. 이미 납부하셨다면 말씀 부탁드립니다.`;
  return `${greeting}${amount} 납부일은 ${payment.due === today ? '오늘' : dayLabel(payment.due)}입니다. 확인 부탁드립니다. 감사합니다.`;
}

export default function TaskBox({ tasks, canEdit, backupDue }: { tasks: AdminTasks | null; canEdit: boolean; backupDue: boolean }) {
  if (!tasks) return <section className={dashboard.taskBox}><h2>오늘 할 일</h2><p role="alert">할 일을 불러오지 못했습니다. 새로고침해 주세요.</p></section>;
  const payments = [...tasks.overdue, ...tasks.soon];
  const alerts = [
    { label: '납부 기한 지남', count: tasks.overdue.length, unit: '건', note: won(total(tasks.overdue)), href: '#payments', urgent: true },
    { label: '7일 안에 납부', count: tasks.soon.length, unit: '건', note: won(total(tasks.soon)), href: '#payments' },
    { label: '출결 미입력', count: tasks.missingAttendance, unit: '건', note: '지난 수업', href: '#attendance' },
    { label: '취소 수업 차감 결정', count: tasks.undecided.count, unit: '건', note: '차감 여부 선택', href: `/learning?tab=attendance&month=${tasks.undecided.month}` },
    { label: '납부 연기 승인', count: tasks.deferrals, unit: '건', note: '승인 대기', href: '/admin/operations/receipts' },
    { label: '7일 안에 상담', count: tasks.consultations.length, unit: '건', note: tasks.consultations[0] ? `${dayLabel(tasks.consultations[0].date)}부터` : '', href: tasks.consultations[0]?.href ?? '/admin/calendar' },
    { label: '자료 백업', count: backupDue ? 1 : 0, unit: '건', note: '한 달 넘게 안 받음', href: '/admin/backup' },
  ].filter(alert => alert.count > 0);
  return <section className={dashboard.taskBox} aria-labelledby="today-tasks">
    <h2 id="today-tasks">오늘 할 일 <small>{dayLabel(tasks.today)}</small></h2>
    {alerts.length ? <div className={dashboard.taskGrid}>{alerts.map(alert => <Link key={alert.label} href={alert.href} className={`${dashboard.task} ${alert.urgent ? dashboard.taskUrgent : ''}`}>
      <span>{alert.label}</span><strong>{alert.count}<small>{alert.unit}</small></strong><em>{alert.note}</em>
    </Link>)}</div> : <p>지금 처리할 일이 없습니다.</p>}
    {payments.length > 0 && <div id="payments" className={dashboard.taskList}><h3>납부 확인</h3>{payments.map((payment, index) => {
      const urgency = tuitionUrgency(payment.due, tasks.today);
      return <div key={`${payment.href}-${payment.due}-${index}`} className={dashboard.payment}><Link href={payment.href}>
        <span className={dashboard.dueTag} style={{ background: urgency?.badge, color: urgency?.color }}>{urgency?.label}</span>
        <span>{dayLabel(payment.due)} · <b>{payment.name}</b></span>
        <strong>{payment.amount == null ? '수강료 미설정' : won(Number(payment.amount))}</strong>
      </Link><CopyPaymentMessage name={payment.name} message={paymentMessage(payment, tasks.today)} /></div>;
    })}<PaymentMessageFooter sample={paymentMessage(payments[0], tasks.today)} /></div>}
    <AttendanceBox days={tasks.attendance} today={tasks.today} canEdit={canEdit} />
    {tasks.consultations.length > 0 && <div className={dashboard.taskList}><h3>다가오는 상담</h3>{tasks.consultations.map((item, index) => <Link key={index} href={item.href}>
      <span className={dashboard.dueTag}>{dayLabel(item.date)}</span><span><b>{item.name}</b></span><strong>{item.time?.slice(0, 5) ?? '시간 미정'}</strong>
    </Link>)}</div>}
  </section>;
}
