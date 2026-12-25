'use server';
import { revalidatePath } from 'next/cache';
import { friendly } from '@/lib/friendly-action';
import { koreanNow, requireLearning, uuid } from '@/lib/learning';
import { db } from '@/lib/supabase';

/** 여러 수업의 출석·결석을 한 번에 저장한다. 이미 입력된 출결은 바꾸지 않는다. */
export const saveAttendanceBatch = friendly(async (form: FormData) => {
  const me = await requireLearning();
  if (!me.admin) throw new Error('관리자만 한 번에 저장할 수 있습니다.');
  const present = [...new Set(form.getAll('present').map(String))];
  const absent = [...new Set(form.getAll('absent').map(String))];
  const ids = [...present, ...absent];
  if (!ids.length) throw new Error('저장할 수업을 선택해 주세요.');
  if (ids.length > 100 || !ids.every(uuid) || new Set(ids).size !== ids.length) throw new Error('선택한 수업을 확인해 주세요.');

  const lessons = await db().from('lesson_sessions').select('id,lesson_date,start_time,coaching_students(lesson_plan)').in('id', ids);
  if (lessons.error || lessons.data.length !== ids.length) throw new Error('시간표가 바뀌었습니다. 새로고침한 뒤 다시 저장해 주세요.');
  const now = koreanNow();
  if (lessons.data.some(lesson => `${lesson.lesson_date} ${lesson.start_time}` > now)) throw new Error('아직 시작하지 않은 수업은 저장할 수 없습니다.');

  const absentIds = new Set(absent);
  const rows = lessons.data.map(lesson => {
    const plan = (lesson.coaching_students as unknown as { lesson_plan: string | null } | null)?.lesson_plan ?? '';
    const isAbsent = absentIds.has(lesson.id);
    if (isAbsent && !/^(one|pair)_/.test(plan)) throw new Error('수강 상품을 먼저 설정해 주세요.');
    return {
      session_id: lesson.id,
      status: isAbsent ? 'absent' : 'present',
      // 1:1 결석은 1회 차감, 2:1 결석은 월 수강료에 영향이 없다.
      deduct: isAbsent ? plan.startsWith('one_') : true,
      reason: '',
      makeup_for: null,
      updated_by: `admin:${me.id}`,
      updated_at: new Date().toISOString(),
    };
  });
  const saved = await db().from('lesson_attendance').upsert(rows, { onConflict: 'session_id', ignoreDuplicates: true }).select('session_id');
  if (saved.error) throw new Error('출결을 저장하지 못했습니다. 다시 시도해 주세요.');
  for (const path of ['/admin/dashboard', '/learning', '/trainer', '/admin/operations/receipts']) revalidatePath(path);
  if (saved.data.length < ids.length) throw new Error(`${saved.data.length}건을 저장했습니다. ${ids.length - saved.data.length}건은 다른 곳에서 이미 입력해 그대로 두었습니다.`);
});
