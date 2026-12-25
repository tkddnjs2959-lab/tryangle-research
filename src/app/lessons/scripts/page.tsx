import Link from 'next/link';
import { redirect } from 'next/navigation';
import ActionForm from '@/app/learning/ActionForm';
import { learningIdentity } from '@/lib/learning';
import { dayLabel, fitLabels } from '@/lib/lesson-format';
import { loadScripts, type Script } from '@/lib/lesson-log';
import { readAll } from '@/lib/read-all';
import { db } from '@/lib/supabase';
import styles from '../../admin/admin.module.css';
import LessonShell from '../LessonShell';
import { saveScript } from '../actions';
import lessons from '../lessons.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '대본 보관함 · JAUT 매체연기', robots: { index: false, follow: false } };

type Use = { session_id: string; script_id: string; script_fit: string | null; student_id: string; coaching_students: { name: string } | null; lesson_sessions: { lesson_date: string } | null };

function ScriptForm({ script }: { script?: Script }) {
  return <ActionForm action={saveScript} resetOnSuccess={!script} className={lessons.form}>
    {script && <input type="hidden" name="id" value={script.id} />}
    <div className={lessons.pair}>
      <label>제목 (필수)<input name="title" maxLength={120} required defaultValue={script?.title} placeholder="예) 면접 전날 통화 장면" /></label>
      <label>출처<input name="source" maxLength={200} defaultValue={script?.source} placeholder="예) 창작, 드라마 이름" /></label>
      <label>분위기<input name="mood" maxLength={100} defaultValue={script?.mood} placeholder="예) 일상, 갈등" /></label>
      <label>어울리는 학생<input name="fits" maxLength={300} defaultValue={script?.fits} placeholder="예) 차분한 20대, 초급" /></label>
      <label>파일 주소<input name="link" type="url" maxLength={500} defaultValue={script?.link} placeholder="구글 드라이브 등의 https:// 주소" /></label>
    </div>
    <label>메모<textarea name="memo" rows={3} maxLength={4000} defaultValue={script?.memo} /></label>
    {script && <label className={lessons.check}><input type="checkbox" name="archived" defaultChecked={script.archived} />더 쓰지 않는 대본 (고르는 목록에서 숨김)</label>}
    <button className={lessons.save}>{script ? '대본 수정' : '대본 추가'}</button>
  </ActionForm>;
}

export default async function ScriptsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await learningIdentity();
  if (!me) redirect('/admin/login');
  const query = String((await searchParams).q ?? '').trim().slice(0, 80);
  const [scripts, uses] = await Promise.all([
    loadScripts(),
    readAll<Use>(async (from, to) => {
      const page = await db().from('lesson_logs').select('session_id,script_id,script_fit,student_id,coaching_students(name),lesson_sessions(lesson_date)').not('script_id', 'is', null).order('session_id').range(from, to);
      return { data: page.data as unknown as Use[] | null, error: page.error };
    }),
  ]);
  if (uses.error) throw new Error('대본 사용 기록을 불러오지 못했습니다.');
  const found = scripts.filter(script => [script.title, script.source, script.mood, script.fits, script.memo].some(text => text.toLowerCase().includes(query.toLowerCase())))
    .sort((a, b) => Number(a.archived) - Number(b.archived) || a.title.localeCompare(b.title, 'ko'));
  return <LessonShell admin={me.admin} title="대본 보관함" active="scripts">
    <details className={`${styles.block} ${styles.entryPanel}`}><summary>새 대본 추가</summary><ScriptForm /></details>
    <section className={styles.block}>
      <h2 className={styles.blockTitle}>대본 {found.length}개</h2>
      <form className={styles.toolbar}><label>검색<input className={styles.input} name="q" defaultValue={query} placeholder="제목, 분위기, 어울리는 학생" /></label><button className={styles.btn}>찾기</button>{query && <Link className={styles.searchClear} href="/lessons/scripts">검색 지우기</Link>}</form>
      {!found.length && <p className={styles.empty}>{scripts.length ? '찾는 대본이 없습니다.' : '아직 대본이 없습니다. 수업 일지에서 새 대본 제목을 적어도 여기에 쌓입니다.'}</p>}
      <ul className={lessons.list}>{found.map(script => {
        const history = uses.data.filter(use => use.script_id === script.id).sort((a, b) => (b.lesson_sessions?.lesson_date ?? '').localeCompare(a.lesson_sessions?.lesson_date ?? ''));
        const good = history.filter(use => use.script_fit === 'good').length;
        return <li key={script.id} className={lessons.item}>
          <div className={lessons.line}><h3>{script.title}</h3>{script.archived && <span className={lessons.badge}>안 씀</span>}<span className={lessons.badge}>사용 {history.length}회</span>{good > 0 && <span className={`${lessons.badge} ${lessons.good}`}>잘 맞음 {good}회</span>}{script.link && <a className={styles.miniBtn} href={script.link} target="_blank" rel="noreferrer">대본 열기</a>}</div>
          <dl className={lessons.facts}>
            {script.mood && <div><dt>분위기</dt><dd>{script.mood}</dd></div>}
            {script.fits && <div><dt>어울리는 학생</dt><dd>{script.fits}</dd></div>}
            {script.source && <div><dt>출처</dt><dd>{script.source}</dd></div>}
            {script.memo && <div><dt>메모</dt><dd>{script.memo}</dd></div>}
          </dl>
          {me.admin && history.length > 0 && <details><summary>쓴 학생 보기</summary><ul className={lessons.logs}>{history.map(use => <li key={use.session_id}><Link href={`/lessons/students/${use.student_id}`}>{use.coaching_students?.name ?? '학생'}</Link> · {use.lesson_sessions ? dayLabel(use.lesson_sessions.lesson_date) : ''}{use.script_fit && ` · ${fitLabels[use.script_fit]}`}</li>)}</ul></details>}
          <details><summary>수정</summary><ScriptForm script={script} /></details>
        </li>;
      })}</ul>
    </section>
  </LessonShell>;
}
