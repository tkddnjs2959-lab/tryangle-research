type Student = { id: string; name: string; status: string; lesson_plan: string | null; homeroom_teacher: string | null; monthly_tuition: number | null; first_start_date: string | null };
type Registration = { student_id: string; service_month: string; paid_date: string | null; tuition: number | null; lesson_plan: string | null; teacher: string | null };
type Package = { student_id: string; starts_on: string; paid_on: string; amount: number };
export type Sale = { student_id: string; name: string; product: string; teacher: string; service_month: string; paid_on: string | null; amount: number; kind: 'pair' | 'one' };

const monthOf = (date: string) => date.slice(0, 7);

/**
 * 월 매출 한 건씩. 돈을 받은 달이 아니라 수강 월(1:1은 수강권 시작 월)에 잡고, 아직 못 받은 금액도 포함한다.
 * 홈과 손익 보고가 같은 숫자를 쓰도록 함께 쓴다.
 */
export function monthlySales({ students, registrations, packages, firstDates, lessonMonths, months, viewMonth, today }: {
  students: Student[]; registrations: Registration[]; packages: Package[]; firstDates: Map<string, string>;
  /** 수업이 있는 '학생 id|월' */
  lessonMonths: Set<string>;
  /** 납부 기록이 없는 2:1 수강료를 채울 달 */
  months: string[]; viewMonth: string; today: string;
}): Sale[] {
  const byStudent = new Map(students.map(row => [row.id, row]));
  const sales: Sale[] = [];
  const registered = new Set<string>();
  for (const row of registrations) {
    const student = byStudent.get(row.student_id), plan = row.lesson_plan ?? student?.lesson_plan ?? '';
    if (!plan.startsWith('pair_')) continue;
    registered.add(`${row.student_id}|${monthOf(row.service_month)}`);
    if (row.tuition != null || student?.monthly_tuition != null) sales.push({ student_id: row.student_id, name: student?.name ?? '학생', product: plan, teacher: row.teacher ?? student?.homeroom_teacher ?? '미배정', service_month: monthOf(row.service_month), paid_on: row.paid_date, amount: Number(row.tuition ?? student?.monthly_tuition), kind: 'pair' });
  }
  // 2:1은 월 납부 기록이 만들어지기 전에도 수강료가 생긴다.
  // 어느 달을 조회하든 같은 달의 매출이 같도록 조회 월이 아니라 오늘을 기준으로 채운다.
  const thisMonth = monthOf(today), lastBilledMonth = viewMonth > thisMonth ? viewMonth : thisMonth;
  for (const student of students) {
    if (student.status !== 'active' || !student.lesson_plan?.startsWith('pair_') || student.monthly_tuition == null) continue;
    const first = student.first_start_date ?? firstDates.get(student.id);
    for (const month of months) {
      const key = `${student.id}|${month}`;
      if (month > lastBilledMonth || (first && month < monthOf(first)) || registered.has(key)) continue;
      if (!lessonMonths.has(key) && !(month >= thisMonth && first && first <= today)) continue;
      sales.push({ student_id: student.id, name: student.name, product: student.lesson_plan, teacher: student.homeroom_teacher ?? '미배정', service_month: month, paid_on: null, amount: Number(student.monthly_tuition), kind: 'pair' });
    }
  }
  for (const row of packages) {
    const student = byStudent.get(row.student_id);
    sales.push({ student_id: row.student_id, name: student?.name ?? '학생', product: student?.lesson_plan?.startsWith('one_') ? student.lesson_plan : 'one_team', teacher: student?.homeroom_teacher ?? '미배정', service_month: monthOf(row.starts_on), paid_on: row.paid_on, amount: Number(row.amount), kind: 'one' });
  }
  return sales;
}
