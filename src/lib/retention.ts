import { addMonths } from './pair-dues';
import { monthlyDueForMonth } from './monthly-tuition';
import { privateEffectiveDue } from './private-payment-schedule';
import { pairAnchors, recurringTuitionDue } from './tuition-recurring';

type Student = { id: string; name: string; status: string; lesson_plan: string | null; homeroom_teacher: string | null; first_start_date: string | null };
type Registration = { student_id: string; service_month: string; paid_date: string | null; lesson_plan: string | null; teacher: string | null; deferral_status: string | null; deferral_requested_due_on: string | null };
type Package = { student_id: string; starts_on: string };
type Lesson = { id: string; student_id: string; lesson_date: string; start_time: string };
type Attendance = { status: string; deduct: boolean | null };
type Override = { student_id: string; kind: string; cycle_on: string; due_on: string };
type Deferral = { student_id: string; due_on: string; requested_due_on: string; status: string };

export type RenewalState = 'renewed' | 'waiting' | 'overdue' | 'left';
export type Renewal = { studentId: string; name: string; plan: string; teacher: string; due: string; state: RenewalState };
export type RenewalInput = {
  today: string; students: Student[]; registrations: Registration[]; packages: Package[]; lessons: Lesson[];
  attendance: Map<string, Attendance>; overrides: Override[]; deferrals: Deferral[]; firstDates: Map<string, string>;
};

const groupBy = <T extends { student_id: string }>(rows: T[]) => {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.student_id);
    if (group) group.push(row); else groups.set(row.student_id, [row]);
  }
  return groups;
};

/**
 * 한 번 이상 결제한 학생이 다시 결제할 차례마다 한 건을 만든다. 시간표가 아니라 결제 기록으로 판단한다.
 * 2:1은 납부한 달의 다음 달, 1:1은 4회 수강권을 다 쓰는 날이 기준이다.
 */
export function renewals(input: RenewalInput): Renewal[] {
  const { today, attendance } = input;
  const registrations = groupBy(input.registrations), packages = groupBy(input.packages), lessons = groupBy(input.lessons);
  const overrides = groupBy(input.overrides), deferrals = groupBy(input.deferrals);
  return input.students.flatMap(student => {
    const state = (renewed: boolean, due: string): RenewalState =>
      renewed ? 'renewed' : student.status !== 'active' ? 'left' : due < today ? 'overdue' : 'waiting';
    const row = (plan: string, teacher: string | null, due: string, renewed: boolean): Renewal =>
      ({ studentId: student.id, name: student.name, plan, teacher: teacher ?? '미배정', due, state: state(renewed, due) });
    const first = student.first_start_date ?? input.firstDates.get(student.id);
    const ownOverrides = overrides.get(student.id) ?? [];

    const own = registrations.get(student.id) ?? [];
    const planOf = (registration: Registration) => registration.lesson_plan ?? student.lesson_plan ?? '';
    const anchors = pairAnchors(ownOverrides.filter(item => item.kind === 'pair'), own);
    // 2:1에서 1:1로 옮긴 학생은 다음 달 2:1 납부가 없어도 그만둔 것이 아니다.
    const movedToPrivate = student.status === 'active' && Boolean(student.lesson_plan?.startsWith('one_'));
    const movedToPair = student.status === 'active' && Boolean(student.lesson_plan?.startsWith('pair_'));
    const pair = own.filter(item => item.paid_date && planOf(item).startsWith('pair_')).flatMap(paid => {
      const month = addMonths(paid.service_month.slice(0, 7), 1);
      const due = recurringTuitionDue(`${month}-01`, monthlyDueForMonth(first, month), anchors);
      const renewed = own.some(item => item.service_month.startsWith(month) && item.paid_date);
      return due && (renewed || !movedToPrivate) ? [row(planOf(paid), paid.teacher ?? student.homeroom_teacher, due, renewed)] : [];
    });

    const ordered = [...(packages.get(student.id) ?? [])].sort((a, b) => a.starts_on.localeCompare(b.starts_on));
    const plan = student.lesson_plan?.startsWith('one_') ? student.lesson_plan : 'one_team';
    const ownLessons = (lessons.get(student.id) ?? []).sort((a, b) => a.lesson_date.localeCompare(b.lesson_date) || a.start_time.localeCompare(b.start_time));
    const single = ordered.flatMap((pack, index) => {
      const next = ordered[index + 1]?.starts_on;
      const used = ownLessons.filter(lesson => {
        if (lesson.lesson_date < pack.starts_on || (next && lesson.lesson_date >= next)) return false;
        const record = attendance.get(lesson.id);
        return !record || (record.status !== 'closure' && record.deduct === true);
      });
      // 그만둔 학생은 앞으로의 수업이 없어 4회째 날짜가 없으므로 마지막 수업일로 본다.
      const fallback = used[3]?.lesson_date ?? next ?? (student.status === 'active' ? null : used.at(-1)?.lesson_date ?? pack.starts_on);
      const due = privateEffectiveDue(pack.starts_on, fallback, ownOverrides.filter(item => item.kind === 'private'), deferrals.get(student.id) ?? []);
      return due && (next || !movedToPair) ? [row(plan, student.homeroom_teacher, due, Boolean(next))] : [];
    });
    return [...pair, ...single];
  }).sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name, 'ko'));
}

/** 납부일이 지났거나 이미 그만둔 학생만 분모에 넣는다. 미리 낸 학생만 세어 비율이 높아 보이지 않게 한다. */
export function renewalRate(rows: Renewal[], today: string) {
  const decided = rows.filter(row => row.due < today || row.state === 'left');
  const renewed = decided.filter(row => row.state === 'renewed').length;
  return { decided: decided.length, renewed, rate: decided.length ? Math.round(renewed / decided.length * 100) : null };
}

/** 첫 수강권보다 먼저 들은 수업이 있는 1:1 학생. 첫 결제 기록이 빠졌을 수 있다. */
export function missingFirstPackage({ students, packages, lessons, attendance }: Pick<RenewalInput, 'students' | 'packages' | 'lessons' | 'attendance'>) {
  const firstPackage = new Map<string, string>();
  for (const pack of packages) if (!firstPackage.has(pack.student_id) || pack.starts_on < firstPackage.get(pack.student_id)!) firstPackage.set(pack.student_id, pack.starts_on);
  const missing = new Set(lessons.filter(lesson => firstPackage.has(lesson.student_id) && lesson.lesson_date < firstPackage.get(lesson.student_id)! && attendance.get(lesson.id)?.deduct === true).map(lesson => lesson.student_id));
  return students.filter(student => student.lesson_plan?.startsWith('one_') && missing.has(student.id)).map(student => student.name);
}

/** 학생마다 결제한 서로 다른 수강 월을 세어 평균을 낸다. */
export function averagePaidMonths(rows: { student_id: string; service_month: string }[]) {
  const months = new Map<string, Set<string>>();
  for (const row of rows) months.set(row.student_id, (months.get(row.student_id) ?? new Set()).add(row.service_month.slice(0, 7)));
  return { students: months.size, average: months.size ? [...months.values()].reduce((sum, own) => sum + own.size, 0) / months.size : 0 };
}
