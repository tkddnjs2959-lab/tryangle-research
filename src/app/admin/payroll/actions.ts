'use server';
import { friendly } from '@/lib/friendly-action';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { uuid, validDate } from '@/lib/learning';
import { revalidatePath } from 'next/cache';
const amounts=['base_amount','lesson_amount','allowance_amount','bonus_amount','income_tax','local_tax','insurance_amount','other_deduction'] as const;
export const savePayroll = friendly(async (form: FormData) => {
 const me=await currentAdminIdentity();
 if(!me||!['owner','admin'].includes(me.role))throw new Error('관리자만 급여를 입력할 수 있습니다.');
 const trainer=String(form.get('trainer_id')??''),month=String(form.get('payroll_month')??''),paid=String(form.get('paid_on')??'');
 if(!uuid(trainer)||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)||(paid&&!validDate(paid)))throw new Error('선생님과 지급 월·날짜를 확인해 주세요.');
 const values:Record<string,number>={};
 for(const key of amounts){const text=String(form.get(key)??'').replace(/,/g,'').trim();const n=Number(text||0);if(!/^\d*$/.test(text)||!Number.isSafeInteger(n)||n<0||n>1000000000)throw new Error('금액은 0원부터 10억원까지 정수로 입력해 주세요.');values[key]=n;}
 const gross=amounts.slice(0,4).reduce((sum,k)=>sum+values[k],0),deduct=amounts.slice(4).reduce((sum,k)=>sum+values[k],0);
 if(deduct>gross)throw new Error('공제 합계가 지급 합계를 초과합니다.');
 const calculation=String(form.get('calculation_note')??'').trim(),memo=String(form.get('memo')??'').trim();
 if(calculation.length>3000||memo.length>2000)throw new Error('산정 근거와 메모 길이를 확인해 주세요.');
 const t=await db().from('trainer_accounts').select('display_name').eq('id',trainer).single();
 if(t.error||!t.data)throw new Error('선생님을 확인해 주세요.');
 const r=await db().from('trainer_payroll').upsert({trainer_id:trainer,payroll_month:month+'-01',teacher_name:t.data.display_name,...values,calculation_note:calculation,memo,paid_on:paid||null,updated_by:me.accountId,updated_at:new Date().toISOString()},{onConflict:'trainer_id,payroll_month'});
 if(r.error)throw new Error('급여를 저장하지 못했습니다.');
 revalidatePath('/admin/payroll');revalidatePath('/admin/revenue');revalidatePath('/admin/operations/costs');
});
