'use client';
import { useEffect, useMemo, useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { readableError, unwrap } from '@/lib/action-result';
import { saveAttendanceBatch } from '../../dashboard/actions';
import { clearScheduleWeek, setScheduleClosure } from './actions';
import { moveLessons, undoMove, type MovedRow } from './move-actions';
import { downloadWeekImage } from './schedule-image';
import MoveDialog from './MoveDialog';
import { AssignPanel, LessonPanel, type Assign } from './SchedulePanel';
import { addMinutes, dayName, groupLessons, mondayOf, moveSpot, overlaps, plusDays, requiredTeacher, shortDay, teachers, weekday, type Lesson, type Move, type Session, type Spot, type Student } from './schedule-view';
import styles from '../../admin.module.css';
import board from './schedule.module.css';

type Panel = { kind: 'lesson'; ids: string[] } | { kind: 'assign'; assign: Assign } | null;
type Notice = { ok: boolean; text: string; undo?: MovedRow[] };
/** auto: 폰은 하루, PC는 한 주 */
type View = 'auto' | 'day' | 'week' | 'month';

const seoulNow = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' }).format(new Date());

export default function ScheduleBoard({ month, initialDate, initialNow, sessions, students, closures, clearedWeeks, firstLessonDates, attendanceStatuses }: { month: string; initialDate?: string; initialNow: string; sessions: Session[]; students: Student[]; closures: { period_type: string; period_key: string }[]; clearedWeeks: string[]; firstLessonDates: Record<string, string>; attendanceStatuses: Record<string, string> }) {
  const [now, setNow] = useState(initialNow);
  const today = now.slice(0, 10);
  const [date, setDate] = useState(initialDate?.startsWith(month) ? initialDate : today.startsWith(month) ? today : month + '-01');
  const [view, setView] = useState<View>('auto');
  const [teacher, setTeacher] = useState('');
  const [panel, setPanel] = useState<Panel>(null);
  const [move, setMove] = useState<Move | null>(null);
  const [target, setTarget] = useState<{ date: string; start: string; spot: Spot } | null>(null);
  const [showSeats, setShowSeats] = useState(false);
  const [openDays, setOpenDays] = useState<number[]>([]);
  const [dropCell, setDropCell] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  useEffect(() => { const timer = setInterval(() => setNow(seoulNow()), 30000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    if (!notice?.ok) return;
    const timer = setTimeout(() => setNotice(null), notice.undo ? 20000 : 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape' && !document.querySelector('dialog[open]')) { setPanel(null); setMove(null); } };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);

  const studentMap = useMemo(() => new Map(students.map(student => [student.id, student])), [students]);
  const lessons = useMemo(() => groupLessons(sessions, studentMap, attendanceStatuses, firstLessonDates, now), [sessions, studentMap, attendanceStatuses, firstLessonDates, now]);
  const monday = mondayOf(date);
  const week = Array.from({ length: 7 }, (_, index) => plusDays(monday, index));
  const inWeek = lessons.filter(lesson => lesson.date >= monday && lesson.date <= week[6]);
  const thursday = week[3];
  const weekNumber = Math.floor((Date.parse(monday) - Date.parse(mondayOf(thursday.slice(0, 7) + '-01'))) / (7 * 86400000)) + 1;
  const weekTitle = `${Number(thursday.slice(5, 7))}월 ${weekNumber}주차`;
  // 이 기간에 수업이 한 번도 없던 요일은 좁게 접는다.
  const workDays = new Set(lessons.map(lesson => weekday(lesson.date)));
  const wide = (day: string) => !workDays.size || workDays.has(weekday(day)) || openDays.includes(weekday(day));
  const lastHour = Math.max(20, ...inWeek.map(lesson => Number(lesson.start.slice(0, 2))));
  const hours = [...new Set([...Array.from({ length: lastHour - 9 }, (_, index) => String(index + 10).padStart(2, '0') + ':00'), ...inWeek.map(lesson => lesson.start)])].sort();
  const shown = (lesson: Lesson) => !teacher || lesson.teacher === teacher;
  const isLocked = (day: string) => closures.some(item => item.period_key === (item.period_type === 'month' ? day.slice(0, 7) : mondayOf(day)));
  const clashes = useMemo(() => new Set(lessons.filter(lesson => !lesson.closed && lessons.some(other => !other.closed && other.key !== lesson.key && other.date === lesson.date && overlaps(other, lesson))).map(lesson => lesson.key)), [lessons]);

  const unmarked = lessons.filter(lesson => lesson.missing.length);
  const seats = inWeek.filter(lesson => lesson.vacancy && !lesson.closed);
  const clashTimes = [...new Set(lessons.filter(lesson => clashes.has(lesson.key) && lesson.date >= today).map(lesson => `${lesson.date} ${lesson.start}`))];
  const selected = panel?.kind === 'lesson' ? lessons.find(lesson => lesson.items.some(item => panel.ids.includes(item.id))) : undefined;

  const weekCount = (studentId: string, day = date) => { const from = mondayOf(day), to = plusDays(from, 7); return sessions.filter(item => item.student_id === studentId && item.lesson_date >= from && item.lesson_date < to).length; };
  const teacherFor = (student: Student, day: string) => requiredTeacher(student.lesson_plan)
    ?? (student.lesson_plan === 'pair_twice' && weekCount(student.id, day) ? student.assistant_teacher : null) ?? student.homeroom_teacher ?? teachers[0];
  const notify = (ok: boolean, text: string) => setNotice({ ok, text });
  const openLesson = (lesson: Lesson) => { setMove(null); setPanel({ kind: 'lesson', ids: lesson.items.map(item => item.id) }); };
  const openAssign = (day: string, start: string, lesson?: Lesson) => { setMove(null); setPanel({ kind: 'assign', assign: { date: day, start, end: lesson?.end ?? (addMinutes(start, 60) || '23:59'), teacher: lesson?.teacher ?? null, vacancy: Boolean(lesson) } }); };
  const goTo = (day: string) => {
    setMove(null);
    const from = plusDays(month + '-01', -7), to = plusDays(monthAfter(1) + '-01', 7);
    const first = mondayOf(day);
    if (first < from || first >= to) router.push(`/admin/operations/schedule?month=${plusDays(first, 3).slice(0, 7)}&focus=${plusDays(first, 3)}`);
    else setDate(day);
  };
  function monthAfter(offset: number) { return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + offset, 1)).toISOString().slice(0, 7); }
  const step = (offset: number) => { setPanel(null); if (view === 'month') router.push('/admin/operations/schedule?month=' + monthAfter(offset)); else goTo(plusDays(date, offset * 7)); };

  const beginMove = (lesson: Lesson, ids: string[]) => { setPanel(null); setNotice(null); setMove({ lesson, ids }); setDate(lesson.date); if (view !== 'auto') setView('week'); else if (window.matchMedia('(max-width:700px)').matches) setView('week'); };
  const spotAt = (current: Move, day: string, hour: string): Spot => isLocked(day) || isLocked(current.lesson.date) ? null : moveSpot(current, day, hour, lessons, studentMap, today);
  const drop = (day: string, hour: string) => {
    setDropCell('');
    if (!move) return;
    const spot = spotAt(move, day, hour);
    if (spot) setTarget({ date: day, start: hour, spot });
    else { setMove(null); notify(false, '그 시간으로는 옮길 수 없습니다. 마감·지난 날짜이거나 같은 선생님 수업이 있습니다.'); }
  };
  const confirmMove = (weekly: boolean) => startTransition(async () => {
    if (!move || !target) return;
    try {
      const result = await moveLessons({ ids: move.ids, date: target.date, start: target.start, weekly });
      setNotice({ ok: result.ok, text: result.message, undo: result.undo });
      if (result.ok) setDate(target.date);
    } catch (cause) { notify(false, readableError(cause)); }
    setTarget(null); setMove(null);
    router.refresh();
  });
  const undo = (rows: MovedRow[]) => startTransition(async () => {
    try { const result = await undoMove(rows); notify(result.ok, result.message); } catch (cause) { notify(false, readableError(cause)); }
    router.refresh();
  });
  const markAll = (lesson: Lesson) => startTransition(async () => {
    const form = new FormData();
    for (const id of lesson.missing) form.append('present', id);
    try { unwrap(await saveAttendanceBatch(form)); notify(true, `${lesson.names.join(', ')} 출석을 저장했습니다.`); } catch (cause) { notify(false, readableError(cause)); }
    router.refresh();
  });

  const period = view === 'month' ? 'month' : 'week';
  const periodKey = period === 'month' ? month : monday;
  const closed = closures.some(item => item.period_type === period && item.period_key === periodKey);
  const periodPast = period === 'month' ? month < today.slice(0, 7) : plusDays(monday, 7) <= today;
  const cleared = clearedWeeks.includes(monday);
  const submit = (action: (form: FormData) => Promise<{ ok: boolean; message: string }>, values: Record<string, string>) => startTransition(async () => {
    const form = new FormData();
    for (const [key, value] of Object.entries(values)) form.set(key, value);
    try { const result = await action(form); notify(result.ok, result.message); } catch (cause) { notify(false, readableError(cause)); }
    router.refresh();
  });
  const clearWeek = () => {
    const count = sessions.filter(item => item.lesson_date >= monday && item.lesson_date <= week[6]).length;
    if (!cleared && !window.confirm(`${weekTitle} 수업 ${count}건을 삭제할까요? 출결·피드백이 기록된 주차는 삭제할 수 없습니다.`)) return;
    submit(clearScheduleWeek, { week: monday, restore: String(cleared) });
  };

  const state = (lesson: Lesson) => {
    if (lesson.missing.length) return <i data-state="missing">출결 미입력</i>;
    const statuses = lesson.items.map(item => attendanceStatuses[item.id]).filter(Boolean);
    if (!statuses.length) return null;
    if (lesson.closed) return <i>휴강</i>;
    const absent = statuses.filter(status => status === 'absent').length;
    if (absent) return <i data-state="absent">{lesson.items.length > 1 ? `결석 ${absent}명` : '결석'}</i>;
    if (statuses.includes('canceled')) return <i data-state="absent">취소</i>;
    return <i data-state="done" aria-label="출결 입력됨">✓</i>;
  };
  const card = (lesson: Lesson, extra?: ReactNode) => {
    const moving = move?.lesson.key === lesson.key;
    return <div key={lesson.key} className={board.card} data-teacher={teachers.indexOf(lesson.teacher)} data-closed={lesson.closed || undefined}
      data-done={(lesson.items.every(item => attendanceStatuses[item.id]) && !lesson.closed) || undefined} data-selected={selected?.key === lesson.key || undefined}
      data-moving={moving || undefined} data-dim={(move && !moving) || (showSeats && !lesson.vacancy) || undefined} data-clash={clashes.has(lesson.key) || undefined}
      draggable={!isLocked(lesson.date)} onDragStart={event => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', lesson.key); setTimeout(() => { setPanel(null); setMove({ lesson, ids: lesson.items.map(item => item.id) }); }); }} onDragEnd={event => { setDropCell(''); if (event.dataTransfer.dropEffect === 'none') setMove(null); }}>
      <button type="button" className={board.cardMain} onClick={() => openLesson(lesson)}>
        <strong>{lesson.names.join(' · ')}{lesson.vacancy && <em>빈자리 1</em>}{lesson.first && <em>첫 수업</em>}</strong>
        <small><span>{lesson.start.endsWith(':00') && lesson.end === addMinutes(lesson.start, 60) ? '' : `${lesson.start}~${lesson.end} · `}{lesson.pair ? '2:1' : '1:1'} · {lesson.teacher}</span>{state(lesson)}</small>
        {clashes.has(lesson.key) && <small className={board.clash}>시간 겹침</small>}
      </button>{extra}
    </div>;
  };
  const spotLabel = { open: '가능', join: '빈자리에 합치기', overlap: '다른 수업과 겹침' };
  const cell = (day: string, hour: string, compact = false) => {
    const items = inWeek.filter(lesson => lesson.date === day && lesson.start === hour && shown(lesson));
    const spot = move ? spotAt(move, day, hour) : null;
    return <>
      {items.map(lesson => compact ? <button key={lesson.key} type="button" className={board.mini} data-teacher={teachers.indexOf(lesson.teacher)} data-closed={lesson.closed || undefined} data-missing={lesson.missing.length > 0 || undefined} data-clash={clashes.has(lesson.key) || undefined} data-moving={move?.lesson.key === lesson.key || undefined} data-dim={(move && move.lesson.key !== lesson.key) || (showSeats && !lesson.vacancy) || undefined} onClick={() => openLesson(lesson)}>
        {hour !== lesson.start.slice(0, 2) + ':00' && <small>{lesson.start}</small>}{lesson.names.map((name, index) => <span key={index}>{name}</span>)}{lesson.vacancy && <em>빈자리</em>}
      </button> : card(lesson))}
      {spot ? <button type="button" className={board.spot} data-spot={spot} onClick={() => setTarget({ date: day, start: hour, spot })} aria-label={`${shortDay(day)} ${hour}으로 옮기기, ${spotLabel[spot]}`}>{spot === 'open' ? '가능' : spot === 'join' ? '합치기' : '겹침'}</button>
        : !move && !items.length && !isLocked(day) && <button type="button" className={board.add} aria-label={`${shortDay(day)} ${hour}에 수업 배정`} onClick={() => openAssign(day, hour)}>+</button>}
    </>;
  };
  // 시간대마다 배경색을 달리한다. 이름은 그 시간대의 첫 줄에만 적는다.
  const partName = { morning: '오전', afternoon: '오후', evening: '저녁' };
  const partOf = (hour: string) => hour < '12:00' ? 'morning' : hour < '18:00' ? 'afternoon' : 'evening';
  const partLabel = (hour: string) => { const before = hours[hours.indexOf(hour) - 1]; return !before || partOf(before) !== partOf(hour) ? partName[partOf(hour)] : ''; };
  const nowTime = now.slice(11, 16);
  const nowRow = hours.filter(hour => hour <= nowTime).at(-1);

  const weekGrid = <div className={board.scroll}><div className={board.grid} style={{ gridTemplateColumns: `54px ${week.map(day => wide(day) ? 'minmax(118px,1fr)' : '34px').join(' ')}` }}>
    <div className={board.head}/>
    {week.map(day => wide(day)
      ? <div key={day} className={board.head} data-today={day === today || undefined}>{dayName(day)} <b>{Number(day.slice(5, 7))}/{Number(day.slice(8))}</b>{day === today && <span>오늘</span>}<small>{isLocked(day) ? '마감' : `${inWeek.filter(lesson => lesson.date === day).length}타임`}</small></div>
      : <button key={day} type="button" className={board.head} data-off data-today={day === today || undefined} title="눌러서 펼치기" aria-label={`${shortDay(day)} 수업 없는 날, 펼치기`} onClick={() => setOpenDays(previous => [...previous, weekday(day)])}>{dayName(day)}</button>)}
    {hours.map(hour => <div key={hour} className={board.row} data-part={partOf(hour)}>
      <div className={board.hour}>{hour}{partLabel(hour) && <small>{partLabel(hour)}</small>}</div>
      {week.map(day => wide(day) ? <div key={day} className={board.cell} data-today={day === today || undefined} data-locked={isLocked(day) || undefined} data-over={dropCell === day + hour || undefined}
        onDragOver={event => { if (!move) return; event.preventDefault(); event.dataTransfer.dropEffect = 'move'; if (dropCell !== day + hour) setDropCell(day + hour); }} onDrop={event => { event.preventDefault(); drop(day, hour); }}>
        {cell(day, hour)}
        {day === today && hour === nowRow && !move && <i className={board.now} style={{ top: `${Math.min(100, (Number(nowTime.slice(0, 2)) * 60 + Number(nowTime.slice(3)) - Number(hour.slice(0, 2)) * 60 - Number(hour.slice(3))) / 0.6)}%` }}><span>지금 {nowTime}</span></i>}
      </div> : <div key={day} className={board.cell} data-off/>)}
    </div>)}
  </div></div>;

  const miniDays = week.filter(wide);
  const miniWeek = <div className={board.miniGrid} style={{ gridTemplateColumns: `24px repeat(${miniDays.length},minmax(0,1fr))` }}>
    <span/>{miniDays.map(day => <button key={day} type="button" className={board.miniHead} data-today={day === today || undefined} onClick={() => { setDate(day); setMove(null); setView('day'); }}>{dayName(day)} {Number(day.slice(8))}</button>)}
    {hours.map(hour => <div key={hour} className={board.row} data-part={partOf(hour)}><time>{hour.endsWith(':00') ? Number(hour.slice(0, 2)) : hour}</time>{miniDays.map(day => <div key={day} className={board.miniCell}>{cell(day, hour, true)}</div>)}</div>)}
  </div>;

  const dayLessons = inWeek.filter(lesson => lesson.date === date && shown(lesson));
  const nextLesson = date === today ? dayLessons.find(lesson => lesson.start > nowTime) : undefined;
  const nowMark = <p className={board.nowMark}><b>지금 {nowTime}</b><span>{nextLesson ? `다음 수업 ${nextLesson.start}` : '남은 수업이 없습니다'}</span></p>;
  const dayView = <div>
    <div className={board.chips} role="group" aria-label="요일 선택">{week.map(day => { const items = inWeek.filter(lesson => lesson.date === day); return <button type="button" key={day} aria-pressed={day === date} data-today={day === today || undefined} data-off={!items.length || undefined} onClick={() => { setDate(day); setPanel(null); }}><small>{dayName(day)}</small><b>{Number(day.slice(8))}</b><small>{items.length || '·'}</small>{items.some(lesson => lesson.missing.length) && <i aria-label="출결 미입력 있음"/>}</button>; })}</div>
    <h2>{Number(date.slice(5, 7))}월 {Number(date.slice(8))}일 ({dayName(date)}) <small>{isLocked(date) ? '마감' : `${dayLessons.length}타임`}</small></h2>
    {dayLessons.map(lesson => <div key={lesson.key}>
      {lesson === nextLesson && nowMark}
      <div className={board.item} data-part={partOf(lesson.start)}><time>{lesson.start}</time>{card(lesson, lesson.missing.length ? <div className={board.quick}><button type="button" data-primary disabled={pending} onClick={() => markAll(lesson)}>{lesson.items.length > 1 ? '모두 출석' : '출석'}</button><button type="button" onClick={() => openLesson(lesson)}>따로 입력</button></div>
        : lesson.vacancy && lesson.date >= today && !isLocked(lesson.date) ? <div className={board.quick}><button type="button" onClick={() => openAssign(lesson.date, lesson.start, lesson)}>빈자리에 학생 넣기</button></div> : undefined)}</div>
    </div>)}
    {date === today && dayLessons.length > 0 && !nextLesson && nowMark}
    {!dayLessons.length && <p className={styles.empty}>배정된 수업이 없습니다.</p>}
  </div>;

  const monthDays = Array.from({ length: new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate() }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`);
  const monthView = <div className={styles.monthView}>
    {['월', '화', '수', '목', '금', '토', '일'].map(label => <strong key={label} className={`${styles.monthPad} ${board.monthHead}`}>{label}</strong>)}
    {Array.from({ length: (weekday(month + '-01') + 6) % 7 }, (_, index) => <div key={'blank-' + index} className={styles.monthPad}/>)}
    {monthDays.map(day => { const items = lessons.filter(lesson => lesson.date === day && shown(lesson)); return <div key={day} className={`${board.monthDay} ${items.length ? '' : styles.monthPad}`} data-today={day === today || undefined} data-locked={isLocked(day) || undefined}>
      <button type="button" className={board.monthDate} onClick={() => { setDate(day); setPanel(null); setView('auto'); }}>{Number(day.slice(8))} <span>({dayName(day)})</span></button>
      {items.map(lesson => <button key={lesson.key} type="button" className={board.mini} data-teacher={teachers.indexOf(lesson.teacher)} data-closed={lesson.closed || undefined} data-missing={lesson.missing.length > 0 || undefined} data-clash={clashes.has(lesson.key) || undefined} data-dim={(showSeats && !lesson.vacancy) || undefined} onClick={() => openLesson(lesson)}><span><small>{lesson.start}</small> {lesson.names.join(' · ')}</span>{lesson.vacancy && <em>빈자리</em>}</button>)}
    </div>; })}
  </div>;

  const missingDays = [...new Set(unmarked.map(lesson => lesson.date))];
  const unassigned = students.filter(student => !weekCount(student.id));
  const segment = (options: [View[], View, string][], label: string, className: string) => <div className={`${styles.segment} ${className}`} role="group" aria-label={label}>{options.map(([active, value, text]) => <button key={value} type="button" aria-pressed={active.includes(view)} onClick={() => { setMove(null); setView(value); }}>{text}</button>)}</div>;

  return <section className={styles.block}>
    {(unmarked.length > 0 || seats.length > 0 || clashTimes.length > 0) && !move && <div className={board.alerts}>
      {unmarked.length > 0 && <Link href="/admin/dashboard#attendance" data-tone="warn"><b>출결 미입력 {unmarked.length}타임</b><span>{missingDays.slice(0, 4).map(shortDay).join(', ')}{missingDays.length > 4 ? ` 외 ${missingDays.length - 4}일` : ''}</span><i>한 번에 입력</i></Link>}
      {seats.length > 0 && <button type="button" aria-pressed={showSeats} onClick={() => setShowSeats(previous => !previous)}><b>2:1 빈자리 {seats.length}곳</b><span>{seats.slice(0, 4).map(lesson => `${dayName(lesson.date)} ${lesson.start}`).join(', ')}{seats.length > 4 ? ` 외 ${seats.length - 4}곳` : ''}</span><i>{showSeats ? '모두 보기' : '빈자리만 보기'}</i></button>}
      {clashTimes.length > 0 && <button type="button" data-tone="bad" onClick={() => { const [day, start] = clashTimes[0].split(' '); setShowSeats(false); setTeacher(''); setView('auto'); setDate(day); const lesson = lessons.find(item => item.date === day && item.start === start); if (lesson) openLesson(lesson); }}><b>같은 시간 겹침 {clashTimes.length}건</b><span>{clashTimes.slice(0, 2).map(item => `${shortDay(item.slice(0, 10))} ${item.slice(11)}`).join(', ')}</span><i>확인하기</i></button>}
    </div>}
    {move && <div className={board.moving} role="status"><div><b>{move.lesson.names.filter((_, index) => move.ids.includes(move.lesson.items[index].id)).join(' · ')}</b><span>{shortDay(move.lesson.date)} {move.lesson.start} 수업을 옮길 칸을 누르세요. 초록 칸이 비어 있는 시간입니다.</span></div><button type="button" onClick={() => setMove(null)}>그만두기</button></div>}
    <div className={styles.boardBar}>
      <div className={styles.boardNav}>
        <button type="button" className={styles.iconBtn} aria-label={view === 'month' ? '이전 달' : '이전 주'} onClick={() => step(-1)}>‹</button>
        <strong>{view === 'month' ? `${Number(month.slice(0, 4))}년 ${Number(month.slice(5))}월` : weekTitle}</strong>
        <button type="button" className={styles.iconBtn} aria-label={view === 'month' ? '다음 달' : '다음 주'} onClick={() => step(1)}>›</button>
        <button type="button" className={styles.miniBtn} onClick={() => { setPanel(null); setMove(null); if (today.startsWith(month)) setDate(today); else router.push('/admin/operations/schedule'); }}>오늘</button>
      </div>
      <div className={board.filters} role="group" aria-label="선생님별 보기">{['', ...teachers].map(name => { const count = (view === 'month' ? lessons.filter(lesson => lesson.date.startsWith(month)) : inWeek).filter(lesson => !name || lesson.teacher === name).length; return <button key={name} type="button" aria-pressed={teacher === name} data-teacher={teachers.indexOf(name)} onClick={() => setTeacher(name)}>{name || '전체'} {count}</button>; })}</div>
      <div className={styles.boardTools}>
        {segment([[['auto', 'day', 'week'], 'auto', '주간'], [['month'], 'month', '월간']], '시간표 보기', board.wideOnly)}
        {segment([[['auto', 'day'], 'day', '하루'], [['week'], 'week', '한 주'], [['month'], 'month', '월간']], '시간표 보기', board.phoneOnly)}
        <button type="button" className={styles.miniBtn} onClick={() => openAssign(date, '13:00')}>+ 배정</button>
        <details className={styles.moreMenu}><summary className={styles.miniBtn}>더보기</summary><div>
          <label>다른 달 보기<input className={styles.input} type="month" defaultValue={month} onChange={event => { if (/^20\d{2}-\d{2}$/.test(event.target.value)) router.push('/admin/operations/schedule?month=' + event.target.value); }}/></label>
          {period === 'week' && <button type="button" className={styles.miniBtn} onClick={() => { try { downloadWeekImage(weekTitle, week, hours, inWeek); } catch (cause) { notify(false, readableError(cause)); } }}>주간 시간표 이미지 저장</button>}
          {periodPast && <button type="button" className={styles.miniBtn} disabled={pending} onClick={() => submit(setScheduleClosure, { type: period, key: periodKey, close: String(!closed) })}>{closed ? '마감 해제' : period === 'week' ? '이 주차 마감' : '이 달 마감'}</button>}
          {period === 'week' && <button type="button" className={`${styles.miniBtn} ${cleared ? '' : styles.dangerBtn}`} disabled={pending || closed} onClick={clearWeek}>{cleared ? '이 주차 자동 배정 다시 켜기' : '이 주차 수업 모두 삭제'}</button>}
        </div></details>
      </div>
    </div>
    <div className={board.layout} data-panel={panel ? true : undefined}>
      <div className={board.main}>
        {view === 'month' ? monthView : <>
          <div className={board.wideOnly}>{weekGrid}</div>
          <div className={board.phoneOnly}>{view === 'week' ? miniWeek : dayView}</div>
        </>}
        <p className={board.legend}>{teachers.map((name, index) => <span key={name} data-teacher={index}>{name}</span>)}<span data-teacher="missing">출결 미입력</span></p>
      </div>
      {panel && <button type="button" className={board.backdrop} aria-label="닫기" onClick={() => setPanel(null)}/>}
      <aside className={board.panel} data-open={panel ? true : undefined} aria-label="수업 자세히 보기">
        {selected ? <LessonPanel key={selected.items.map(item => item.id).join()} lesson={selected} students={studentMap} attendance={attendanceStatuses} today={today} locked={isLocked(selected.date)} weekCount={id => weekCount(id, selected.date)} onMove={ids => beginMove(selected, ids)} onAssign={() => openAssign(selected.date, selected.start, selected)} onClose={() => setPanel(null)} onNotify={notify}/>
          : panel?.kind === 'assign' ? <AssignPanel key={JSON.stringify(panel.assign)} initial={panel.assign} students={students} weekCount={weekCount} teacherFor={teacherFor} isLocked={isLocked} onClose={() => setPanel(null)} onNotify={notify}/>
          : <><h3>수업이나 빈 칸을 눌러 주세요</h3><p className={board.hint}>수업을 누르면 출결 입력과 시간 변경, 빈 칸을 누르면 학생 배정이 여기에 열립니다. 수업을 끌어서 옮길 수도 있습니다.</p><h4>이번 주 미배정 학생 {unassigned.length}명</h4><p>{unassigned.map(student => student.name).join(', ') || '모두 배정되었습니다.'}</p></>}
      </aside>
    </div>
    {move && target && <MoveDialog key={target.date + target.start} move={move} date={target.date} start={target.start} spot={target.spot} today={today} pending={pending} onCancel={() => setTarget(null)} onConfirm={confirmMove}/>}
    {(notice || pending) && <div className={board.toast} data-bad={(!pending && notice && !notice.ok) || undefined} role={notice && !notice.ok ? 'alert' : 'status'}>{pending ? '저장 중…' : notice?.text}{!pending && notice?.undo && <button type="button" onClick={() => undo(notice.undo!)}>되돌리기</button>}{!pending && <button type="button" aria-label="안내 닫기" onClick={() => setNotice(null)}>×</button>}</div>}
  </section>;
}
