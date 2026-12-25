'use server';
import { revalidatePath } from 'next/cache';
import { friendly } from '@/lib/friendly-action';
import { recordAttendance } from '@/lib/attendance-batch';
import { requireLearning, uuid } from '@/lib/learning';

/** 여러 수업의 출석·결석을 한 번에 저장한다. 이미 입력된 출결은 바꾸지 않는다. */
export const saveAttendanceBatch = friendly(async (form: FormData) => {
  const me = await requireLearning();
  if (!me.admin) throw new Error('관리자만 한 번에 저장할 수 있습니다.');
  const present = [...new Set(form.getAll('present').map(String))];
  const absent = [...new Set(form.getAll('absent').map(String))];
  const ids = [...present, ...absent];
  if (!ids.length) throw new Error('저장할 수업을 선택해 주세요.');
  if (ids.length > 100 || !ids.every(uuid) || new Set(ids).size !== ids.length) throw new Error('선택한 수업을 확인해 주세요.');

  const saved = await recordAttendance(new Map([...present.map(id => [id, 'present'] as const), ...absent.map(id => [id, 'absent'] as const)]), `admin:${me.id}`);
  for (const path of ['/admin/dashboard', '/learning', '/trainer', '/admin/operations/receipts']) revalidatePath(path);
  if (saved < ids.length) throw new Error(`${saved}건을 저장했습니다. ${ids.length - saved}건은 다른 곳에서 이미 입력해 그대로 두었습니다.`);
});
