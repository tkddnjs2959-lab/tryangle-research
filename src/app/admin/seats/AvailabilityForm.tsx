'use client';
import { useState } from 'react';
import ActionForm from '@/app/learning/ActionForm';
import { weekdayNames } from '@/lib/lesson-format';
import lessons from '@/app/lessons/lessons.module.css';
import { saveAvailability } from './actions';

type Slot = { day: number; start: string; end: string };

export default function AvailabilityForm({ studentId, name, slots }: { studentId: string; name: string; slots: Slot[] }) {
  const [days, setDays] = useState(slots.map(slot => slot.day));
  const order = [1, 2, 3, 4, 5, 6, 0];
  const toggle = (day: number) => setDays(previous => previous.includes(day) ? previous.filter(item => item !== day) : [...previous, day]);
  return <ActionForm action={saveAvailability} className={lessons.form}>
    <input type="hidden" name="studentId" value={studentId} />
    <div className={lessons.marks} role="group" aria-label={`${name} 가능한 요일`}>{order.map(day => <label key={day} style={{ minWidth: 46, padding: 0 }}><input type="checkbox" name="day" value={day} checked={days.includes(day)} onChange={() => toggle(day)} />{weekdayNames[day]}</label>)}</div>
    {order.filter(day => days.includes(day)).map(day => {
      const slot = slots.find(item => item.day === day);
      return <div key={day} className={lessons.pair}><label>{weekdayNames[day]}요일 몇 시부터<input type="time" name={`start_${day}`} defaultValue={slot?.start ?? '10:00'} required /></label><label>몇 시까지<input type="time" name={`end_${day}`} defaultValue={slot?.end ?? '22:00'} required /></label></div>;
    })}
    <button className={lessons.save}>가능한 시간 저장</button>
  </ActionForm>;
}
