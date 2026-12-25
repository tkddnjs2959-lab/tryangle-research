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
/** 지난달 비용 중 고른 항목을 이번 달의 같은 날짜로 복사한다. 금액은 화면에서 고친 값을 쓴다. */
export const copyOperatingExpenses = friendly(async (form: FormData) => {
  await authorize();
  const month=String(form.get('month')??'');
  const ids=[...new Set(form.getAll('source').map(String))];
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) throw new Error('비용을 넣을 달을 확인해 주세요.');
  if (!ids.length) throw new Error('불러올 비용을 선택해 주세요.');
  if (ids.length>100 || !ids.every(id=>/^[0-9a-f-]{36}$/i.test(id))) throw new Error('비용 기록을 확인해 주세요.');
  const [year,monthNumber]=month.split('-').map(Number);
  const range=(offset:number)=>[0,1].map(step=>new Date(Date.UTC(year,monthNumber-1+offset+step,1)).toISOString().slice(0,10));
  const [previousStart,start]=range(-1),[,next]=range(0);
  const [source,current]=await Promise.all([
    db().from('operating_expenses').select('id,expense_date,category,description,amount').in('id',ids).gte('expense_date',previousStart).lt('expense_date',start),
    db().from('operating_expenses').select('expense_date,category,description').gte('expense_date',start).lt('expense_date',next),
  ]);
  if (source.error || current.error || source.data.length!==ids.length) throw new Error('지난달 비용이 바뀌었습니다. 새로고침한 뒤 다시 선택해 주세요.');
  const lastDay=new Date(Date.UTC(year,monthNumber,0)).getUTCDate();
  const rows=source.data.map(row=>{
    const amount=Number(String(form.get('amount-'+row.id)??'').replaceAll(',',''));
    if (form.get('amount-'+row.id)==='' || !Number.isSafeInteger(amount) || amount<0 || amount>1000000000) throw new Error(`‘${row.description}’ 금액을 확인해 주세요.`);
    return {expense_date:`${month}-${String(Math.min(Number(row.expense_date.slice(8)),lastDay)).padStart(2,'0')}`,category:row.category,description:row.description,amount,updated_at:new Date().toISOString()};
  });
  if (rows.some(row=>current.data.some(x=>x.expense_date===row.expense_date&&x.category===row.category&&x.description===row.description))) throw new Error('이미 불러온 비용이 있습니다. 새로고침한 뒤 다시 선택해 주세요.');
  const result=await db().from('operating_expenses').insert(rows);
  if (result.error) throw new Error('비용을 저장하지 못했습니다.');
  revalidatePath('/admin/operations/costs');
  revalidatePath('/admin/operations/closing');
  revalidatePath('/admin/revenue');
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
