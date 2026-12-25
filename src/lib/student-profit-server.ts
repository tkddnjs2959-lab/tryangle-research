import 'server-only';
import { currentAdminIdentity } from './admin-auth';
import { payrollGross } from './payroll';
import { readAll } from './read-all';
import { studentProfits, type StudentProfit } from './student-profit';
import { db } from './supabase';

/** 학생별 매출과 공헌이익. 대표(owner)가 아니면 자료를 읽지 않고 null을 돌려준다. */
export async function loadStudentProfits(): Promise<Map<string, StudentProfit> | null> {
  if ((await currentAdminIdentity())?.role !== 'owner') return null;
  const [students, lessons, attendance, registrations, packages, payroll, trainers] = await Promise.all([
    readAll((a, b) => db().from('coaching_students').select('id,name,status,lesson_plan,monthly_tuition').order('id').range(a, b)),
    readAll((a, b) => db().from('lesson_sessions').select('id,student_id,lesson_date,start_time,teacher_name,tuition_amount,tuition_session_count').order('id').range(a, b)),
    readAll((a, b) => db().from('lesson_attendance').select('session_id,status,deduct').order('session_id').range(a, b)),
    readAll((a, b) => db().from('coaching_monthly_registrations').select('student_id,tuition,paid_date').not('paid_date', 'is', null).order('id').range(a, b)),
    readAll((a, b) => db().from('lesson_packages').select('student_id,amount').order('id').range(a, b)),
    readAll((a, b) => db().from('trainer_payroll').select('trainer_id,payroll_month,base_amount,lesson_amount,allowance_amount,bonus_amount').order('id').range(a, b)),
    db().from('trainer_accounts').select('id,teacher_name'),
  ]);
  if ([students, lessons, attendance, registrations, packages, payroll, trainers].some(result => result.error)) throw new Error('학생별 매출 자료를 불러오지 못했습니다.');
  const teachers = new Map((trainers.data ?? []).map(row => [row.id, row.teacher_name as string]));
  const rows = studentProfits({
    today: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date()),
    students: students.data, lessons: lessons.data, attendance: new Map(attendance.data.map(row => [row.session_id, row])),
    payments: [
      ...registrations.data.map(row => ({ studentId: row.student_id, amount: Number(row.tuition ?? 0) })),
      ...packages.data.map(row => ({ studentId: row.student_id, amount: Number(row.amount) })),
    ],
    payroll: payroll.data.flatMap(row => teachers.has(row.trainer_id) ? [{ month: row.payroll_month.slice(0, 7), teacher: teachers.get(row.trainer_id)!, amount: payrollGross(row) }] : []),
    paidTeachers: new Set(teachers.values()),
  });
  return new Map(rows.map(row => [row.studentId, row]));
}
