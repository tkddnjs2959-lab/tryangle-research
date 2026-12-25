'use server';
import { revalidatePath } from 'next/cache';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { friendly } from '@/lib/friendly-action';
import { uuid } from '@/lib/learning';
import { db } from '@/lib/supabase';
import { vendorCategories } from '@/lib/vendors';

async function authorize() {
  const identity = await currentAdminIdentity();
  if (!identity || !['owner', 'admin'].includes(identity.role)) throw new Error('업체 정보를 관리할 권한이 없습니다.');
}

const limits = { name: ['업체 이름', 100], contact_name: ['담당자', 50], phone: ['연락처', 30], email: ['이메일', 200], address: ['주소', 200], bank_name: ['은행', 30], account_number: ['계좌번호', 40], account_holder: ['예금주', 50], memo: ['메모', 2000] } as const;

export const saveVendor = friendly(async (form: FormData) => {
  await authorize();
  const id = String(form.get('id') ?? '');
  if (id && !uuid(id)) throw new Error('업체를 확인해 주세요.');
  const values: Record<string, string> = {};
  for (const [key, [label, max]] of Object.entries(limits)) {
    values[key] = String(form.get(key) ?? '').trim();
    if (values[key].length > max) throw new Error(`${label}은(는) ${max}자까지 입력할 수 있습니다.`);
  }
  if (!values.name) throw new Error('업체 이름을 입력해 주세요.');
  const category = String(form.get('category') ?? '');
  if (!Object.hasOwn(vendorCategories, category)) throw new Error('분류를 선택해 주세요.');
  if (values.phone && !/^[\d\s()+\-]+$/.test(values.phone)) throw new Error('연락처는 숫자와 하이픈(-)으로 입력해 주세요.');
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) throw new Error('이메일 주소를 확인해 주세요.');
  if (values.account_number && !/^[\d\s\-]+$/.test(values.account_number)) throw new Error('계좌번호는 숫자와 하이픈(-)으로 입력해 주세요.');
  const businessNumber = String(form.get('business_number') ?? '').replace(/[\s-]/g, '');
  if (businessNumber && !/^\d{10}$/.test(businessNumber)) throw new Error('사업자등록번호는 숫자 10자리로 입력해 주세요.');

  const payload = { ...values, category, business_number: businessNumber, active: form.get('active') !== 'false', updated_at: new Date().toISOString() };
  const result = id
    ? await db().from('vendors').update(payload).eq('id', id).select('id').maybeSingle()
    : await db().from('vendors').insert(payload).select('id').maybeSingle();
  if (result.error?.code === '23505') throw new Error('같은 이름의 업체가 이미 있습니다.');
  if (result.error || !result.data) throw new Error('업체 정보를 저장하지 못했습니다.');
  revalidatePath('/admin/vendors');
});

export const deleteVendor = friendly(async (form: FormData) => {
  await authorize();
  const id = String(form.get('id') ?? '');
  if (!uuid(id)) throw new Error('업체를 확인해 주세요.');
  const result = await db().from('vendors').delete().eq('id', id).select('id').maybeSingle();
  if (result.error || !result.data) throw new Error('업체를 삭제하지 못했습니다.');
  revalidatePath('/admin/vendors');
});
