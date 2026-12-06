'use server';
import { revalidatePath } from 'next/cache';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { trainerIdentity } from '@/lib/trainer-auth';
import { db } from '@/lib/supabase';
export async function saveLessonFeedback(form:FormData){
 const admin=await currentAdminIdentity(),trainer=admin?null:await trainerIdentity();
 if(!admin&&!trainer)throw new Error('선생님 로그인이 필요합니다.');
 const sessionId=String(form.get('sessionId')??''),body=String(form.get('body')??'').trim(),published=form.get('published')==='on';
 if(!/^[0-9a-f-]{36}$/i.test(sessionId)||!body||body.length>3000)throw new Error('수업과 피드백 내용을 확인해 주세요.');
 const client=db();const lesson=await client.from('lesson_sessions').select('student_id,teacher_name').eq('id',sessionId).single();
 if(lesson.error)throw new Error('수업을 찾지 못했습니다.');
 if(trainer){
  if(lesson.data.teacher_name!==trainer.teacherName)throw new Error('담당 수업만 작성할 수 있습니다.');
  const student=await client.from('coaching_students').select('id').eq('id',lesson.data.student_id).or(`homeroom_teacher.eq.${trainer.teacherName},assistant_teacher.eq.${trainer.teacherName}`).maybeSingle();
  if(student.error||!student.data)throw new Error('담당 학생만 작성할 수 있습니다.');
 }
 const result=await client.from('lesson_feedback').upsert({session_id:sessionId,student_id:lesson.data.student_id,body,published,author_name:trainer?.displayName??'관리자',updated_at:new Date().toISOString()},{onConflict:'session_id'});
 if(result.error)throw new Error('피드백을 저장하지 못했습니다.');
 revalidatePath('/student');revalidatePath('/trainer');revalidatePath('/admin/coaching');
}
