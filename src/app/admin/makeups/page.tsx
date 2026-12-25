import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import ActionForm from '@/app/learning/ActionForm';
import { koreanNow, koreanToday, validDate } from '@/lib/learning';
import { addDays, dayLabel, isPair, planLabels, teachers } from '@/lib/lesson-format';
import { ensureRecurringSchedule } from '@/lib/recurring-schedule';
import { readAll } from '@/lib/read-all';
import { available, hm, loadLessons, openSeats, overlaps, type Slot } from '@/lib/seats';
import { db } from '@/lib/supabase';
import lessons from '@/app/lessons/lessons.module.css';
import AdminTabs from '../AdminTabs';
import styles from '../admin.module.css';
import CopyButton from '../vendors/CopyButton';
import SelectForm from './SelectForm';
import { bookMakeup, closeLessons, restoreMakeup, waiveMakeups } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: '휴강·보강 · 매체연기 어드민', robots: { index: false, follow: false } };

type Student = { id: string; name: string; lesson_plan: string | null; status: string; preferred_slots: Slot[] | null };
type Attendance = { session_id: string; status: string; reason: string; makeup_for: string | null };
type Makeup = { original_session_id: string; status: string; makeup_session_id: string | null };
const LOOK_BACK = 60, LOOK_AHEAD = 21;

export default async function MakeupsPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const me = await currentAdminIdentity();
  if (!me) redirect('/admin/login');
  if (!['owner', 'admin'].includes(me.role)) redirect('/admin');
  const today = koreanToday(), now = koreanNow();
  const requested = (await searchParams).date ?? '';
  const date = validDate(requested) && requested >= addDays(today, -LOOK_BACK) && requested <= addDays(today, 60) ? requested : today;
  await ensureRecurringSchedule(today, addDays(today, LOOK_AHEAD + 1));
  if (date > addDays(today, LOOK_AHEAD)) await ensureRecurringSchedule(date, addDays(date, 1));
  const [sessions, students, attendance, makeups] = await Promise.all([
    loadLessons(addDays(today, -LOOK_BACK), addDays(today, 61)),
    readAll<Student>((a, b) => db().from('coaching_students').select('id,name,lesson_plan,status,preferred_slots').order('id').range(a, b)),
    readAll<Attendance>((a, b) => db().from('lesson_attendance').select('session_id,status,reason,makeup_for').order('session_id').range(a, b)),
    readAll<Makeup>((a, b) => db().from('lesson_makeups').select('original_session_id,status,makeup_session_id').order('original_session_id').range(a, b)),
  ]);
  if (students.error || attendance.error || makeups.error) throw new Error('휴강과 보강 자료를 불러오지 못했습니다.');
  const studentById = new Map(students.data.map(student => [student.id, student]));
  const sessionById = new Map(sessions.map(session => [session.id, session]));
  const attendanceById = new Map(attendance.data.map(row => [row.session_id, row]));
  const makeupByOriginal = new Map(makeups.data.map(row => [row.original_session_id, row]));
  const linked = new Set(attendance.data.map(row => row.makeup_for).filter(Boolean));
  const name = (id: string) => studentById.get(id)?.name ?? '학생';
  const closed = new Set(attendance.data.filter(row => ['closure', 'canceled'].includes(row.status)).map(row => row.session_id));

  const day = sessions.filter(session => session.lesson_date === date);
  const closable = day.filter(session => !attendanceById.has(session.id));
  const closedToday = day.filter(session => attendanceById.get(session.id)?.status === 'closure');
  const closureMessage = (session: typeof day[number]) => `안녕하세요, JAUT 매체연기입니다.\n${name(session.student_id)}님, ${dayLabel(date)} ${hm(session.start_time)} 수업은 학원 사정으로 휴강합니다. ${isPair(studentById.get(session.student_id)?.lesson_plan) ? '보강 일정은 다시 안내드리겠습니다.' : '이번 수업은 수강 횟수에서 차감되지 않습니다.'} 양해 부탁드립니다.`;

  const isTarget = (session: typeof day[number]) => isPair(studentById.get(session.student_id)?.lesson_plan) && ['closure', 'absent'].includes(attendanceById.get(session.id)?.status ?? '');
  const targets = sessions.filter(isTarget);
  // 퇴원·휴학한 학생은 보강 대기에서 뺀다.
  const waiting = targets.filter(session => studentById.get(session.student_id)?.status === 'active' && !makeupByOriginal.has(session.id) && !linked.has(session.id));
  const planned = targets.flatMap(session => {
    const makeup = sessionById.get(makeupByOriginal.get(session.id)?.makeup_session_id ?? '');
    return makeup ? [{ session, makeup }] : [];
  }).filter(({ makeup }) => makeup.lesson_date >= today).sort((a, b) => (a.makeup.lesson_date + a.makeup.start_time).localeCompare(b.makeup.lesson_date + b.makeup.start_time));
  const waived = targets.filter(session => makeupByOriginal.get(session.id)?.status === 'waived').reverse();

  const seats = openSeats(sessions.filter(session => session.lesson_date <= addDays(today, LOOK_AHEAD) && `${session.lesson_date} ${session.start_time}` > now), new Map(students.data.map(student => [student.id, student.lesson_plan])), closed);
  const kind = (id: string) => attendanceById.get(id)?.status === 'closure' ? '휴강' : '결석';
  const choicesFor = (studentId: string) => {
    const busy = sessions.filter(session => session.student_id === studentId).map(session => ({ date: session.lesson_date, start: hm(session.start_time), end: hm(session.end_time) }));
    return seats.filter(seat => seat.partnerId !== studentId && !busy.some(item => item.date === seat.date && overlaps(item, seat)))
      .map(seat => ({ ...seat, fits: available(studentById.get(studentId)?.preferred_slots ?? [], seat) })).sort((a, b) => Number(b.fits) - Number(a.fits)).slice(0, 8);
  };

  return <main className={styles.page}>
    <header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>휴강·보강</h1></div></header>
    <AdminTabs active="makeups" />
    <section className={styles.block}>
      <h2 className={styles.blockTitle}>하루 수업 휴강하기</h2>
      <form className={styles.toolbar}><label>날짜<input className={styles.input} type="date" name="date" defaultValue={date} min={addDays(today, -LOOK_BACK)} max={addDays(today, 60)} /></label><button className={styles.btn}>수업 보기</button></form>
      {closable.length ? <SelectForm key={`${date}-${closable.length}`} action={closeLessons} initiallyAll submit="명 휴강 처리" choices={closable.map(session => ({ id: session.id, title: `${hm(session.start_time)} ${name(session.student_id)}`, detail: `${session.teacher_name} · ${planLabels[studentById.get(session.student_id)?.lesson_plan ?? ''] ?? '상품 미정'}` }))}>
        <input type="hidden" name="date" value={date} />
        <label>휴강 사유 (안내 문구에는 넣지 않습니다)<input name="reason" maxLength={500} required placeholder="예) 공휴일, 선생님 몸살" /></label>
      </SelectForm> : <p className={lessons.hint}>{dayLabel(date)}에는 휴강할 수업이 없습니다.{day.length > closedToday.length && ' 출결을 이미 입력한 수업은 커리큘럼·출결 화면에서 바꿔 주세요.'}</p>}
      {closedToday.length > 0 && <><h3 className={styles.blockTitle} style={{ marginTop: 20 }}>{dayLabel(date)} 휴강한 학생 {closedToday.length}명</h3><ul className={lessons.list}>{closedToday.map(session => <li key={session.id} className={lessons.item}><div className={lessons.line}><span><b>{name(session.student_id)}</b> {hm(session.start_time)} · {session.teacher_name}</span><CopyButton text={closureMessage(session)} label="휴강 안내 복사" /></div></li>)}</ul></>}
    </section>

    <section className={styles.block}>
      <h2 className={styles.blockTitle}>보강을 정할 학생 {waiting.length}명</h2>
      <p className={lessons.hint}>최근 {LOOK_BACK}일의 2:1 휴강과 결석입니다. 1:1 휴강은 횟수가 차감되지 않아 여기에 나오지 않습니다.</p>
      {!waiting.length && <p className={styles.empty}>보강을 정할 수업이 없습니다.</p>}
      <ul className={lessons.list}>{waiting.map(session => {
        const seatsFor = choicesFor(session.student_id);
        return <li key={session.id} className={lessons.item}>
          <h3>{name(session.student_id)} <span className={lessons.badge}>{kind(session.id)}</span></h3>
          <small>{dayLabel(session.lesson_date)} {hm(session.start_time)} · {session.teacher_name}{attendanceById.get(session.id)?.reason && ` · ${attendanceById.get(session.id)?.reason}`}</small>
          <details><summary>보강 날짜 잡기</summary>
            {seatsFor.length > 0 && <><p className={lessons.hint}>앞으로 3주 안의 2:1 빈자리입니다. 초록색은 학생의 가능한 시간과 맞는 자리입니다. 누르면 바로 시간표에 들어갑니다.</p>
              <ActionForm action={bookMakeup} className={lessons.slots}><input type="hidden" name="session" value={session.id} />{seatsFor.map(seat => <button key={`${seat.date}${seat.start}${seat.teacher}`} name="slot" value={[seat.date, seat.start, seat.end, seat.teacher].join('|')} className={`${styles.miniBtn} ${seat.fits ? lessons.fit : ''}`}>{dayLabel(seat.date)} {seat.start} · {seat.teacher}</button>)}</ActionForm></>}
            <p className={lessons.hint} style={{ marginTop: 14 }}>직접 정하기</p>
            <ActionForm action={bookMakeup} className={styles.formGrid}><input type="hidden" name="session" value={session.id} />
              <label>날짜<input type="date" name="date" min={today} required /></label>
              <label>시작<input type="time" name="start" required /></label>
              <label>종료<input type="time" name="end" required /></label>
              <label>선생님<select name="teacher" defaultValue={session.teacher_name}>{teachers.map(teacher => <option key={teacher}>{teacher}</option>)}</select></label>
              <button className={styles.btn}>보강 잡기</button>
            </ActionForm>
          </details>
        </li>;
      })}</ul>
      {waiting.length > 0 && <details className={lessons.missing}><summary>보강하지 않을 학생 정리하기</summary>
        <SelectForm key={waiting.map(session => session.id).join()} action={waiveMakeups} initiallyAll={false} submit="명 보강 안 함" choices={waiting.map(session => ({ id: session.id, title: name(session.student_id), detail: `${dayLabel(session.lesson_date)} ${kind(session.id)}` }))} />
      </details>}
    </section>

    <section className={styles.block}>
      <h2 className={styles.blockTitle}>잡아 둔 보강 {planned.length}건</h2>
      <p className={lessons.hint}>날짜를 바꾸거나 취소하려면 <Link href="/admin/operations/schedule">수업 시간표</Link>에서 고칩니다. 취소하면 위 목록으로 돌아갑니다.</p>
      <ul className={lessons.list}>{planned.map(({ session, makeup }) => <li key={session.id} className={lessons.item}><div className={lessons.line}>
        <span><b>{name(session.student_id)}</b> {dayLabel(makeup.lesson_date)} {hm(makeup.start_time)} · {makeup.teacher_name}<br /><small>원래 수업 {dayLabel(session.lesson_date)} {kind(session.id)}</small></span>
        <CopyButton label="보강 안내 복사" text={`안녕하세요, JAUT 매체연기입니다.\n${name(session.student_id)}님, ${dayLabel(session.lesson_date)} 수업의 보강은 ${dayLabel(makeup.lesson_date)} ${hm(makeup.start_time)}입니다. 확인 부탁드립니다. 감사합니다.`} />
      </div></li>)}</ul>
      {waived.length > 0 && <details className={lessons.missing}><summary>보강하지 않기로 한 수업 {waived.length}건</summary><ul className={lessons.list}>{waived.map(session => <li key={session.id} className={lessons.item}><div className={lessons.line}><span>{name(session.student_id)} <small>{dayLabel(session.lesson_date)} {kind(session.id)}</small></span><ActionForm action={restoreMakeup}><input type="hidden" name="session" value={session.id} /><button className={styles.miniBtn}>되돌리기</button></ActionForm></div></li>)}</ul></details>}
    </section>
  </main>;
}
