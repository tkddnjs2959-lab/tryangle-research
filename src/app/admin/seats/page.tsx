import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { koreanNow, koreanToday } from '@/lib/learning';
import { addDays, dayLabel, planLabels, weekdayNames, weekdayOf } from '@/lib/lesson-format';
import { ensureRecurringSchedule } from '@/lib/recurring-schedule';
import { readAll } from '@/lib/read-all';
import { available, hm, loadLessons, openSeats, overlaps, type OpenSeat, type Slot } from '@/lib/seats';
import { db } from '@/lib/supabase';
import lessons from '@/app/lessons/lessons.module.css';
import AdminTabs from '../AdminTabs';
import styles from '../admin.module.css';
import CopyButton from '../vendors/CopyButton';
import AvailabilityForm from './AvailabilityForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: '2:1 빈자리 · 매체연기 어드민', robots: { index: false, follow: false } };

type Student = { id: string; name: string; status: string; lesson_plan: string | null; level: string | null; preferred_slots: Slot[] | null };
const WEEKS = 4;
const statusLabels: Record<string, string> = { waitlist: '대기생', unregistered: '미등록', prospective: '미등록' };

export default async function SeatsPage() {
  const me = await currentAdminIdentity();
  if (!me) redirect('/admin/login');
  if (!['owner', 'admin'].includes(me.role)) redirect('/admin');
  const today = koreanToday(), now = koreanNow(), end = addDays(today, WEEKS * 7);
  await ensureRecurringSchedule(today, end);
  const [sessions, studentResult, attendance] = await Promise.all([
    loadLessons(today, end),
    readAll<Student>((a, b) => db().from('coaching_students').select('id,name,status,lesson_plan,level,preferred_slots').neq('status', 'archived').order('name').order('id').range(a, b)),
    readAll<{ session_id: string }>((a, b) => db().from('lesson_attendance').select('session_id').in('status', ['closure', 'canceled']).order('session_id').range(a, b)),
  ]);
  if (studentResult.error || attendance.error) throw new Error('빈자리 자료를 불러오지 못했습니다.');
  const students = studentResult.data;
  const byId = new Map(students.map(student => [student.id, student]));
  const seats = openSeats(sessions.filter(session => `${session.lesson_date} ${session.start_time}` > now), new Map(students.map(student => [student.id, student.lesson_plan])), new Set(attendance.data.map(row => row.session_id)));
  const groups = new Map<string, OpenSeat[]>();
  for (const seat of seats) {
    const key = `${weekdayOf(seat.date)}|${seat.start}|${seat.end}|${seat.teacher}`;
    groups.set(key, [...(groups.get(key) ?? []), seat]);
  }
  const sorted = [...groups.values()].sort((a, b) => (weekdayOf(a[0].date) + 6) % 7 - (weekdayOf(b[0].date) + 6) % 7 || a[0].start.localeCompare(b[0].start));
  // 4주 중 3번 이상 비면 매주 비는 자리로 본다.
  const weekly = sorted.filter(group => group.length >= 3), once = sorted.filter(group => group.length < 3).flat().sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));

  const candidates = students.filter(student => Object.hasOwn(statusLabels, student.status) || (student.status === 'active' && student.lesson_plan === 'pair_once'))
    .sort((a, b) => Number(a.status === 'active') - Number(b.status === 'active') || a.name.localeCompare(b.name, 'ko'));
  const label = (student: Student) => statusLabels[student.status] ?? planLabels[student.lesson_plan ?? ''];
  const matching = (seat: OpenSeat) => candidates.filter(student => student.id !== seat.partnerId && available(student.preferred_slots, seat)
    && !sessions.some(session => session.student_id === student.id && weekdayOf(session.lesson_date) === weekdayOf(seat.date) && overlaps({ start: hm(session.start_time), end: hm(session.end_time) }, seat)));
  const unknown = candidates.filter(student => !student.preferred_slots?.length);
  const slotText = (slots: Slot[] | null) => slots?.length ? slots.map(slot => `${weekdayNames[slot.day]} ${slot.start}~${slot.end}`).join(', ') : '가능한 시간 미입력';

  return <main className={styles.page}>
    <header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>2:1 빈자리</h1></div></header>
    <AdminTabs active="seats" />
    <section className={styles.block}>
      <h2 className={styles.blockTitle}>매주 비는 자리 {weekly.length}개</h2>
      <p className={lessons.hint}>앞으로 {WEEKS}주 시간표에서 2:1 학생이 한 명뿐인 수업입니다. 채워도 선생님의 수업 시간은 늘지 않습니다.</p>
      {!weekly.length && <p className={styles.empty}>매주 비는 2:1 자리가 없습니다.</p>}
      <ul className={lessons.list}>{weekly.map(([seat]) => {
        const day = weekdayNames[weekdayOf(seat.date)], partner = byId.get(seat.partnerId), matched = matching(seat);
        return <li key={`${day}${seat.start}${seat.teacher}`} className={lessons.item}>
          <h3>{day}요일 {seat.start}~{seat.end} · {seat.teacher}</h3>
          <small>함께할 학생: {partner?.name ?? '학생'}{partner?.level && ` · 레벨 ${partner.level}`} · 다음 수업 {dayLabel(seat.date)}</small>
          {matched.length ? <ul className={lessons.logs}>{matched.map(student => <li key={student.id}><div className={lessons.line}><span><b>{student.name}</b> <span className={`${lessons.badge} ${lessons.good}`}>시간 맞음</span> <small>{label(student)}{student.level && ` · 레벨 ${student.level}`}</small></span>
            <CopyButton label="자리 안내 복사" text={`안녕하세요, JAUT 매체연기입니다.\n${student.name}님, ${day}요일 ${seat.start} 2:1 수업에 한 자리가 생겨 안내드립니다. 원하시면 편하게 답장 부탁드립니다.`} /></div></li>)}</ul>
            : <p className={lessons.hint} style={{ marginTop: 10 }}>시간이 맞는 학생이 없습니다. {unknown.length > 0 && `가능한 시간을 모르는 학생이 ${unknown.length}명 있습니다.`}</p>}
        </li>;
      })}</ul>
      {once.length > 0 && <details className={lessons.missing}><summary>한두 번만 비는 자리 {once.length}개</summary><p className={lessons.hint}><Link href="/admin/makeups">휴강·보강</Link>에서 보강 자리로 쓸 수 있습니다.</p><p>{once.map(seat => `${dayLabel(seat.date)} ${seat.start} ${seat.teacher}`).join(' · ')}</p></details>}
    </section>
    <section className={styles.block}>
      <h2 className={styles.blockTitle}>학생이 가능한 시간</h2>
      <p className={lessons.hint}>대기생, 미등록 학생, 2:1 주 1회 학생입니다. 요일과 시간을 적어 두면 위에서 맞는 자리를 찾아 줍니다. <Link href="/admin/inquiries">상담 문의</Link>만 남긴 분은 학생으로 등록해야 나옵니다.</p>
      {!candidates.length && <p className={styles.empty}>대상 학생이 없습니다.</p>}
      <ul className={lessons.list}>{candidates.map(student => <li key={student.id} className={lessons.item}>
        <h3>{student.name} <span className={lessons.badge}>{label(student)}</span></h3><small>{slotText(student.preferred_slots)}</small>
        <details><summary>{student.preferred_slots?.length ? '시간 고치기' : '시간 적기'}</summary><AvailabilityForm studentId={student.id} name={student.name} slots={student.preferred_slots ?? []} /></details>
      </li>)}</ul>
    </section>
  </main>;
}
