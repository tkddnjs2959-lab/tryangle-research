'use server';
import { revalidatePath } from 'next/cache';
import { friendly } from '@/lib/friendly-action';
import { requireLearning, uuid } from '@/lib/learning';
import { db } from '@/lib/supabase';

/** 학생이 수업할 수 있는 요일과 시간. 요일마다 한 구간씩 저장한다. */
export const saveAvailability = friendly(async (form: FormData) => {
  const me = await requireLearning();
  if (!me.admin) throw new Error('관리자만 저장할 수 있습니다.');
  const id = String(form.get('studentId') ?? '');
  if (!uuid(id)) throw new Error('학생을 확인해 주세요.');
  const slots = [...new Set(form.getAll('day').map(Number))].map(day => {
    const start = String(form.get(`start_${day}`) ?? ''), end = String(form.get(`end_${day}`) ?? '');
    const time = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!Number.isInteger(day) || day < 0 || day > 6 || !time.test(start) || !time.test(end)) throw new Error('선택한 요일의 시간을 입력해 주세요.');
    if (start >= end) throw new Error('끝나는 시간은 시작 시간보다 늦어야 합니다.');
    return { day, start, end };
  });
  const saved = await db().from('coaching_students').update({ preferred_slots: slots }).eq('id', id).neq('status', 'archived').select('id').maybeSingle();
  if (saved.error || !saved.data) throw new Error('가능한 시간을 저장하지 못했습니다.');
  for (const path of ['/admin/seats', '/admin/makeups', '/admin/operations/schedule']) revalidatePath(path);
});
