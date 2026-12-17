'use server';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { revalidatePath } from 'next/cache';
import { validDate, uuid } from '@/lib/learning';
import { monthlyDueForMonth, monthlyStartForStudent } from '@/lib/monthly-tuition';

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
  let approvedKey:{student_id:string;cycle_on:string}|null=null;
  if(decision==='approved'){
    const request=await db().from('coaching_monthly_registrations').select('student_id,service_month,paid_date,deferral_requested_due_on').eq('id',id).eq('deferral_status','pending').single();
    if(request.error||!request.data||request.data.paid_date)throw new Error('연기 요청 또는 납부 상태를 확인해 주세요.');
    approvedKey={student_id:request.data.student_id,cycle_on:request.data.service_month};
    const student=await db().from('coaching_students').select('id,first_start_date').eq('id',request.data.student_id).single();
    if(student.error||!student.data)throw new Error('학생 정보를 확인해 주세요.');
    const due=monthlyDueForMonth(await monthlyStartForStudent(student.data),request.data.service_month.slice(0,7));
    const override=await db().from('tuition_due_overrides').select('due_on').eq('student_id',request.data.student_id).eq('kind','pair').eq('cycle_on',request.data.service_month).maybeSingle();
    if(override.error)throw new Error('예정일을 조회하지 못했습니다.');
    const effective=override.data?.due_on??due;
    if(!effective||!request.data.deferral_requested_due_on||request.data.deferral_requested_due_on<=effective)throw new Error('변경된 납부 예정일을 확인한 후 연기를 다시 등록해 주세요.');
  }
  const result=await db().from('coaching_monthly_registrations').update({deferral_status:decision,deferral_decided_at:new Date().toISOString(),deferral_decided_by:identity.accountId,updated_at:new Date().toISOString()}).eq('id',id).eq('deferral_status','pending');
  if(result.error)throw new Error('연기 요청 처리를 저장하지 못했습니다.');
  if(approvedKey){const cleared=await db().from('tuition_due_overrides').delete().eq('student_id',approvedKey.student_id).eq('kind','pair').eq('cycle_on',approvedKey.cycle_on);if(cleared.error)throw new Error('기존 예정일 설정을 정리하지 못했습니다.');}
  revalidatePath('/admin/operations/receipts'); revalidatePath('/trainer');
}

export async function approveMonthlyDeferralDirect(form:FormData){
 const owner=await currentAdminIdentity();
 if(owner?.role!=='owner')throw new Error('대표 계정 권한이 필요합니다.');
 const studentId=String(form.get('studentId')??''),month=String(form.get('month')??'');
 const requested=String(form.get('requestedDueOn')??''),reason=String(form.get('reason')??'').trim();
 if(!uuid(studentId)||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)||!validDate(requested)||!reason||reason.length>500)throw new Error('연기 날짜와 사유를 확인해 주세요.');
 const client=db();
 const student=await client.from('coaching_students').select('id,lesson_plan,homeroom_teacher,monthly_tuition,first_start_date').eq('id',studentId).single();
 if(student.error||!['pair_once','pair_twice'].includes(student.data.lesson_plan))throw new Error('2:1 학생을 확인해 주세요.');
 const due=monthlyDueForMonth(await monthlyStartForStudent(student.data),month);
 const override=await client.from('tuition_due_overrides').select('due_on').eq('student_id',studentId).eq('kind','pair').eq('cycle_on',month+'-01').maybeSingle();
 if(override.error)throw new Error('예정일을 조회하지 못했습니다.');
 if(!(override.data?.due_on??due)||requested<=(override.data?.due_on??due??''))throw new Error('학생별 납부 예정일 이후로 선택해 주세요. 첫 수업일도 확인해 주세요.');
 const existing=await client.from('coaching_monthly_registrations').select('id,paid_date,deferral_original_due_on,deferral_status').eq('student_id',studentId).eq('service_month',month+'-01').maybeSingle();
 if(existing.error||existing.data?.paid_date)throw new Error('이미 납부했거나 수납 기록을 확인할 수 없습니다.');
 const original=override.data?.due_on??(existing.data?.deferral_status==='approved'?existing.data.deferral_original_due_on:null)??due;
 const values={deferral_original_due_on:original,deferral_requested_due_on:requested,deferral_reason:reason,deferral_status:'approved',deferral_decided_at:new Date().toISOString(),deferral_decided_by:owner.accountId,updated_at:new Date().toISOString()};
 const saved=existing.data?await client.from('coaching_monthly_registrations').update(values).eq('id',existing.data.id).is('paid_date',null)
  :await client.from('coaching_monthly_registrations').insert({student_id:studentId,service_month:month+'-01',lesson_plan:student.data.lesson_plan,teacher:student.data.homeroom_teacher,tuition:student.data.monthly_tuition,...values});
 if(saved.error)throw new Error('연기를 저장하지 못했습니다.');
 const cleared=await client.from('tuition_due_overrides').delete().eq('student_id',studentId).eq('kind','pair').eq('cycle_on',month+'-01');
 if(cleared.error)throw new Error('기존 예정일 설정을 정리하지 못했습니다.');
 revalidatePath('/admin/operations/receipts');revalidatePath('/trainer');
}
