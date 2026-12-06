'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { trainerIdentity } from '@/lib/trainer-auth';
import { db } from '@/lib/supabase';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i;

export async function saveTrainerStudentPhoto(_previous: string | null, form: FormData): Promise<string | null> {
  const identity = await trainerIdentity();
  if (!identity) return '다시 로그인해 주세요.';
  const studentId = String(form.get('studentId') ?? '');
  if (!UUID.test(studentId)) return '학생 정보를 확인할 수 없습니다.';
  const photo = form.get('photo');
  if (!(photo instanceof File) || photo.size === 0 || photo.size > 300_000 || photo.type !== 'image/webp') {
    return 'WebP 형식의 300KB 이하 사진을 선택해 주세요.';
  }
  const bytes = new Uint8Array(await photo.arrayBuffer());
  const signature = String.fromCharCode(...bytes.slice(0, 4)) + String.fromCharCode(...bytes.slice(8, 12));
  if (signature !== 'RIFFWEBP') return '사진 형식을 확인해 주세요.';

  const client = db();
  const teacherFilter = `homeroom_teacher.eq.${identity.teacherName},assistant_teacher.eq.${identity.teacherName}`;
  const student = await client.from('coaching_students').select('photo_path').eq('id', studentId).or(teacherFilter).neq('status', 'archived').maybeSingle();
  if (student.error || !student.data) return '담당 학생의 사진만 저장할 수 있습니다.';

  const storage = client.storage.from('student-photos');
  const nextPath = `${studentId}/${randomUUID()}.webp`;
  const uploaded = await storage.upload(nextPath, photo, { contentType: 'image/webp', cacheControl: '3600', upsert: false });
  if (uploaded.error) return '사진을 저장하지 못했습니다. 다시 시도해 주세요.';

  const updated = await client.from('coaching_students').update({ photo_path: nextPath }).eq('id', studentId).or(teacherFilter).neq('status', 'archived').select('id').maybeSingle();
  if (updated.error || !updated.data) {
    await storage.remove([nextPath]);
    return '담당 학생 정보를 다시 확인해 주세요.';
  }
  const oldPath = student.data.photo_path as string | null;
  if (oldPath?.startsWith(`${studentId}/`)) await storage.remove([oldPath]);
  revalidatePath('/trainer');
  revalidatePath('/admin/coaching');
  return '학생 사진을 저장했습니다.';
}
