import 'server-only';
import { koreanNow } from './learning';
import { db } from './supabase';
import { readAll } from './read-all';
import { addMonths, openPairDues } from './pair-dues';
import { pairAnchors } from './tuition-recurring';
import { privateEffectiveDue, privatePaymentSchedule } from './private-payment-schedule';

export type PaymentTask = { name: string; due: string; amount: number | null; href: string };
export type AttendanceDay = { date: string; lessons: { id: string; name: string; time: string; teacher: string; isPrivate: boolean; started: boolean }[] };
export type AdminTasks = {
  today: string;
  overdue: PaymentTask[];
  soon: PaymentTask[];
  deferrals: number;
  undecided: { count: number; month: string };
  missingAttendance: number;
  attendance: AttendanceDay[];
  consultations: { date: string; time: string | null; name: string; href: string }[];
};

/** 홈의 '오늘 할 일'. 조회만 하며 시간표나 반을 만들지 않는다. */
export async function loadAdminTasks(today: string): Promise<AdminTasks | null> {
  const until = new Date(Date.parse(today) + 7 * 86400000).toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const [students, registrations, packages, sessions, attendance, deferrals, overrides, consultations, starts] = await Promise.all([
    db().from('coaching_students').select('id,name,lesson_plan,first_start_date,monthly_tuition').eq('status', 'active').limit(1000),
    readAll((a, b) => db().from('coaching_monthly_registrations').select('student_id,service_month,paid_date,tuition,deferral_status,deferral_requested_due_on').order('id').range(a, b)),
    readAll((a, b) => db().from('lesson_packages').select('student_id,starts_on').order('id').range(a, b)),
    readAll((a, b) => db().from('lesson_sessions').select('id,student_id,lesson_date,start_time,teacher_name').order('id').range(a, b)),
    readAll((a, b) => db().from('lesson_attendance').select('session_id,status,deduct').order('session_id').range(a, b)),
    db().from('private_tuition_deferrals').select('student_id,due_on,requested_due_on,status').limit(1000),
    db().from('tuition_due_overrides').select('student_id,kind,cycle_on,due_on').limit(1000),
    db().from('coaching_consultations').select('consultation_date,consultation_time,follow_up_date,follow_up_time,status,coaching_students(name)').neq('status', 'canceled').or(`and(follow_up_date.gte.${today},follow_up_date.lte.${until}),and(status.eq.planned,consultation_date.gte.${today},consultation_date.lte.${until})`).limit(1000),
    db().from('coaching_first_lesson_dates').select('student_id,first_lesson_date').limit(1000),
  ]);
  if ([students, registrations, packages, sessions, attendance, deferrals, overrides, consultations, starts].some(result => result.error)) return null;

  const attendanceById = new Map(attendance.data.map(row => [row.session_id, row]));
  const firstDates = new Map((starts.data ?? []).map(row => [row.student_id, row.first_lesson_date]));
  const planById = new Map((students.data ?? []).map(row => [row.id, row.lesson_plan]));
  const payments = (students.data ?? []).flatMap((student): PaymentTask[] => {
    const own = <T extends { student_id: string }>(rows: T[] | null) => (rows ?? []).filter(row => row.student_id === student.id);
    const ownOverrides = own(overrides.data);
    const ownSessions = own(sessions.data);
    const q = encodeURIComponent(student.name);
    if (student.lesson_plan?.startsWith('pair_')) {
      const rows = own(registrations.data);
      return openPairDues({
        first: student.first_start_date ?? firstDates.get(student.id),
        today,
        registrations: rows,
        anchors: pairAnchors(ownOverrides.filter(row => row.kind === 'pair'), rows),
        attendedMonths: new Set(ownSessions.map(row => row.lesson_date.slice(0, 7))),
      }).map(open => ({
        name: student.name,
        due: open.due,
        amount: rows.find(row => row.service_month.startsWith(open.month))?.tuition ?? student.monthly_tuition,
        href: `/admin/operations/receipts?tab=pair&month=${open.month}&q=${q}`,
      }));
    }
    if (!student.lesson_plan?.startsWith('one_')) return [];
    const schedule = privatePaymentSchedule(student.first_start_date, own(packages.data), ownSessions, attendanceById);
    const due = privateEffectiveDue(schedule.cycle, schedule.due, ownOverrides.filter(row => row.kind === 'private'), own(deferrals.data), schedule.legacyCycle);
    return due ? [{ name: student.name, due, amount: student.monthly_tuition, href: `/admin/operations/receipts?tab=one&month=${month}&q=${q}` }] : [];
  }).sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name, 'ko'));

  // 2:1 결석은 월 수강료에 영향이 없으므로 차감을 결정할 필요가 없다.
  const undecided = sessions.data.filter(row => {
    const record = attendanceById.get(row.id);
    return record?.deduct === null && (record.status === 'canceled' || (record.status === 'absent' && Boolean(planById.get(row.student_id)?.startsWith('one_'))));
  });
  const recentMonth = addMonths(month, -1);
  const nameById = new Map((students.data ?? []).map(row => [row.id, row.name]));
  const now = koreanNow();
  const missing = sessions.data.filter(row => row.lesson_date <= today && row.lesson_date.slice(0, 7) >= recentMonth && planById.has(row.student_id) && !attendanceById.has(row.id));
  const summary = (rows: { lesson_date: string }[]) => ({
    count: rows.length,
    month: rows.map(row => row.lesson_date.slice(0, 7)).sort()[0] ?? month,
  });

  const upcoming = (consultations.data ?? []).flatMap(row => {
    const name = (row.coaching_students as unknown as { name: string } | null)?.name ?? '학생';
    return [
      ...(row.status === 'planned' ? [{ date: row.consultation_date, time: row.consultation_time }] : []),
      ...(row.follow_up_date ? [{ date: row.follow_up_date, time: row.follow_up_time }] : []),
    ].filter(item => item.date >= today && item.date <= until)
      .map(item => ({ ...item, name, href: `/admin/calendar?month=${item.date.slice(0, 7)}&day=${item.date}` }));
  }).sort((a, b) => (a.date + (a.time ?? '99')).localeCompare(b.date + (b.time ?? '99')));

  return {
    today,
    overdue: payments.filter(row => row.due < today),
    soon: payments.filter(row => row.due >= today && row.due <= until),
    deferrals: registrations.data.filter(row => row.deferral_status === 'pending').length + (deferrals.data ?? []).filter(row => row.status === 'pending').length,
    undecided: summary(undecided),
    missingAttendance: missing.filter(row => row.lesson_date < today).length,
    attendance: [...new Set(missing.map(row => row.lesson_date))].sort().map(date => ({
      date,
      lessons: missing.filter(row => row.lesson_date === date).map(row => ({
        id: row.id,
        name: nameById.get(row.student_id) ?? '학생',
        time: row.start_time.slice(0, 5),
        teacher: row.teacher_name,
        isPrivate: Boolean(planById.get(row.student_id)?.startsWith('one_')),
        started: `${row.lesson_date} ${row.start_time}` <= now,
      })).sort((a, b) => a.time.localeCompare(b.time) || a.name.localeCompare(b.name, 'ko')),
    })),
    consultations: upcoming,
  };
}
