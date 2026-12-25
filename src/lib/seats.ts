import 'server-only';
import { isPair, weekdayOf } from './lesson-format';
import { readAll } from './read-all';
import { db } from './supabase';

export type Slot = { day: number; start: string; end: string };
export type Lesson = { id: string; student_id: string; lesson_date: string; start_time: string; end_time: string; teacher_name: string };
export type OpenSeat = { date: string; start: string; end: string; teacher: string; partnerId: string };

export const hm = (time: string) => time.slice(0, 5);
export const overlaps = (a: { start: string; end: string }, b: { start: string; end: string }) => a.start < b.end && a.end > b.start;
export const available = (slots: Slot[] | null, seat: { date: string; start: string; end: string }) => (slots ?? []).some(slot => slot.day === weekdayOf(seat.date) && slot.start <= seat.start && slot.end >= seat.end);

export async function loadLessons(from: string, to: string) {
  const result = await readAll<Lesson>((a, b) => db().from('lesson_sessions').select('id,student_id,lesson_date,start_time,end_time,teacher_name').gte('lesson_date', from).lt('lesson_date', to).order('lesson_date').order('start_time').order('id').range(a, b));
  if (result.error) throw new Error('시간표를 불러오지 못했습니다.');
  return result.data;
}

/** 2:1 학생이 한 명만 있는 수업. closed는 휴강·취소된 수업 ID. */
export function openSeats(lessons: Lesson[], planById: Map<string, string | null>, closed: Set<string>): OpenSeat[] {
  const groups = new Map<string, Lesson[]>();
  for (const lesson of lessons) {
    const key = `${lesson.lesson_date}|${hm(lesson.start_time)}|${lesson.teacher_name}`;
    groups.set(key, [...(groups.get(key) ?? []), lesson]);
  }
  return [...groups.values()].filter(group => group.length === 1 && isPair(planById.get(group[0].student_id)) && !closed.has(group[0].id))
    .map(([lesson]) => ({ date: lesson.lesson_date, start: hm(lesson.start_time), end: hm(lesson.end_time), teacher: lesson.teacher_name, partnerId: lesson.student_id }));
}
