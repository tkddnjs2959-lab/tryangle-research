'use server';
import { friendly } from '@/lib/friendly-action';
import { revalidatePath } from 'next/cache';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
export const saveAnnouncement = friendly(async (form: FormData) => {
 const admin=await currentAdminIdentity();if(!admin||!['owner','admin'].includes(admin.role))throw new Error('관리자만 공지를 게시할 수 있습니다.');
 const title=String(form.get('title')??'').trim(),body=String(form.get('body')??'').trim(),audience=String(form.get('audience')??'');
 const target=String(form.get(audience==='class'?'classId':'studentId')??'').trim();
 if(!title||title.length>160||!body||body.length>5000||!['all','students','staff','class','student'].includes(audience))throw new Error('공지 내용을 확인해 주세요.');
 if(['class','student'].includes(audience)&&!/^[0-9a-f-]{36}$/i.test(target))throw new Error('대상 ID를 확인해 주세요.');
 const result=await db().from('portal_announcements').insert({title,body,audience,class_id:audience==='class'?target:null,student_id:audience==='student'?target:null,published:true});
 if(result.error)throw new Error('공지를 게시하지 못했습니다. 대상 정보를 확인해 주세요.');
 revalidatePath('/notices');revalidatePath('/student');
});
export const updateAnnouncement = friendly(async (form: FormData) => {
 const admin=await currentAdminIdentity();if(!admin||!['owner','admin'].includes(admin.role))throw new Error('관리자만 공지를 수정할 수 있습니다.');
 const id=String(form.get('id')??''),title=String(form.get('title')??'').trim(),body=String(form.get('body')??'').trim();
 if(!/^[0-9a-f-]{36}$/i.test(id)||!title||title.length>160||!body||body.length>5000)throw new Error('공지 내용을 확인해 주세요.');
 const result=await db().from('portal_announcements').update({title,body,updated_at:new Date().toISOString()}).eq('id',id);
 if(result.error)throw new Error('공지를 수정하지 못했습니다.');
 revalidatePath('/notices');revalidatePath('/student');
});
export const deleteAnnouncement = friendly(async (form: FormData) => {
 const admin=await currentAdminIdentity();if(!admin||!['owner','admin'].includes(admin.role))throw new Error('관리자만 공지를 삭제할 수 있습니다.');
 const id=String(form.get('id')??'');if(!/^[0-9a-f-]{36}$/i.test(id))throw new Error('공지를 확인해 주세요.');
 const result=await db().from('portal_announcements').delete().eq('id',id);
 if(result.error)throw new Error('공지를 삭제하지 못했습니다.');
 revalidatePath('/notices');revalidatePath('/student');
});
