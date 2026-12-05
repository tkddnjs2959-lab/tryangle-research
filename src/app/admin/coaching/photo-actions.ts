'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';

const BUCKET = 'student-photos';
const MAX_PHOTO_BYTES = 300_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function authorized(): Promise<boolean> {
  const identity = await currentAdminIdentity();
  if (!identity) redirect('/admin/login');
  return identity.role === 'owner' || identity.role === 'admin';
}

async function readOptimizedPhoto(form: FormData): Promise<File | null> {
  const entry = form.get('photo');
  if (!(entry instanceof File) || entry.size === 0) return null;
  if (entry.size > MAX_PHOTO_BYTES || entry.type !== 'image/webp') return null;
  const bytes = new Uint8Array(await entry.arrayBuffer());
  const signature = String.fromCharCode(...bytes.slice(0, 4)) + String.fromCharCode(...bytes.slice(8, 12));
  return signature === 'RIFFWEBP' ? entry : null;
}

export async function saveStudentPhoto(_previous: string | null, form: FormData): Promise<string | null> {
  if (!(await authorized())) return '사진을 수정할 권한이 없습니다.';
  const studentId = String(form.get('studentId') ?? '');
  if (!UUID.test(studentId)) return '학생 정보를 확인할 수 없습니다.';
  const photo = await readOptimizedPhoto(form);
  if (!photo) return '사진을 선택해주세요. WebP 형식으로 300KB 이하만 저장할 수 있습니다.';

  const { data: student, error: readError } = await db()
    .from('coaching_students')
    .select('photo_path')
    .eq('id', studentId)
    .maybeSingle();
  if (readError || !student) return '학생 정보를 찾지 못했습니다.';

  const storage = db().storage.from(BUCKET);
  const nextPath = `${studentId}/${randomUUID()}.webp`;
  const upload = await storage.upload(nextPath, photo, { contentType: 'image/webp', cacheControl: '3600', upsert: false });
  if (upload.error) return '학생 사진을 저장하지 못했습니다. 다시 시도해주세요.';

  const update = await db()
    .from('coaching_students')
    .update({ photo_path: nextPath })
    .eq('id', studentId)
    .select('id')
    .maybeSingle();
  if (update.error || !update.data) {
    await storage.remove([nextPath]);
    return '학생 사진 정보를 갱신하지 못했습니다.';
  }

  let cleanupWarning = false;
  const oldPath = student.photo_path as string | null;
  if (oldPath && oldPath.startsWith(`${studentId}/`)) {
    const removed = await storage.remove([oldPath]);
    cleanupWarning = Boolean(removed.error);
  }
  revalidatePath('/admin/coaching');
  return cleanupWarning ? '사진은 변경했지만 이전 파일 정리에 실패했습니다. 관리자에게 알려주세요.' : null;
}

export async function removeStudentPhoto(_previous: string | null, form: FormData): Promise<string | null> {
  if (!(await authorized())) return '사진을 삭제할 권한이 없습니다.';
  const studentId = String(form.get('studentId') ?? '');
  if (!UUID.test(studentId)) return '학생 정보를 확인할 수 없습니다.';

  const { data: student, error: readError } = await db()
    .from('coaching_students')
    .select('photo_path')
    .eq('id', studentId)
    .maybeSingle();
  if (readError || !student) return '학생 정보를 찾지 못했습니다.';
  if (!student.photo_path) return null;

  const { error } = await db()
    .from('coaching_students')
    .update({ photo_path: null })
    .eq('id', studentId);
  if (error) return '사진 정보를 삭제하지 못했습니다.';

  const path = student.photo_path as string;
  const removed = path.startsWith(`${studentId}/`) ? await db().storage.from(BUCKET).remove([path]) : { error: null };
  revalidatePath('/admin/coaching');
  return removed.error ? '사진 정보는 삭제했지만 저장 파일 정리에 실패했습니다. 관리자에게 알려주세요.' : null;
}
