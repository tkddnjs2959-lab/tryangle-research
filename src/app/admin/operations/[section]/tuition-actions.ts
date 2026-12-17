'use server';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { revalidatePath } from 'next/cache';
import { validDate, uuid } from '@/lib/learning';

export async function recordTuition(form: FormData) {
  const identity=await currentAdminIdentity();
  if (!identity || identity.role!=='owner') throw new Error('관리자 권한이 필요합니다.');
  const id = String(form.get('studentId') ?? '');
  const month = String(form.get('month') ?? '');
  const paidDate = String(form.get('paidDate') ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month) || (paidDate && !/^20\d{2}-\d{2}-\d{2}$/.test(paidDate))) throw new Error('학생과 납부일을 확인해 주세요.');
  const type=await db().from('coaching_students').select('lesson_plan').eq('id',id).single();
  if(type.error||!['pair_once','pair_twice'].includes(type.data.lesson_plan)) throw new Error('1:1 결제는 4회 수강권 화면에서 등록해 주세요.');
  const existing = await db().from('coaching_monthly_registrations').select('id').eq('student_id',id).eq('service_month',month + '-01').maybeSingle();
  if (existing.error) throw new Error('등록 내역을 조회하지 못했습니다.');
  if (existing.data) {
    const result = await db().from('coaching_monthly_registrations').update({ paid_date:paidDate || null, updated_at:new Date().toISOString() }).eq('id',existing.data.id);
    if (result.error) throw new Error('납부일을 저장하지 못했습니다.');
  } else {
    const student = await db().from('coaching_students').select('lesson_plan, homeroom_teacher, monthly_tuition').eq('id',id).single();
    if (student.error) throw new Error('학생 정보를 찾지 못했습니다.');
    const result = await db().from('coaching_monthly_registrations').insert({student_id:id,service_month:month + '-01',lesson_plan:student.data.lesson_plan,teacher:student.data.homeroom_teacher,tuition:student.data.monthly_tuition,paid_date:paidDate || null});
    if (result.error) throw new Error('납부일을 저장하지 못했습니다. 다시 시도해 주세요.');
  }
  revalidatePath('/admin/operations/receipts');
  revalidatePath('/admin/operations/closing');
}


export async function decideMonthlyDeferral(form: FormData) {
  const identity=await currentAdminIdentity();
  if(identity?.role!=='owner')throw new Error('대표 계정 권한이 필요합니다.');
  const id=String(form.get('registrationId')??'');
  const decision=String(form.get('decision')??'');
  if(!/^[0-9a-f-]{36}$/i.test(id)||!['approved','rejected'].includes(decision))throw new Error('연기 요청을 확인해 주세요.');
  const result=await db().from('coaching_monthly_registrations').update({deferral_status:decision,deferral_decided_at:new Date().toISOString(),deferral_decided_by:identity.accountId,updated_at:new Date().toISOString()}).eq('id',id).eq('deferral_status','pending');
  if(result.error)throw new Error('연기 요청 처리를 저장하지 못했습니다.');
  revalidatePath('/admin/operations/receipts'); revalidatePath('/trainer');
}

export async function approveMonthlyDeferralDirect(form:FormData){
 const owner=await currentAdminIdentity();
 if(owner?.role!=='owner')throw new Error('대표 계정 권한이 필요합니다.');
 const studentId=String(form.get('studentId')??''),month=String(form.get('month')??'');
 const requested=String(form.get('requestedDueOn')??''),reason=String(form.get('reason')??'').trim();
 if(!uuid(studentId)||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)||!validDate(requested)||!reason||reason.length>500)throw new Error('연기 날짜와 사유를 확인해 주세요.');
 const due=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-1,0)).toISOString().slice(0,10);
 if(requested<=due)throw new Error('기존 납부 예정일 이후로 선택해 주세요.');
 const client=db();
 const student=await client.from('coaching_students').select('lesson_plan,homeroom_teacher,monthly_tuition').eq('id',studentId).single();
 if(student.error||!['pair_once','pair_twice'].includes(student.data.lesson_plan))throw new Error('2:1 학생을 확인해 주세요.');
 const existing=await client.from('coaching_monthly_registrations').select('id,paid_date').eq('student_id',studentId).eq('service_month',month+'-01').maybeSingle();
 if(existing.error||existing.data?.paid_date)throw new Error('이미 납부했거나 수납 기록을 확인할 수 없습니다.');
 const values={deferral_requested_due_on:requested,deferral_reason:reason,deferral_status:'approved',deferral_decided_at:new Date().toISOString(),deferral_decided_by:owner.accountId,updated_at:new Date().toISOString()};
 const saved=existing.data?await client.from('coaching_monthly_registrations').update(values).eq('id',existing.data.id).is('paid_date',null)
  :await client.from('coaching_monthly_registrations').insert({student_id:studentId,service_month:month+'-01',lesson_plan:student.data.lesson_plan,teacher:student.data.homeroom_teacher,tuition:student.data.monthly_tuition,...values});
 if(saved.error)throw new Error('연기를 저장하지 못했습니다.');
 revalidatePath('/admin/operations/receipts');revalidatePath('/trainer');
}
