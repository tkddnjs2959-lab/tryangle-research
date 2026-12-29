import 'server-only';
import { db } from './supabase';
import { payrollGross } from './payroll';
import type { loadRetentionData } from './retention-data';
import { teacherResults, type TeacherResult } from './teacher-metrics';
import { salesVat } from './vat';

type Data = Pick<Awaited<ReturnType<typeof loadRetentionData>>, 'students' | 'lessons' | 'attendanceById'>;
export type TeacherPnl = TeacherResult & { vat: number; pay: number | undefined; profit: number | undefined };

/** 선생님별 공헌이익(수업 금액 - 매출 부가세 - 공제 전 급여). 급여 기록이 없으면 pay와 profit은 undefined. 홈과 손익 보고가 함께 쓴다. */
export async function loadTeacherPnl({ month, today, canSeePayroll, data }: { month: string; today: string; canSeePayroll: boolean; data: Data }): Promise<{ teachers: TeacherPnl[]; payrollTotal: number }> {
  const [payroll, trainers] = await Promise.all([
    canSeePayroll ? db().from('trainer_payroll').select('trainer_id,base_amount,lesson_amount,allowance_amount,bonus_amount').eq('payroll_month', `${month}-01`) : null,
    canSeePayroll ? db().from('trainer_accounts').select('id,teacher_name') : null,
  ]);
  if (payroll?.error || trainers?.error) throw new Error('선생님별 손익 자료를 불러오지 못했습니다.');
  const taught = teacherResults({ month, today, lessons: data.lessons, students: new Map(data.students.map(row => [row.id, row])), attendance: data.attendanceById });
  const teacherByTrainer = new Map((trainers?.data ?? []).map(row => [row.id, row.teacher_name]));
  const payByTeacher = new Map<string, number>();
  let payrollTotal = 0;
  for (const row of payroll?.data ?? []) {
    payrollTotal += payrollGross(row);
    const name = teacherByTrainer.get(row.trainer_id);
    if (name) payByTeacher.set(name, (payByTeacher.get(name) ?? 0) + payrollGross(row));
  }
  const idlePaid = [...payByTeacher.keys()].filter(name => !taught.some(row => row.teacher === name)).map(teacher => ({ teacher, value: 0, taughtValue: 0, slots: 0, students: 0 }));
  return { teachers: [...taught, ...idlePaid].map(row => {
    const vat = Math.round(salesVat(month, row.value)), pay = payByTeacher.get(row.teacher);
    return { ...row, vat, pay, profit: pay === undefined ? undefined : row.value - vat - pay };
  }), payrollTotal };
}
