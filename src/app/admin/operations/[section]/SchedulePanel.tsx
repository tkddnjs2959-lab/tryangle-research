'use client';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { readableError, unwrap } from '@/lib/action-result';
import { saveAttendance } from '@/app/learning/actions';
import { moveSession, removeSession, saveSession } from './actions';
import { addMinutes, plans, requiredTeacher, shortDay, statusLabels, teachers, type Lesson, type Session, type Student } from './schedule-view';
import board from './schedule.module.css';

export type Notify = (ok: boolean, text: string) => void;
const marks = ['present', 'absent', 'closure'];

function Attendance({ lesson, students, attendance, today, onNotify }: { lesson: Lesson; students: Map<string, Student>; attendance: Record<string, string>; today: string; onNotify: Notify }) {
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const router = useRouter();
  const future = lesson.date > today;
  // 지난 수업은 출석을 미리 골라 두고, 결석한 학생만 바꾸게 한다.
  const markOf = (item: Session) => chosen[item.id] ?? attendance[item.id] ?? (future ? '' : 'present');
  const changed = lesson.items.filter(item => markOf(item) && (markOf(item) !== attendance[item.id] || reasons[item.id]?.trim()));
  const save = () => start(async () => {
    const saved: string[] = [];
    try {
      for (const item of changed) {
        const form = new FormData();
        form.set('sessionId', item.id); form.set('status', markOf(item)); form.set('reason', reasons[item.id]?.trim() ?? '');
        unwrap(await saveAttendance(form));
        saved.push(students.get(item.student_id)?.name ?? '학생');
      }
      setChosen({}); setReasons({});
      onNotify(true, '출결을 저장했습니다.');
    } catch (cause) {
      onNotify(false, (saved.length ? `${saved.join(', ')}은 저장했습니다. ` : '') + readableError(cause));
    }
    router.refresh();
  });
  return <section>
    <h4>출결</h4>
    {lesson.items.map((item, index) => {
      const mark = markOf(item), recorded = attendance[item.id];
      return <div key={item.id} className={board.mark}>
        <div><b>{lesson.names[index]}</b><span role="group" aria-label={`${lesson.names[index]} 출결`}>
          {(recorded && !marks.includes(recorded) ? [recorded, ...marks] : marks).map(value => <button key={value} type="button" data-mark={value} aria-pressed={mark === value} disabled={pending || (future && value !== 'closure')} onClick={() => setChosen(previous => ({ ...previous, [item.id]: value }))}>{statusLabels[value] ?? value}</button>)}
        </span></div>
        {(mark === 'absent' || mark === 'closure') && <input aria-label={`${lesson.names[index]} ${statusLabels[mark]} 사유`} maxLength={500} value={reasons[item.id] ?? ''} onChange={event => setReasons(previous => ({ ...previous, [item.id]: event.target.value }))} placeholder={recorded === mark ? '사유를 바꿀 때만 입력' : mark === 'closure' ? '휴강 사유 (필수)' : '결석 사유 (선택)'}/>}
        {mark === 'absent' && recorded !== 'absent' && !lesson.pair && <small>1:1 결석은 1회 차감됩니다.</small>}
      </div>;
    })}
    <button type="button" className={board.primary} disabled={pending || !changed.length} onClick={save}>{pending ? '저장 중…' : changed.length ? '출결 저장' : future ? '수업 전입니다' : '저장된 출결입니다'}</button>
  </section>;
}

export function LessonPanel({ lesson, students, attendance, today, locked, weekCount, onMove, onAssign, onClose, onNotify }: {
  lesson: Lesson; students: Map<string, Student>; attendance: Record<string, string>; today: string; locked: boolean;
  weekCount: (studentId: string) => number; onMove: (ids: string[]) => void; onAssign: () => void; onClose: () => void; onNotify: Notify;
}) {
  const [who, setWho] = useState('');
  const [pending, start] = useTransition();
  const router = useRouter();
  const targets = lesson.items.filter(item => !who || item.id === who);
  const names = targets.map(item => students.get(item.student_id)?.name ?? '학생').join(', ');
  const run = (work: () => Promise<string>, close = false) => start(async () => {
    try { onNotify(true, await work()); if (close) onClose(); } catch (cause) { onNotify(false, readableError(cause)); }
    router.refresh();
  });
  const changeTeacher = (teacher: string) => run(async () => {
    for (const item of targets) {
      const form = new FormData();
      form.set('id', item.id); form.set('date', item.lesson_date); form.set('start', lesson.start); form.set('end', lesson.end); form.set('teacher', teacher);
      const result = await moveSession(form);
      if (!result.ok) throw new Error(result.message);
    }
    return '이번 수업의 선생님을 바꿨습니다.';
  });
  const cancel = () => {
    if (!window.confirm(`${names} 학생의 ${shortDay(lesson.date)} ${lesson.start} 수업을 취소할까요? 시간표에서 사라집니다.`)) return;
    run(async () => {
      for (const item of targets) { const form = new FormData(); form.set('id', item.id); unwrap(await removeSession(form)); }
      return '수업을 취소했습니다.';
    }, targets.length === lesson.items.length);
  };
  return <>
    <header><div><small>{shortDay(lesson.date)} {lesson.start}~{lesson.end}{locked ? ' · 마감' : ''}</small><h3>{lesson.names.join(' · ')}</h3>
      <span className={board.tag} data-teacher={teachers.indexOf(lesson.teacher)}>{lesson.teacher}</span><span className={board.tag}>{plans[lesson.plan ?? ''] ?? '상품 미정'}</span>{lesson.first && <span className={board.tag}>첫 수업</span>}</div>
      <button type="button" className={board.close} aria-label="닫기" onClick={onClose}>×</button></header>
    <Attendance key={lesson.items.map(item => item.id + (attendance[item.id] ?? '')).join()} lesson={lesson} students={students} attendance={attendance} today={today} onNotify={onNotify}/>
    <section><h4>수업 준비와 일지</h4><div className={board.actions}><Link href={`/lessons/${lesson.items[0].id}`}>지난 수업 보기·일지 쓰기</Link></div></section>
    <section>
      <h4>수업 바꾸기</h4>
      {locked ? <p>마감된 시간표라 바꿀 수 없습니다.</p> : <div className={board.actions}>
        {lesson.items.length > 1 && <label>대상<select value={who} onChange={event => setWho(event.target.value)}><option value="">두 학생 모두</option>{lesson.items.map((item, index) => <option key={item.id} value={item.id}>{lesson.names[index]}만</option>)}</select></label>}
        <button type="button" disabled={pending} onClick={() => onMove(targets.map(item => item.id))}>시간 옮기기</button>
        {!requiredTeacher(lesson.plan) && <label>이번 수업 선생님<select value={lesson.teacher} disabled={pending} onChange={event => changeTeacher(event.target.value)}>{teachers.map(name => <option key={name}>{name}</option>)}</select></label>}
        {lesson.vacancy && <button type="button" onClick={onAssign}>빈자리에 학생 넣기</button>}
        <button type="button" className={board.danger} disabled={pending} onClick={cancel}>이 수업 취소</button>
      </div>}
    </section>
    <section><h4>이번 주 배정</h4>{lesson.items.map((item, index) => <p key={item.id} className={board.fact}><b>{lesson.names[index]}</b><span>{weekCount(item.student_id)}타임</span></p>)}</section>
  </>;
}

export type Assign = { date: string; start: string; end: string; teacher: string | null; vacancy: boolean };

export function AssignPanel({ initial, students, weekCount, teacherFor, isLocked, onClose, onNotify }: {
  initial: Assign; students: Student[]; weekCount: (studentId: string, day: string) => number; teacherFor: (student: Student, day: string) => string;
  isLocked: (day: string) => boolean; onClose: () => void; onNotify: Notify;
}) {
  const [date, setDate] = useState(initial.date);
  const [from, setFrom] = useState(initial.start);
  const [to, setTo] = useState(initial.end);
  const [teacher, setTeacher] = useState(initial.teacher ?? teachers[0]);
  const [query, setQuery] = useState('');
  const [studentId, setStudentId] = useState('');
  const [pending, start] = useTransition();
  const router = useRouter();
  const student = students.find(item => item.id === studentId);
  const list = students.filter(item => item.name.includes(query.trim()) && (!initial.vacancy || item.lesson_plan?.startsWith('pair_')))
    .map(item => ({ item, count: weekCount(item.id, date) }))
    .sort((a, b) => Number(a.count > 0) - Number(b.count > 0) || a.item.name.localeCompare(b.item.name, 'ko'));
  const choose = (item: Student) => { setStudentId(item.id); if (!initial.vacancy) setTeacher(teacherFor(item, date)); };
  const save = () => start(async () => {
    const form = new FormData();
    form.set('studentId', studentId); form.set('date', date); form.set('start', from); form.set('end', to); form.set('teacher', teacher);
    try {
      const result = await saveSession(form);
      if (!result.ok) throw new Error(result.message);
      onNotify(true, `${student?.name} 학생을 ${shortDay(date)} ${from}에 배정했습니다.`);
      onClose();
    } catch (cause) { onNotify(false, readableError(cause)); }
    router.refresh();
  });
  return <>
    <header><div><small>{initial.vacancy ? '2:1 빈자리' : '한 번 배정'}</small><h3>{shortDay(date)} {from}</h3></div><button type="button" className={board.close} aria-label="닫기" onClick={onClose}>×</button></header>
    {!initial.vacancy && <div className={board.when}>
      <label>날짜<input type="date" value={date} required onChange={event => { if (event.target.value) setDate(event.target.value); }}/></label>
      <label>시작<input type="time" value={from} required onChange={event => { setFrom(event.target.value); if (event.target.value) setTo(addMinutes(event.target.value, 60) || '23:59'); }}/></label>
      <label>종료<input type="time" value={to} required onChange={event => setTo(event.target.value)}/></label>
      <label>선생님<select value={teacher} onChange={event => setTeacher(event.target.value)}>{teachers.map(name => <option key={name}>{name}</option>)}</select></label>
    </div>}
    <input className={board.search} aria-label="학생 이름 검색" placeholder="학생 이름 검색" value={query} onChange={event => setQuery(event.target.value)}/>
    <div className={board.students} role="group" aria-label="배정할 학생">{list.map(({ item, count }) => <button key={item.id} type="button" aria-pressed={item.id === studentId} onClick={() => choose(item)}><b>{item.name}</b><span>{plans[item.lesson_plan ?? ''] ?? '상품 미정'} · {count ? `이번 주 ${count}타임` : '이번 주 미배정'}</span></button>)}{!list.length && <p>찾는 학생이 없습니다.</p>}</div>
    <button type="button" className={board.primary} disabled={pending || !student || !from || !to || isLocked(date)} onClick={save}>{pending ? '저장 중…' : isLocked(date) ? '마감된 날짜입니다' : student ? `${student.name} 배정하기` : '학생을 골라 주세요'}</button>
    <p className={board.hint}>이 날짜에만 배정됩니다. 매주 같은 시간이면 학생 화면의 ‘매주 고정 수업’에 넣어 주세요.</p>
  </>;
}
