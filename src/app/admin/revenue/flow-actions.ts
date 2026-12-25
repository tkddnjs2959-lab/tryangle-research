'use server';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { friendly } from '@/lib/friendly-action';
import { uuid, validDate } from '@/lib/learning';
import { db } from '@/lib/supabase';

export const saveStatusChange = friendly(async (form: FormData) => {
  const me = await currentAdminIdentity();
  if (!me || !['owner', 'admin'].includes(me.role)) throw new Error('관리자만 날짜와 사유를 고칠 수 있습니다.');
  const id = String(form.get('id') ?? ''), date = String(form.get('date') ?? ''), reason = String(form.get('reason') ?? '').trim();
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  if (!uuid(id) || !validDate(date) || date > today) throw new Error('날짜는 오늘까지 입력할 수 있습니다.');
  if (reason.length > 300) throw new Error('사유는 300자까지 입력할 수 있습니다.');
  const change = await db().from('student_status_changes').select('coaching_students(first_start_date)').eq('id', id).single();
  if (change.error) throw new Error('변경 기록을 찾지 못했습니다.');
  const start = (change.data.coaching_students as unknown as { first_start_date: string | null } | null)?.first_start_date;
  if (start && date < start) throw new Error('첫 수업일보다 앞선 날짜는 입력할 수 없습니다.');
  const result = await db().from('student_status_changes').update({ changed_on: date, reason }).eq('id', id).select('id').single();
  if (result.error) throw new Error('날짜와 사유를 저장하지 못했습니다.');
});
