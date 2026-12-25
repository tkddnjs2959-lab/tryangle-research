'use server';
import { unwrap } from '@/lib/action-result';
import { friendly } from '@/lib/friendly-action';
import { getRecurringTuitionDue } from '@/lib/tuition-recurring-server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { destroySession } from '@/lib/admin-auth';
import { signInTrainer, signOutTrainer, trainerIdentity, passwordHash, verifyTrainerPassword } from '@/lib/trainer-auth';
import { db } from '@/lib/supabase';
import { saveAttendance } from '@/app/learning/actions';
import { validDate, uuid } from '@/lib/learning';
import { monthlyDueForMonth, monthlyStartForStudent } from '@/lib/monthly-tuition';

export async function trainerLogin(form: FormData) {
  const id=String(form.get('loginId')??'').trim().toLowerCase();
  const password=String(form.get('password')??'');
  if (!/^[a-z0-9._-]{4,40}$/.test(id) || password.length>128 || !(await signInTrainer(id,password))) redirect('/admin/login?trainer_error=1');
  // 같은 기기에 남은 대표 로그인이 선생님에게 이어지지 않게 끊는다.
  await destroySession();
  redirect('/trainer');
}
export async function trainerLogout() { await signOutTrainer(); redirect('/admin/login'); }
export const saveTrainerScheduleAttendance = friendly(async (form: FormData) => {
  const identity=await trainerIdentity();
  if(!identity)throw new Error('다시 로그인해 주세요.');
  const sessionId=String(form.get('sessionId')??'');
  if(!/^[0-9a-f-]{36}$/i.test(sessionId))throw new Error('수업을 확인해 주세요.');
  const client=db();
  const session=await client.from('lesson_sessions').select('student_id,teacher_name').eq('id',sessionId).maybeSingle();
  if(session.error||!session.data||session.data.teacher_name!==identity.teacherName)throw new Error('담당 수업만 출결을 입력할 수 있습니다.');
  const student=await client.from('coaching_students').select('id').eq('id',session.data.student_id).or(`homeroom_teacher.eq.${identity.teacherName},assistant_teacher.eq.${identity.teacherName}`).neq('status','archived').maybeSingle();
  if(student.error||!student.data)throw new Error('담당 학생만 출결을 입력할 수 있습니다.');
  unwrap(await saveAttendance(form));
  revalidatePath('/trainer');
});
export async function trainerRecordTuition(form: FormData) {
  const identity=await trainerIdentity();
  if (!identity) redirect('/trainer/login');
  const studentId=String(form.get('studentId')??'');
  const month=String(form.get('month')??'');
  if (!/^[0-9a-f-]{36}$/i.test(studentId) || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('학생과 월을 확인해 주세요.');
  const client=db();
  const student=await client.from('coaching_students').select('id,lesson_plan,homeroom_teacher,assistant_teacher,monthly_tuition,status,first_start_date').eq('id',studentId).or(`homeroom_teacher.eq.${identity.teacherName},assistant_teacher.eq.${identity.teacherName}`).single();
  if (student.error || !student.data || student.data.status==='archived') throw new Error('담당 학생만 수납을 확인할 수 있습니다.');
  if (!['pair_once','pair_twice'].includes(student.data.lesson_plan)) throw new Error('1:1은 관리자가 4회 수강권으로 결제를 등록합니다.');
  const existing=await client.from('coaching_monthly_registrations').select('id,paid_date,trainer_checked_at').eq('student_id',studentId).eq('service_month',month+'-01').maybeSingle();
  if (existing.error) throw new Error('수납 기록을 확인하지 못했습니다.');
  const oldDate=existing.data?.paid_date??null;
  const checkedAt=new Date().toISOString();
  if(existing.data?.trainer_checked_at)return;
  const saved=existing.data
    ? await client.from('coaching_monthly_registrations').update({trainer_checked_at:checkedAt,updated_at:checkedAt}).eq('id',existing.data.id)
    : await client.from('coaching_monthly_registrations').insert({student_id:studentId,service_month:month+'-01',trainer_checked_at:checkedAt,lesson_plan:student.data.lesson_plan,teacher:student.data.homeroom_teacher,tuition:student.data.monthly_tuition});
  if (saved.error) throw new Error('수납 확인을 저장하지 못했습니다.');
  const audit=await client.from('trainer_tuition_audit').insert({student_id:studentId,service_month:month+'-01',old_paid_date:oldDate,new_paid_date:oldDate,trainer_checked_at:checkedAt,trainer_account_id:identity.id});
  if (audit.error) throw new Error('수납 변경 이력을 기록하지 못했습니다. 관리자에게 문의해 주세요.');
  revalidatePath('/trainer');
  revalidatePath('/admin/operations/receipts');
}


export async function trainerRequestMonthlyDeferral(form: FormData) {
  const identity=await trainerIdentity();
  if (!identity) redirect('/trainer/login');
  const studentId=String(form.get('studentId')??'');
  const month=String(form.get('month')??'');
  const requestedDueOn=String(form.get('requestedDueOn')??'');
  const reason=String(form.get('reason')??'').trim();
  if (!/^[0-9a-f-]{36}$/i.test(studentId) || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month) || !/^20\d{2}-\d{2}-\d{2}$/.test(requestedDueOn) || !reason || reason.length>500) throw new Error('연기 희망일과 사유를 확인해 주세요.');
  const client=db();
  const student=await client.from('coaching_students').select('id,lesson_plan,homeroom_teacher,assistant_teacher,monthly_tuition,status,first_start_date').eq('id',studentId).or('homeroom_teacher.eq.'+identity.teacherName+',assistant_teacher.eq.'+identity.teacherName).single();
  if(student.error||!student.data||student.data.status==='archived'||!['pair_once','pair_twice'].includes(student.data.lesson_plan??'')) throw new Error('담당 2:1 학생만 연기 요청을 제출할 수 있습니다.');
  const due=monthlyDueForMonth(await monthlyStartForStudent(student.data),month);
  const effective=await getRecurringTuitionDue(studentId,'pair',month+'-01',due);
  if(!effective||!validDate(requestedDueOn)||requestedDueOn<=effective)throw new Error('학생별 납부 예정일 이후로 연기일을 선택해 주세요.');
  const existing=await client.from('coaching_monthly_registrations').select('id,paid_date,deferral_status').eq('student_id',studentId).eq('service_month',month+'-01').maybeSingle();
  if(existing.error)throw new Error('월 수납 기록을 확인하지 못했습니다.');
  if(existing.data?.paid_date)throw new Error('이미 납부 처리된 달은 연기 요청을 할 수 없습니다.');
  if(existing.data?.deferral_status==='approved')throw new Error('승인된 연기는 대표 계정에서 변경해 주세요.');
  if(existing.data?.deferral_status==='pending')throw new Error('대표 계정의 기존 연기 요청 승인을 기다려 주세요.');
  const values={deferral_original_due_on:effective,deferral_requested_due_on:requestedDueOn,deferral_reason:reason,deferral_status:'pending',deferral_decided_at:null,deferral_decided_by:null,updated_at:new Date().toISOString()};
  const saved=existing.data
    ? await client.from('coaching_monthly_registrations').update(values).eq('id',existing.data.id)
    : await client.from('coaching_monthly_registrations').insert({student_id:studentId,service_month:month+'-01',lesson_plan:student.data.lesson_plan,teacher:student.data.homeroom_teacher,tuition:student.data.monthly_tuition,...values});
  if(saved.error)throw new Error('연기 요청을 저장하지 못했습니다.');
  revalidatePath('/trainer'); revalidatePath('/admin/operations/receipts');
}

export async function trainerChangePassword(form: FormData) {
  const identity = await trainerIdentity();
  if (!identity) redirect('/trainer/login');
  const current = String(form.get('currentPassword') ?? '');
  const next = String(form.get('newPassword') ?? '');
  const confirm = String(form.get('confirmPassword') ?? '');
  if (next.length < 12 || next.length > 128 || next !== confirm) throw new Error('새 비밀번호를 12~128자로 확인해 주세요.');
  const client = db();
  const account = await client.from('trainer_accounts').select('password_hash').eq('id', identity.id).single();
  if (account.error || !account.data || !verifyTrainerPassword(current, account.data.password_hash)) throw new Error('현재 비밀번호가 올바르지 않습니다.');
  const saved = await client.from('trainer_accounts').update({ password_hash: passwordHash(next), updated_at: new Date().toISOString() }).eq('id', identity.id);
  if (saved.error) throw new Error('비밀번호를 변경하지 못했습니다.');
  await client.from('trainer_sessions').update({ revoked_at: new Date().toISOString() }).eq('account_id', identity.id).is('revoked_at', null);
  await signOutTrainer();
  redirect('/trainer/login');
}

export async function trainerSaveConsultation(form: FormData) {
  const identity = await trainerIdentity();
  if (!identity) throw new Error('다시 로그인해 주세요.');
  const studentId = String(form.get('studentId') ?? '');
  const date = String(form.get('date') ?? '');
  const time = String(form.get('time') ?? '');
  const note = String(form.get('note') ?? '').trim();
  const followUpDate = String(form.get('followUpDate') ?? '');
  const followUpTime = String(form.get('followUpTime') ?? '');
  const nextAction = String(form.get('nextAction') ?? '').trim();
  if (!uuid(studentId)) throw new Error('학생을 확인해 주세요.');
  if (!validDate(date) || (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) || (followUpDate && !validDate(followUpDate)) || (followUpTime && (!followUpDate || !/^([01]\d|2[0-3]):[0-5]\d$/.test(followUpTime)))) throw new Error('상담 날짜와 시간을 확인해 주세요.');
  if (!note || note.length > 3000 || nextAction.length > 500) throw new Error('상담 내용과 후속 조치를 확인해 주세요.');
  const client = db();
  const student = await client.from('coaching_students').select('id,status').eq('id', studentId).or(`homeroom_teacher.eq.${identity.teacherName},assistant_teacher.eq.${identity.teacherName}`).neq('status','archived').maybeSingle();
  if (student.error || !student.data) throw new Error('담당 학생만 상담 내용을 기록할 수 있습니다.');
  const result = await client.from('coaching_consultations').insert({
    student_id: studentId,
    consultation_date: date,
    consultation_time: time || null,
    status: 'done',
    teacher: identity.teacherName,
    note,
    follow_up_date: followUpDate || null,
    follow_up_time: followUpTime || null,
    next_action: nextAction || null,
  });
  if (result.error) throw new Error('상담 내용을 저장하지 못했습니다.');
  revalidatePath('/trainer');
  revalidatePath('/admin/calendar');
  revalidatePath('/admin/coaching');
}
