type Lesson = {
  student_id: string; lesson_date: string; start_time: string; teacher_name: string;
  tuition_amount: number | null; tuition_session_count: number | null;
};
type Student = { lesson_plan: string | null; monthly_tuition: number | null };
type Attendance = { status: string; deduct: boolean | null };
export type TeacherResult = { teacher: string; value: number; taughtValue: number; slots: number; students: number };

/**
 * 한 달 동안 실제로 가르친(가르칠) 수업 금액을 선생님별로 나눈다.
 * 휴강과 차감하지 않은 1:1 결석은 뺀다. 2:1은 월 정액이므로 수업이 5번인 달에도 월 수강료를 넘지 않게 나눈다.
 */
export function teacherResults<T extends Lesson & { id: string }>({ month, today, lessons, students, attendance }: {
  month: string; today: string; lessons: T[]; students: Map<string, Student>; attendance: Map<string, Attendance>;
}): TeacherResult[] {
  const isPair = (id: string) => Boolean(students.get(id)?.lesson_plan?.startsWith('pair_'));
  const counted = lessons.filter(lesson => {
    if (!lesson.lesson_date.startsWith(month)) return false;
    const record = attendance.get(lesson.id);
    if (record?.status === 'closure') return false;
    return isPair(lesson.student_id) || record?.deduct !== false;
  });
  const lessonsByStudent = new Map<string, number>();
  for (const lesson of counted) lessonsByStudent.set(lesson.student_id, (lessonsByStudent.get(lesson.student_id) ?? 0) + 1);

  const byTeacher = new Map<string, { value: number; taughtValue: number; slots: Set<string>; students: Set<string> }>();
  for (const lesson of counted) {
    const student = students.get(lesson.student_id);
    const amount = Number(lesson.tuition_amount ?? student?.monthly_tuition ?? 0);
    const planned = lesson.tuition_session_count ?? (student?.lesson_plan === 'pair_twice' ? 8 : 4);
    const value = amount / (isPair(lesson.student_id) ? Math.max(planned, lessonsByStudent.get(lesson.student_id)!) : planned);
    const row = byTeacher.get(lesson.teacher_name) ?? { value: 0, taughtValue: 0, slots: new Set(), students: new Set() };
    row.value += value;
    if (lesson.lesson_date < today) row.taughtValue += value;
    row.slots.add(`${lesson.lesson_date}|${lesson.start_time}`);
    row.students.add(lesson.student_id);
    byTeacher.set(lesson.teacher_name, row);
  }
  return [...byTeacher].map(([teacher, row]) => ({ teacher, value: row.value, taughtValue: row.taughtValue, slots: row.slots.size, students: row.students.size }))
    .sort((a, b) => b.value - a.value);
}
