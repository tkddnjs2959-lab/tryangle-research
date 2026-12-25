import 'server-only';
import { db } from './supabase';
import { readAll } from './read-all';
import { renewals } from './retention';

/** 재등록·유지기간 계산에 쓰는 전체 자료. 대표의 손익 보고와 선생님의 내 지표가 같은 숫자를 쓰도록 함께 쓴다. */
export async function loadRetentionData(today: string) {
  const [students, registrations, packages, lessons, attendance, overrides, deferrals, starts] = await Promise.all([
    readAll((a, b) => db().from('coaching_students').select('id,name,status,lesson_plan,homeroom_teacher,monthly_tuition,first_start_date').order('id').range(a, b)),
    readAll((a, b) => db().from('coaching_monthly_registrations').select('student_id,service_month,paid_date,lesson_plan,teacher,deferral_status,deferral_requested_due_on').order('id').range(a, b)),
    readAll((a, b) => db().from('lesson_packages').select('student_id,starts_on,paid_on').order('id').range(a, b)),
    readAll((a, b) => db().from('lesson_sessions').select('id,student_id,lesson_date,start_time,teacher_name,tuition_amount,tuition_session_count').order('id').range(a, b)),
    readAll((a, b) => db().from('lesson_attendance').select('session_id,status,deduct').order('session_id').range(a, b)),
    db().from('tuition_due_overrides').select('student_id,kind,cycle_on,due_on').limit(1000),
    db().from('private_tuition_deferrals').select('student_id,due_on,requested_due_on,status').limit(1000),
    db().from('coaching_first_lesson_dates').select('student_id,first_lesson_date').limit(1000),
  ]);
  if ([students, registrations, packages, lessons, attendance, overrides, deferrals, starts].some(result => result.error)) throw new Error('재등록 자료를 불러오지 못했습니다.');
  const attendanceById = new Map(attendance.data.map(row => [row.session_id, row]));
  return {
    students: students.data, registrations: registrations.data, packages: packages.data, lessons: lessons.data, attendanceById,
    renewals: renewals({
      today, students: students.data, registrations: registrations.data, packages: packages.data, lessons: lessons.data, attendance: attendanceById,
      overrides: overrides.data ?? [], deferrals: deferrals.data ?? [], firstDates: new Map((starts.data ?? []).map(row => [row.student_id, row.first_lesson_date])),
    }),
  };
}
