'use server';
import { revalidatePath } from 'next/cache';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { passwordHash, temporaryStudentPassword } from '@/lib/student-auth';
import { suggestStudentLoginId } from '@/lib/student-login-id';

export async function manageStudentAccount(form:FormData):Promise<string|null>{
 const admin=await currentAdminIdentity();
 if(!admin||!['owner','admin'].includes(admin.role))throw new Error('관리자만 학생 계정을 관리할 수 있습니다.');
 const id=String(form.get('studentId')??''),operation=String(form.get('operation')??'');
 if(!/^[0-9a-f-]{36}$/i.test(id)||!['issue','reset','disable','enable'].includes(operation))throw new Error('계정 요청을 확인해 주세요.');
 const temporary=temporaryStudentPassword();
 const client=db();
 const student=await client.from('coaching_students').select('name,contact,status').eq('id',id).single();
 if(student.error||student.data.status==='archived')throw new Error('학생을 확인해 주세요.');
 const existing=await client.from('student_accounts').select('student_id').eq('student_id',id).maybeSingle();
 if(existing.error)throw new Error('계정 상태를 확인하지 못했습니다.');
 if(operation==='issue'){
  if(existing.data)throw new Error('이미 발급된 계정입니다.');
  const suggested=suggestStudentLoginId(student.data.name,student.data.contact??'');
  const loginId=String(form.get('loginId')??suggested??'').trim().toLowerCase();
  const lastFour=(student.data.contact??'').replace(/\D/g,'').slice(-4);
  if(!/^[a-z]{1,12}\.[a-z]{1,20}[0-9]{4}$/.test(loginId)||lastFour.length!==4||!loginId.endsWith(lastFour))throw new Error('영문 아이디와 연락처 끝 4자리를 확인해 주세요.');
  const inserted=await client.from('student_accounts').insert({student_id:id,login_id:loginId,password_hash:passwordHash(temporary)}).select('student_id').single();
  if(inserted.error)throw new Error('계정을 발급하지 못했습니다. 로그인 아이디 중복을 확인해 주세요.');
 }else{
  if(!existing.data)throw new Error('먼저 계정을 발급해 주세요.');
  const payload=operation==='reset'?{password_hash:passwordHash(temporary),must_change_password:true,failed_logins:0,locked_at:null,updated_at:new Date().toISOString()}:operation==='disable'?{active:false,updated_at:new Date().toISOString()}:{active:true,failed_logins:0,locked_at:null,updated_at:new Date().toISOString()};
  const updated=await client.from('student_accounts').update(payload).eq('student_id',id);
  if(updated.error)throw new Error('계정을 변경하지 못했습니다.');
  await client.from('student_sessions').update({revoked_at:new Date().toISOString()}).eq('student_id',id).is('revoked_at',null);
 }
 revalidatePath('/admin/coaching');
 return operation==='issue'||operation==='reset'?temporary:null;
}
