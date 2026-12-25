import Link from 'next/link';
import type { LessonSummary, loadLessonSummary } from '@/lib/lesson-log';
import { dayLabel } from '@/lib/lesson-format';
import lessons from './lessons.module.css';

const people = (lesson: LessonSummary) => lesson.names.join(', ');

/** 오늘 가르칠 수업과 아직 일지를 쓰지 않은 지난 수업. */
export default function TodayLessons({ data, showTeacher }: { data: Awaited<ReturnType<typeof loadLessonSummary>>; showTeacher: boolean }) {
  if (!data) return <p role="alert" className={lessons.bad}>오늘 수업을 불러오지 못했습니다. 새로고침해 주세요.</p>;
  if (!data.today.length && !data.missing.length) return null;
  return <section className={lessons.board} aria-labelledby="today-lessons">
    <h3 id="today-lessons">오늘 수업 준비와 일지</h3>
    {data.today.length > 0 ? <div className={lessons.rows}>{data.today.map(lesson => <Link key={lesson.id} href={`/lessons/${lesson.id}`} className={lessons.row}>
      <span>{lesson.time} · <b>{people(lesson)}</b>{showTeacher && ` · ${lesson.teacher}`}</span>
      {lesson.next.length ? lesson.next.map(item => <small key={item.name}>{lesson.names.length > 1 && `${item.name}: `}{item.text}</small>) : <small>지난번에 적은 다음 계획이 없습니다.</small>}
    </Link>)}</div> : <p className={lessons.hint}>오늘은 수업이 없습니다.</p>}
    {data.missing.length > 0 && <details className={lessons.missing}><summary>최근 7일 중 일지를 안 쓴 수업 {data.missing.length}개</summary>
      <div className={lessons.rows}>{data.missing.map(lesson => <Link key={lesson.id} href={`/lessons/${lesson.id}`} className={lessons.row}><span>{dayLabel(lesson.date)} {lesson.time} · <b>{people(lesson)}</b>{showTeacher && ` · ${lesson.teacher}`}</span></Link>)}</div>
    </details>}
  </section>;
}
