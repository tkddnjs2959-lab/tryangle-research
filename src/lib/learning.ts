import 'server-only';
import { currentAdminIdentity } from './admin-auth';
import { trainerIdentity } from './trainer-auth';
import { db } from './supabase';
export async function learningIdentity() {
 const admin=await currentAdminIdentity();
 if(admin && ['owner','admin'].includes(admin.role)) return {admin:true,id:admin.accountId,teacher:''};
 const trainer=await trainerIdentity();
 if(trainer) return {admin:false,id:trainer.id,teacher:trainer.teacherName};
 return null;
}
export async function requireLearning() {
 const me=await learningIdentity(); if(!me) throw new Error('로그인이 필요합니다.'); return me;
}
export async function requireLesson(id:string) {
 const me=await requireLearning();
 const r=await db().from('lesson_sessions').select('id,student_id,teacher_name,lesson_date,start_time,end_time').eq('id',id).single();
 if(r.error || !r.data || (!me.admin && r.data.teacher_name!==me.teacher)) throw new Error('담당 수업만 수정할 수 있습니다.');
 return {me,lesson:r.data};
}
export const koreanToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
/** 한국 시간 'YYYY-MM-DD HH:MM:SS'. 수업 날짜·시각과 문자열로 비교한다. */
export const koreanNow=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',dateStyle:'short',timeStyle:'medium'}).format(new Date());
export function validDate(value:string){return /^20\d{2}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
export const uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
