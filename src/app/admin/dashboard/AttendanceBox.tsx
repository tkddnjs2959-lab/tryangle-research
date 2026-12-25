'use client';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { readableError, unwrap } from '@/lib/action-result';
import type { AttendanceDay } from '@/lib/admin-tasks';
import { saveAttendanceBatch } from './actions';
import dashboard from './dashboard.module.css';

type Mark = 'present' | 'absent' | 'skip';
const marks: [Mark, string][] = [['present', '출석'], ['absent', '결석'], ['skip', '나중에']];

type Notice = { ok: boolean; text: string };

function Day({ day, label, canEdit, onNotice }: { day: AttendanceDay; label: string; canEdit: boolean; onNotice: (notice: Notice | null) => void }) {
  const [chosen, setChosen] = useState<Record<string, Mark>>({});
  const [pending, start] = useTransition();
  const router = useRouter();
  const ready = day.lessons.filter(lesson => lesson.started);
  const markOf = (id: string) => chosen[id] ?? 'present';
  const count = (mark: Mark) => ready.filter(lesson => markOf(lesson.id) === mark).length;
  const total = count('present') + count('absent');
  const save = () => {
    const form = new FormData();
    for (const lesson of ready) if (markOf(lesson.id) !== 'skip') form.append(markOf(lesson.id), lesson.id);
    onNotice(null);
    const summary = [count('present') && `출석 ${count('present')}명`, count('absent') && `결석 ${count('absent')}명`].filter(Boolean).join(' · ');
    start(async () => {
      try { unwrap(await saveAttendanceBatch(form)); onNotice({ ok: true, text: `${label} ${summary}을 저장했습니다.` }); } catch (cause) { onNotice({ ok: false, text: readableError(cause) }); }
      router.refresh();
    });
  };
  return <div className={dashboard.attendanceDay}>
    <h4>{label} <small>{ready.length ? `${ready.length}명 입력 전` : '수업 전'}</small></h4>
    <ul>{day.lessons.map(lesson => <li key={lesson.id}>
      <span><b>{canEdit ? <Link href={`/lessons/${lesson.id}`}>{lesson.name}</Link> : lesson.name}</b> <small>{lesson.time} · {lesson.teacher}{lesson.isPrivate && markOf(lesson.id) === 'absent' ? ' · 1회 차감' : ''}</small></span>
      {!lesson.started ? <small>수업 전</small> : canEdit && <span className={dashboard.marks} role="group" aria-label={`${lesson.name} 출결`}>{marks.map(([mark, text]) => <button key={mark} type="button" disabled={pending} data-mark={mark} aria-pressed={markOf(lesson.id) === mark} onClick={() => setChosen(previous => ({ ...previous, [lesson.id]: mark }))}>{text}</button>)}</span>}
    </li>)}</ul>
    {canEdit && ready.length > 0 && <button type="button" className={dashboard.saveAll} disabled={pending || !total} onClick={save}>{pending ? '저장 중…' : !total ? '저장할 출결이 없습니다' : count('absent') ? `출석 ${count('present')}명 · 결석 ${count('absent')}명 저장` : `${count('present')}명 모두 출석으로 저장`}</button>}
  </div>;
}

export default function AttendanceBox({ days, today, canEdit }: { days: AttendanceDay[]; today: string; canEdit: boolean }) {
  const label = (date: string) => `${date === today ? '오늘 ' : ''}${Number(date.slice(5, 7))}/${Number(date.slice(8))}(${'일월화수목금토'[new Date(`${date}T12:00:00Z`).getUTCDay()]})`;
  // 저장하면 그 날짜 칸이 사라지므로 안내는 여기서 보여 준다.
  const [notice, setNotice] = useState<Notice | null>(null);
  if (!days.length && !notice) return null;
  const past = days.filter(day => day.date !== today);
  const current = days.filter(day => day.date === today);
  return <section id="attendance" className={dashboard.attendance} aria-labelledby="attendance-title">
    <h3 id="attendance-title">출결 입력</h3>
    {notice && <p role={notice.ok ? 'status' : 'alert'} className={notice.ok ? dashboard.saved : dashboard.failed}>{notice.text}</p>}
    {days.length > 0 && <p>모두 출석으로 표시해 두었습니다. 결석한 학생만 바꾸고 저장하세요. 지각·취소·휴강은 ‘나중에’로 두고 <Link href="/learning?tab=attendance">출결 화면</Link>에서 입력합니다. 이름을 누르면 일지를 함께 적을 수 있습니다.</p>}
    <div className={dashboard.attendanceDays}>{[...current, ...past].map(day => <Day key={day.date} day={day} label={label(day.date)} canEdit={canEdit} onNotice={setNotice} />)}</div>
  </section>;
}
