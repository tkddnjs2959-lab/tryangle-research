'use server';
import { getRecurringTuitionDue } from '@/lib/tuition-recurring-server';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/supabase';
import { requireLearning, validDate, uuid } from '@/lib/learning';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { nextPrivateDue, privateCycle } from '@/lib/private-tuition';

function refresh(){
  revalidatePath('/admin/operations/receipts');
  revalidatePath('/admin/operations/closing');
  revalidatePath('/trainer');
}
export async function requestPrivateDeferral(form:FormData){
  const me=await requireLearning();
  const studentId=String(form.get('studentId')??'');
  const due=String(form.get('dueOn')??'');
  const requested=String(form.get('requestedDueOn')??'');
  const reason=String(form.get('reason')??'').trim();
  if(!uuid(studentId)||!validDate(due)||!validDate(requested)||!reason||reason.length>500)throw new Error('연기 희망일과 사유를 확인해 주세요.');
  const client=db();
  const student=await client.from('coaching_students').select('id,lesson_plan,first_start_date,homeroom_teacher,assistant_teacher').eq('id',studentId).single();
  if(student.error||!student.data||!['one_lead','one_team'].includes(student.data.lesson_plan)||(!me.admin&&![student.data.homeroom_teacher,student.data.assistant_teacher].includes(me.teacher)))throw new Error('담당 1:1 학생만 요청할 수 있습니다.');
  const latest=await client.from('lesson_packages').select('starts_on').eq('student_id',studentId).order('starts_on',{ascending:false}).limit(1).maybeSingle();
  if(latest.error||privateCycle(student.data.first_start_date,latest.data?.starts_on)!==due)throw new Error('납부 예정일이 변경되었습니다. 다시 조회해 주세요.');
  const effective=await getRecurringTuitionDue(studentId,'private',due,nextPrivateDue(student.data.first_start_date,latest.data?.starts_on));
  const admin=await currentAdminIdentity();
  const owner=admin?.role==='owner';
  const existing=await client.from('private_tuition_deferrals').select('id,status,original_due_on').eq('student_id',studentId).eq('due_on',due).maybeSingle();
  if(existing.error||existing.data&&(existing.data.status==='pending'||(existing.data.status==='approved'&&!owner)))throw new Error('이미 처리 중이거나 승인된 연기 요청이 있습니다.');
  const original=(existing.data?.status==='approved'?existing.data.original_due_on:null)??effective;
  if(!original||requested<=original)throw new Error('현재 납부 예정일 이후의 연기일을 선택해 주세요.');
  const values={original_due_on:original,requested_due_on:requested,reason,status:owner?'approved':'pending',requested_by:(me.admin?'admin:':'trainer:')+me.id,decided_by:owner?admin.accountId:null,decided_at:owner?new Date().toISOString():null};
  const saved=existing.data
    ?await client.from('private_tuition_deferrals').update(values).eq('id',existing.data.id).eq('status',existing.data.status)
    :await client.from('private_tuition_deferrals').insert({student_id:studentId,due_on:due,...values});
  if(saved.error)throw new Error('연기 요청을 저장하지 못했습니다.');
  if(owner){const cleared=await client.from('tuition_due_overrides').delete().eq('student_id',studentId).eq('kind','private').eq('cycle_on',due);if(cleared.error)throw new Error('기존 예정일 설정을 정리하지 못했습니다.');}
  refresh();
}
export async function decidePrivateDeferral(form:FormData){
  const owner=await currentAdminIdentity();
  if(owner?.role!=='owner')throw new Error('대표 계정 권한이 필요합니다.');
  const id=String(form.get('id')??''),status=String(form.get('decision')??'');
  if(!uuid(id)||!['approved','rejected'].includes(status))throw new Error('요청을 확인해 주세요.');
  const r=await db().from('private_tuition_deferrals').update({status,decided_by:owner.accountId,decided_at:new Date().toISOString()}).eq('id',id).eq('status','pending').select('id,student_id,due_on').maybeSingle();
  if(r.error||!r.data)throw new Error('이미 처리되었거나 요청을 찾을 수 없습니다.');
  if(status==='approved'){const cleared=await db().from('tuition_due_overrides').delete().eq('student_id',r.data.student_id).eq('kind','private').eq('cycle_on',r.data.due_on);if(cleared.error)throw new Error('기존 예정일 설정을 정리하지 못했습니다.');}
  refresh();
}
