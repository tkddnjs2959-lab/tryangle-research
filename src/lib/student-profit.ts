import { lessonValues } from './teacher-metrics';
import { salesVat } from './vat';

type Student = { id: string; name: string; status: string; lesson_plan: string | null; monthly_tuition: number | null };
type Lesson = { id: string; student_id: string; lesson_date: string; start_time: string; teacher_name: string; tuition_amount: number | null; tuition_session_count: number | null };
type Pay = { month: string; teacher: string; amount: number };
export type StudentProfit = {
  studentId: string; name: string; status: string; plan: string | null;
  /** 지금까지 받은 수강료 */
  sales: number; payments: number;
  /** 지난 수업의 금액(부가세 포함)과 그 부가세, 수업에 든 선생님 급여 */
  taught: number; lessons: number; vat: number; pay: number; profit: number;
  /** 급여 기록이 없어 비용을 빼지 못한 달 */
  missingPay: string[];
};

/**
 * 학생별 총 매출과 공헌이익(진행한 수업 금액 - 매출 부가세 - 선생님 급여 몫).
 * 급여는 그 달에 선생님이 맡은 타임 수로 나누고, 2:1 타임은 함께 들은 학생 수로 다시 나눈다.
 * 급여를 받지 않는 대표의 수업에는 비용이 없다. 임차료·광고비 같은 공통 비용은 빼지 않는다.
 */
export function studentProfits({ today, students, lessons, attendance, payments, payroll, paidTeachers }: {
  today: string; students: Student[]; lessons: Lesson[]; attendance: Map<string, { status: string; deduct: boolean | null }>;
  payments: { studentId: string; amount: number }[]; payroll: Pay[]; paidTeachers: Set<string>;
}): StudentProfit[] {
  const values = lessonValues({ lessons, students: new Map(students.map(row => [row.id, row])), attendance });
  const slotOf = (lesson: Lesson) => `${lesson.teacher_name}|${lesson.lesson_date}|${lesson.start_time}`;
  const monthOf = (lesson: Lesson) => `${lesson.teacher_name}|${lesson.lesson_date.slice(0, 7)}`;
  const slotStudents = new Map<string, number>(), monthSlots = new Map<string, Set<string>>();
  for (const { lesson } of values) {
    slotStudents.set(slotOf(lesson), (slotStudents.get(slotOf(lesson)) ?? 0) + 1);
    const slots = monthSlots.get(monthOf(lesson)) ?? new Set<string>();
    monthSlots.set(monthOf(lesson), slots.add(slotOf(lesson)));
  }
  const pay = new Map<string, number>();
  for (const row of payroll) pay.set(`${row.teacher}|${row.month}`, (pay.get(`${row.teacher}|${row.month}`) ?? 0) + row.amount);

  const rows = new Map(students.map(row => [row.id, { studentId: row.id, name: row.name, status: row.status, plan: row.lesson_plan, sales: 0, payments: 0, taught: 0, lessons: 0, vat: 0, pay: 0, profit: 0, missingPay: [] as string[] }]));
  for (const { studentId, amount } of payments) {
    const row = rows.get(studentId);
    if (row) { row.sales += amount; row.payments += 1; }
  }
  for (const { lesson, value } of values) {
    const row = rows.get(lesson.student_id);
    if (!row || lesson.lesson_date >= today) continue;
    row.taught += value;
    row.lessons += 1;
    row.vat += salesVat(lesson.lesson_date.slice(0, 7), value);
    const monthPay = pay.get(monthOf(lesson));
    if (monthPay !== undefined) row.pay += monthPay / monthSlots.get(monthOf(lesson))!.size / slotStudents.get(slotOf(lesson))!;
    else if (paidTeachers.has(lesson.teacher_name) && !row.missingPay.includes(lesson.lesson_date.slice(0, 7))) row.missingPay.push(lesson.lesson_date.slice(0, 7));
  }
  return [...rows.values()].map(row => ({ ...row, profit: row.taught - row.vat - row.pay }));
}
