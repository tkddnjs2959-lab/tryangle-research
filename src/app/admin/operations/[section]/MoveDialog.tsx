'use client';
import { useEffect, useRef, useState } from 'react';
import { shortDay, dayName, type Move, type Spot } from './schedule-view';
import board from './schedule.module.css';

/** 옮길 시간을 고른 뒤 이번 주만인지 매주인지 묻는다. */
export default function MoveDialog({ move, date, start, spot, today, pending, onCancel, onConfirm }: { move: Move; date: string; start: string; spot: Spot; today: string; pending: boolean; onCancel: () => void; onConfirm: (weekly: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [weekly, setWeekly] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  const { lesson, ids } = move;
  const moving = lesson.items.filter(item => ids.includes(item.id));
  const names = lesson.names.filter((_, index) => ids.includes(lesson.items[index].id)).join(' · ');
  const fixed = moving.every(item => item.schedule_source === 'recurring' && item.recurrence_key);
  const blocked = !fixed ? '이 주에만 따로 배정한 수업이라 매주 변경은 학생 화면에서 합니다.' : lesson.date < today || date < today ? '지난 날짜라 이번 주만 바꿀 수 있습니다.' : '';
  return <dialog ref={ref} className={board.dialog} aria-labelledby="move-title" onCancel={event => { event.preventDefault(); if (!pending) onCancel(); }}>
    <h3 id="move-title">{names} 수업을 옮길까요?</h3>
    <p><s>{shortDay(lesson.date)} {lesson.start}</s> → <b>{shortDay(date)} {start}</b></p>
    <label data-on={!weekly || undefined}><input type="radio" name="scope" checked={!weekly} onChange={() => setWeekly(false)}/><span><b>이번 주만</b><small>{fixed ? `다음 주부터는 원래대로 ${dayName(lesson.date)}요일 ${lesson.start}` : '이 수업만 옮깁니다'}</small></span></label>
    <label data-on={weekly || undefined} data-off={blocked ? true : undefined}><input type="radio" name="scope" checked={weekly} disabled={Boolean(blocked)} onChange={() => setWeekly(true)}/><span><b>이번 주부터 매주</b><small>{blocked || `학생의 고정 시간표도 ${dayName(date)}요일 ${start}으로 바뀝니다`}</small></span></label>
    {spot === 'overlap' && <p className={board.warn}>다른 선생님 수업과 같은 시간입니다. 강의실을 함께 쓸 수 있는지 확인해 주세요.</p>}
    {spot === 'join' && <p className={board.good}>2:1 빈자리에 합쳐집니다.</p>}
    {spot === 'open' && <p className={board.good}>✓ 비어 있는 시간입니다</p>}
    <div><button type="button" disabled={pending} onClick={onCancel}>취소</button><button type="button" className={board.primary} disabled={pending} onClick={() => onConfirm(weekly)}>{pending ? '옮기는 중…' : '옮기기'}</button></div>
  </dialog>;
}
