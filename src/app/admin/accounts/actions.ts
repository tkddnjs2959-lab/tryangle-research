'use server';
import { friendly } from '@/lib/friendly-action';
import { revalidatePath } from 'next/cache';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { passwordHash } from '@/lib/trainer-auth';
import { db } from '@/lib/supabase';

async function requireManager() {
  const identity = await currentAdminIdentity();
  if (!identity || !['owner', 'admin'].includes(identity.role)) throw new Error('선생님 관리 권한이 없습니다.');
}
const optional = (value: FormDataEntryValue | null, max: number) => {
  const text = String(value ?? '').trim();
  if (text.length > max) throw new Error('입력 가능한 글자 수를 초과했습니다.');
  return text || null;
};
export const saveTrainerAccount = friendly(async (form: FormData) => {
  await requireManager();
  const id = String(form.get('id') ?? '');
  const loginId = String(form.get('loginId') ?? '').trim().toLowerCase();
  const displayName = String(form.get('displayName') ?? '').trim();
  const password = String(form.get('password') ?? '');
  const ageText = String(form.get('age') ?? '').trim();
  const age = ageText ? Number(ageText) : null;
  const phone = optional(form.get('phone'), 30);
  const email = optional(form.get('email'), 254);
  const address = optional(form.get('address'), 300);
  const memo = optional(form.get('memo'), 2000);
  const registeredOn = String(form.get('registeredOn') ?? '');
  const active = form.get('active') === 'on';
  if (id && !/^[0-9a-f-]{36}$/i.test(id)) throw new Error('선생님 계정을 확인해 주세요.');
  if (!/^[a-z0-9._-]{4,40}$/.test(loginId) || !displayName || displayName.length > 80) throw new Error('이름과 로그인 아이디를 확인해 주세요.');
  if (age !== null && (!Number.isInteger(age) || age < 1 || age > 120)) throw new Error('나이는 1~120세로 입력해 주세요.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('이메일 주소를 확인해 주세요.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(registeredOn) || Number.isNaN(Date.parse(registeredOn)) || new Date(registeredOn).toISOString().slice(0, 10) !== registeredOn) throw new Error('등록일을 확인해 주세요.');
  if ((!id || password) && (password.length < 12 || password.length > 128)) throw new Error('비밀번호는 12~128자로 입력해 주세요.');
  const client = db();
  const teacherName = id
    ? (await client.from('trainer_accounts').select('teacher_name').eq('id', id).single()).data?.teacher_name
    : `${displayName.replace(/\s*T$/, '')} T`;
  if (!teacherName) throw new Error('선생님 정보를 확인해 주세요.');
  const payload = {
    login_id: loginId, display_name: displayName, teacher_name: teacherName,
    age, phone, email, address, memo, registered_on: registeredOn, active,
    updated_at: new Date().toISOString(),
    ...(password ? { password_hash: passwordHash(password), failed_logins: 0, locked_at: null } : {}),
  };
  const result = id
    ? await client.from('trainer_accounts').update(payload).eq('id', id).select('id').single()
    : await client.from('trainer_accounts').insert(payload).select('id').single();
  if (result.error || !result.data) throw new Error('선생님 정보를 저장하지 못했습니다. 로그인 아이디 중복 여부를 확인해 주세요.');
  if (id && (!active || password)) await client.from('trainer_sessions').update({ revoked_at: new Date().toISOString() }).eq('account_id', id).is('revoked_at', null);
  revalidatePath('/admin/accounts');
});
