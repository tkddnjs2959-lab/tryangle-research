'use server';
import { friendly } from '@/lib/friendly-action';
import { revalidatePath } from 'next/cache';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';

async function authorize() {
  const identity=await currentAdminIdentity();
  if (!identity || !['owner','admin'].includes(identity.role)) throw new Error('비용 관리 권한이 없습니다.');
}
const categories=['trainer','rent','marketing','utilities','supplies','other'];
export const saveOperatingExpense = friendly(async (form: FormData) => {
  await authorize();
  const id=String(form.get('id')??'');
  const date=String(form.get('date')??'');
  const category=String(form.get('category')??'');
  const description=String(form.get('description')??'').trim();
  const amount=Number(String(form.get('amount')??'').replaceAll(',',''));
  if (id && !/^[0-9a-f-]{36}$/i.test(id)) throw new Error('비용 기록을 확인해 주세요.');
  if (!/^20\d\d-(0[1-9]|1[0-2])-[0-3]\d$/.test(date) || Number.isNaN(Date.parse(date)) || !categories.includes(category) || !description || description.length>200 || !Number.isSafeInteger(amount) || amount<0 || amount>1000000000) throw new Error('비용 정보를 확인해 주세요.');
  const payload={expense_date:date,category,description,amount,updated_at:new Date().toISOString()};
  const result=id ? await db().from('operating_expenses').update(payload).eq('id',id).select('id').single() : await db().from('operating_expenses').insert(payload).select('id').single();
  if (result.error || !result.data) throw new Error('비용을 저장하지 못했습니다.');
  revalidatePath('/admin/operations/costs');
  revalidatePath('/admin/operations/closing');
});
export const removeOperatingExpense = friendly(async (form: FormData) => {
  await authorize();
  const id=String(form.get('id')??'');
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('비용 기록을 확인해 주세요.');
  const result=await db().from('operating_expenses').delete().eq('id',id);
  if (result.error) throw new Error('비용을 삭제하지 못했습니다.');
  revalidatePath('/admin/operations/costs');
  revalidatePath('/admin/operations/closing');
});
