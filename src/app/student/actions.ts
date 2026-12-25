'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/supabase';
import { RETIRED_STUDENT_PASSWORD, passwordHash, signInStudent, signOutStudent, studentIdentity } from '@/lib/student-auth';
import { verifyTrainerPassword } from '@/lib/trainer-auth';

export async function studentLogin(form:FormData){
 const id=String(form.get('loginId')??'').trim().toLowerCase(),password=String(form.get('password')??'');
 if(!await signInStudent(id,password))redirect('/student/login?error=1');
 redirect('/student');
}
export async function studentLogout(){await signOutStudent();redirect('/student/login');}
export async function studentChangePassword(_previous:string|null,form:FormData):Promise<string|null>{
 const me=await studentIdentity();if(!me)redirect('/student/login');
 const current=String(form.get('currentPassword')??''),next=String(form.get('newPassword')??''),confirm=String(form.get('confirmPassword')??'');
 if(next.length<12||next.length>128||next!==confirm||next===current||next===RETIRED_STUDENT_PASSWORD)return '새 비밀번호는 12자 이상으로 입력하고 초기 비밀번호와 다르게 설정해 주세요.';
 const client=db();const account=await client.from('student_accounts').select('password_hash').eq('student_id',me.id).single();
 if(account.error||!verifyTrainerPassword(current,account.data.password_hash))return '현재 비밀번호를 확인해 주세요.';
 const updated=await client.from('student_accounts').update({password_hash:passwordHash(next),must_change_password:false,failed_logins:0,locked_at:null,updated_at:new Date().toISOString()}).eq('student_id',me.id).eq('password_hash',account.data.password_hash).select('student_id').single();
 if(updated.error||!updated.data)return '비밀번호를 변경하지 못했습니다. 다시 시도해 주세요.';
 await client.from('student_sessions').update({revoked_at:new Date().toISOString()}).eq('student_id',me.id).is('revoked_at',null);
 await signOutStudent();revalidatePath('/student');redirect('/student/login?changed=1');
}
