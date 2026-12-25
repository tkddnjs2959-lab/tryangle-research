'use server';
import { revalidatePath } from 'next/cache';
import { recordAttendance } from '@/lib/attendance-batch';
import { friendly } from '@/lib/friendly-action';
import { fitLabels } from '@/lib/lesson-format';
import { requireLearning, uuid } from '@/lib/learning';
import { cardFields, lessonGroup, requireStudent } from '@/lib/lesson-log';
import { db } from '@/lib/supabase';

const read = (form: FormData, key: string, label: string, max: number) => {
  const text = String(form.get(key) ?? '').trim();
  if (text.length > max) throw new Error(`${label}은(는) ${max}자까지 적을 수 있습니다.`);
  return text;
};
const writer = (me: { admin: boolean; id: string }) => `${me.admin ? 'admin' : 'trainer'}:${me.id}`;

/** 같은 제목의 대본이 있으면 그것을 쓰고, 없으면 제목만으로 새로 만든다. */
async function scriptByTitle(title: string) {
  const all = await db().from('scripts').select('id,title').limit(1000);
  if (all.error) throw new Error('대본을 확인하지 못했습니다.');
  const same = all.data.find(script => script.title.trim().toLowerCase() === title.toLowerCase());
  if (same) return same.id as string;
  const created = await db().from('scripts').insert({ title }).select('id').single();
  if (created.error) throw new Error('새 대본을 저장하지 못했습니다.');
  return created.data.id as string;
}

/** 출결이 비어 있으면 함께 저장하고, 출석한 학생의 일지를 저장한다. */
export const saveLessonLog = friendly(async (form: FormData) => {
  const { me, students, started } = await lessonGroup(String(form.get('sessionId') ?? ''));
  if (!started) throw new Error('수업이 시작된 뒤에 적을 수 있습니다.');
  const did = read(form, 'did', '오늘 한 것', 1000);
  const entries = students.map(student => {
    const key = (name: string) => `${name}_${student.sessionId}`;
    const fit = String(form.get(key('fit')) ?? '');
    const script = String(form.get(key('script')) ?? '');
    const newScript = script === 'new' ? read(form, key('newScript'), '대본 제목', 120) : '';
    if (script === 'new' && !newScript) throw new Error('새 대본의 제목을 적어 주세요.');
    if (script && script !== 'new' && !uuid(script)) throw new Error('대본을 다시 선택해 주세요.');
    return { student, improve: read(form, key('improve'), '보완할 점', 1000), next: read(form, key('next'), '다음에 할 것', 1000), script, newScript, fit: Object.hasOwn(fitLabels, fit) ? fit : null, mark: String(form.get(key('attendance')) ?? '') };
  });

  const ids = students.map(student => student.sessionId);
  const statuses = async () => {
    const result = await db().from('lesson_attendance').select('session_id,status').in('session_id', ids);
    if (result.error) throw new Error('출결을 확인하지 못했습니다.');
    return new Map(result.data.map(row => [row.session_id, row.status]));
  };
  let attendance = await statuses();
  const marks = new Map(entries.filter(entry => !attendance.has(entry.student.sessionId)).map(entry => {
    if (entry.mark !== 'present' && entry.mark !== 'absent') throw new Error(`${entry.student.name} 학생의 출결을 선택해 주세요.`);
    return [entry.student.sessionId, entry.mark] as const;
  }));
  if (marks.size) {
    await recordAttendance(marks, writer(me));
    attendance = await statuses();
  }

  const attended = entries.filter(entry => ['present', 'late'].includes(attendance.get(entry.student.sessionId) ?? ''));
  const rows: { session_id: string; [column: string]: string | null }[] = [];
  for (const entry of attended) {
    const scriptId = entry.newScript ? await scriptByTitle(entry.newScript) : entry.script || null;
    if (!did && !entry.improve && !entry.next && !scriptId) continue;
    rows.push({ session_id: entry.student.sessionId, student_id: entry.student.id, did, improve: entry.improve, next_plan: entry.next, script_id: scriptId, script_fit: scriptId ? entry.fit : null, author_name: me.admin ? '대표' : me.teacher, updated_at: new Date().toISOString() });
  }
  if (rows.length) {
    const saved = await db().from('lesson_logs').upsert(rows, { onConflict: 'session_id' });
    if (saved.error) throw new Error('일지를 저장하지 못했습니다. 적은 내용은 화면에 남아 있으니 다시 눌러 주세요.');
  }
  const emptied = attended.map(entry => entry.student.sessionId).filter(id => !rows.some(row => row.session_id === id));
  if (emptied.length) {
    const removed = await db().from('lesson_logs').delete().in('session_id', emptied);
    if (removed.error) throw new Error('비운 일지를 지우지 못했습니다.');
  }
  for (const path of ['/admin/dashboard', '/learning', '/trainer', '/admin/operations/receipts', '/lessons']) revalidatePath(path, path === '/lessons' ? 'layout' : 'page');
});

export const saveStudentCard = friendly(async (form: FormData) => {
  const { me, student } = await requireStudent(String(form.get('studentId') ?? ''));
  const card = Object.fromEntries(cardFields.map(([key, label]) => [key, read(form, key, label, 500)]));
  const saved = await db().from('student_cards').upsert({ student_id: student.id, ...card, updated_by: writer(me), updated_at: new Date().toISOString() }, { onConflict: 'student_id' });
  if (saved.error) throw new Error('학생 카드를 저장하지 못했습니다.');
  revalidatePath('/lessons', 'layout');
});

export const saveScript = friendly(async (form: FormData) => {
  await requireLearning();
  const id = String(form.get('id') ?? '');
  if (id && !uuid(id)) throw new Error('대본을 확인해 주세요.');
  const values = { title: read(form, 'title', '제목', 120), source: read(form, 'source', '출처', 200), mood: read(form, 'mood', '분위기', 100), fits: read(form, 'fits', '어울리는 학생', 300), link: read(form, 'link', '파일 주소', 500), memo: read(form, 'memo', '메모', 4000), archived: form.get('archived') === 'on', updated_at: new Date().toISOString() };
  if (!values.title) throw new Error('대본 제목을 적어 주세요.');
  if (values.link && !/^https?:\/\/\S+$/.test(values.link)) throw new Error('파일 주소는 https:// 로 시작하는 주소를 붙여 넣어 주세요.');
  const result = id ? await db().from('scripts').update(values).eq('id', id).select('id').maybeSingle() : await db().from('scripts').insert(values).select('id').maybeSingle();
  if (result.error?.code === '23505') throw new Error('같은 제목의 대본이 이미 있습니다.');
  if (result.error || !result.data) throw new Error('대본을 저장하지 못했습니다.');
  revalidatePath('/lessons', 'layout');
});
