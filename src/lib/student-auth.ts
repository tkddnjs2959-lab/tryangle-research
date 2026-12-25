import 'server-only';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { cookies } from 'next/headers';
import { db } from './supabase';
import { clientIp, lockedSeconds, recordFailure } from './login-throttle';
import { passwordHash, verifyTrainerPassword } from './trainer-auth';

// 공개 저장소에 노출됐던 과거 공통 초기 비밀번호. 로그인과 재사용을 막는 용도로만 남긴다.
export const RETIRED_STUDENT_PASSWORD = '123412341234';
// 헷갈리는 글자(0·o·1·l·i)를 뺀 임시 비밀번호. 발급·초기화할 때마다 새로 만든다.
const TEMPORARY_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export const temporaryStudentPassword = () => Array.from({length:12},()=>TEMPORARY_ALPHABET[randomInt(TEMPORARY_ALPHABET.length)]).join('');
const COOKIE = process.env.NODE_ENV === 'production' ? '__Host-tryangle_student' : 'tryangle_student';
const tokenHash = (value:string) => createHash('sha256').update(value).digest('hex');
export { passwordHash };

export async function studentIdentity(){
 const token=(await cookies()).get(COOKIE)?.value;
 if(!token||!/^[0-9a-f]{64}$/.test(token))return null;
 const result=await db().from('student_sessions').select('student_id,student_accounts!inner(login_id,must_change_password,active,locked_at)').eq('token_hash',tokenHash(token)).is('revoked_at',null).gt('expires_at',new Date().toISOString()).maybeSingle();
 if(result.error||!result.data)return null;
 const account=Array.isArray(result.data.student_accounts)?result.data.student_accounts[0]:result.data.student_accounts;
 if(!account?.active||account.locked_at)return null;
 const studentResult=await db().from('coaching_students').select('name,status').eq('id',result.data.student_id).maybeSingle();
 const student=studentResult.data;
 if(!student||student.status==='archived')return null;
 return {id:result.data.student_id,name:student.name,loginId:account.login_id,mustChangePassword:account.must_change_password};
}
export async function signInStudent(loginId:string,password:string){
 const ip=`student:${await clientIp()}`;
 if(await lockedSeconds(ip))return false;
 if(!/^[a-z]{1,12}\.[a-z]{1,20}[0-9]{4}$/.test(loginId)||password.length>128)return false;
 const result=await db().from('student_accounts').select('student_id,password_hash,active,locked_at').eq('login_id',loginId).maybeSingle();
 if(result.error)throw new Error('계정 정보를 확인하지 못했습니다.');
 if(password===RETIRED_STUDENT_PASSWORD){await recordFailure(ip);return false;}
 if(!result.data?.active||result.data.locked_at){await recordFailure(ip);return false;}
 const verified=verifyTrainerPassword(password,result.data.password_hash);
 const token=randomBytes(32).toString('hex');
 const attempt=await db().rpc('student_login_result',{account:result.data.student_id,expected_hash:result.data.password_hash,succeeded:verified,session_token:tokenHash(token)});
 if(attempt.error)throw new Error('로그인 상태를 확인하지 못했습니다.');
 if(!attempt.data){await recordFailure(ip);return false;}
 (await cookies()).set(COOKIE,token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:60*60*8});
 return true;
}
export async function signOutStudent(){
 const jar=await cookies();const token=jar.get(COOKIE)?.value;
 if(token)await db().from('student_sessions').update({revoked_at:new Date().toISOString()}).eq('token_hash',tokenHash(token));
 jar.delete(COOKIE);
}
