'use server';

import { friendly } from '@/lib/friendly-action';
import { revalidatePath } from 'next/cache';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';

const stages = ['new','contact_due','appointment','consulted','registered','closed'];

export const saveInquiryWorkflow = friendly(async (formData: FormData) => {
  if (!(await currentAdminIdentity())) throw new Error('관리자 로그인이 필요합니다.');
  const inquiryId = String(formData.get('inquiryId') ?? '');
  const stage = String(formData.get('stage') ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(inquiryId) || !stages.includes(stage)) throw new Error('상담 정보를 확인해 주세요.');
  const date = (field: string) => {
    const value = String(formData.get(field) ?? '').trim();
    if (value && !/^20\d{2}-\d{2}-\d{2}$/.test(value)) throw new Error('날짜를 확인해 주세요.');
    return value || null;
  };
  const { error } = await db().from('inquiry_workflow').upsert({
    inquiry_id: inquiryId,
    stage,
    assignee: String(formData.get('assignee') ?? '').trim().slice(0,100) || null,
    next_contact_on: date('nextContactOn'),
    appointment_on: date('appointmentOn'),
    note: String(formData.get('note') ?? '').trim().slice(0,2000) || null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'inquiry_id' });
  if (error) throw new Error('상담 진행 정보를 저장하지 못했습니다.');
  revalidatePath('/admin/inquiries');
  revalidatePath('/admin/dashboard');
});
