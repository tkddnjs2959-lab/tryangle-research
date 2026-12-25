import Link from 'next/link';
import ActionForm from '@/app/learning/ActionForm';
import { addMonths } from '@/lib/pair-dues';
import { readAll } from '@/lib/read-all';
import { enrolledOn, studentFlow, type FlowEvent, type FlowKind } from '@/lib/student-flow';
import { db } from '@/lib/supabase';
import styles from '../admin.module.css';
import { saveStatusChange } from './flow-actions';
import chart from './revenue.module.css';

const planNames: Record<string, string> = { one_lead: '1:1 대표', one_team: '1:1 소속', pair_once: '2:1 주 1회', pair_twice: '2:1 주 2회' };
const kindNames: Record<FlowKind, string> = { joined: '신규', returned: '복귀', leave: '휴학', withdrawn: '퇴원' };
const reasons = ['일정이 맞지 않음', '비용 부담', '목표 달성', '이사·거리', '개인 사정', '다른 학원으로 이동'];

/** 월별 신규·퇴원 학생. 학생 상태가 바뀐 날짜(student_status_changes)로 센다. */
export default async function StudentFlow({ month, today, canEdit }: { month: string; today: string; canEdit: boolean }) {
  const [students, changes, starts] = await Promise.all([
    readAll((a, b) => db().from('coaching_students').select('id,name,status,lesson_plan,homeroom_teacher,first_start_date').order('id').range(a, b)),
    readAll((a, b) => db().from('student_status_changes').select('id,student_id,previous_status,status,changed_on,reason,created_at').order('id').range(a, b)),
    db().from('coaching_first_lesson_dates').select('student_id,first_lesson_date').limit(1000),
  ]);
  if (students.error || changes.error || starts.error) throw new Error('월별 학생 변동을 불러오지 못했습니다.');
  const firstDates = new Map((starts.data ?? []).map(row => [row.student_id, row.first_lesson_date]));
  const events = studentFlow({ students: students.data, changes: changes.data, firstDates });
  const current = today.slice(0, 7);
  const count = (key: string, kind: FlowKind) => events.filter(event => event.kind === kind && event.on.startsWith(key)).length;
  const enrolledAt = (key: string) => enrolledOn(events, key === current ? today : `${key}-31`);
  const months = Array.from({ length: 12 }, (_, index) => {
    const key = `${month.slice(0, 4)}-${String(index + 1).padStart(2, '0')}`;
    return { key, joined: count(key, 'joined'), returned: count(key, 'returned'), leave: count(key, 'leave'), withdrawn: count(key, 'withdrawn'), enrolled: key > current ? null : enrolledAt(key) };
  });
  const selected = months.find(row => row.key === month)!;
  const maxIn = Math.max(1, ...months.map(row => row.joined + row.returned)), maxOut = Math.max(1, ...months.map(row => row.leave + row.withdrawn));
  const scale = Math.max(maxIn, maxOut);
  const before = month > current ? null : enrolledAt(addMonths(month, -1));
  const listed = events.filter(event => event.on.startsWith(month));
  const arrivals = listed.filter(event => event.kind === 'joined' || event.kind === 'returned');
  const departures = listed.filter(event => event.kind === 'leave' || event.kind === 'withdrawn');
  const started = new Set(events.map(event => event.studentId)), recorded = new Set(changes.data.filter(row => row.status !== 'active').map(row => row.student_id));
  const noStart = students.data.filter(row => row.status === 'active' && !started.has(row.id));
  const noDate = students.data.filter(row => ['leave', 'withdrawn', 'done', 'archived'].includes(row.status) && started.has(row.id) && !recorded.has(row.id));
  const monthLabel = `${Number(month.slice(5))}월`;
  const about = (event: FlowEvent) => <div><Link href={`/admin/coaching?q=${encodeURIComponent(event.name)}`}>{event.name}</Link><small>{planNames[event.plan ?? ''] ?? '상품 미정'} · {event.teacher ?? '담임 미배정'}</small></div>;
  const day = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`;

  return <section id="student-flow" className={styles.block} aria-labelledby="flow">
    <h2 id="flow" className={styles.blockTitle}>{monthLabel} 신규·퇴원 학생</h2>
    <p className={chart.hint}>신규는 첫 수업일, 휴학과 퇴원은 학생 상태를 바꾼 날짜로 셉니다. 대기생과 미등록 학생은 넣지 않습니다.</p>
    <div className={chart.renewalCards}>
      <div><span>신규</span><strong>{selected.joined}명</strong><small>{month > current || arrivals.some(event => event.on > today) ? `첫 수업 예정 ${arrivals.filter(event => event.on > today).length}명 포함` : `복귀 ${selected.returned}명 별도`}</small></div>
      <div><span>퇴원</span><strong className={selected.withdrawn ? styles.danger : undefined}>{selected.withdrawn}명</strong><small>휴학 {selected.leave}명 별도</small></div>
      <div><span>재원생</span><strong>{selected.enrolled === null ? '집계 전' : `${selected.enrolled}명`}</strong><small>{month === current ? '오늘 기준' : '월말 기준'} · 휴학생 제외</small></div>
      <div><span>퇴원율</span><strong>{before ? `${Math.round(selected.withdrawn / before * 1000) / 10}%` : '집계 전'}</strong><small>{before ? `지난달 말 재원생 ${before}명 기준` : '지난달 재원생이 없습니다'}</small></div>
    </div>
    <h3>{month.slice(0, 4)}년 월별 변동</h3>
    <div className={chart.flowChart}>{months.map(row => <a key={row.key} href={`/admin/revenue?month=${row.key}#student-flow`} className={row.key === month ? chart.flowOn : undefined} aria-label={`${Number(row.key.slice(5))}월 신규 ${row.joined}명, 복귀 ${row.returned}명, 휴학 ${row.leave}명, 퇴원 ${row.withdrawn}명${row.enrolled === null ? '' : `, 재원생 ${row.enrolled}명`}`}>
      <span className={chart.flowIn}><b>{row.joined + row.returned || ''}</b><i style={{ height: `${(row.joined + row.returned) / scale * 80}px` }}/></span>
      <span className={chart.flowOut}><i style={{ height: `${(row.leave + row.withdrawn) / scale * 80}px` }}/><b>{row.leave + row.withdrawn || ''}</b></span>
      <strong>{Number(row.key.slice(5))}월</strong><small>{row.enrolled === null ? '–' : row.enrolled}</small>
    </a>)}</div>
    <div className={chart.legend}><span><i className={chart.flowInDot}/>신규·복귀</span><span><i className={chart.flowOutDot}/>휴학·퇴원</span><span>맨 아래 숫자는 재원생</span></div>
    <div className={chart.columns}>
      <div><h3>신규·복귀 {arrivals.length}명</h3>{arrivals.length ? <ul className={chart.renewalList}>{arrivals.map(event => <li key={`${event.studentId}-${event.on}`}>{about(event)}<span>{day(event.on)}</span><strong className={event.on > today ? undefined : styles.ok}>{event.on > today ? '예정' : kindNames[event.kind]}</strong></li>)}</ul> : <p>이 달에 새로 온 학생이 없습니다.</p>}</div>
      <div><h3>휴학·퇴원 {departures.length}명</h3>{departures.length ? <ul className={chart.renewalList}>{departures.map(event => <li key={event.changeId}>{about(event)}<span>{day(event.on)}</span><strong className={styles.danger}>{kindNames[event.kind]}</strong>
        <p>{event.reason || '사유를 아직 적지 않았습니다.'}</p>
        {canEdit && event.changeId && <details><summary>날짜·사유 고치기</summary><ActionForm action={saveStatusChange} reloadOnSuccess className={chart.flowForm}>
          <input type="hidden" name="id" value={event.changeId}/>
          <label>{kindNames[event.kind]}일<input className={styles.input} type="date" name="date" max={today} defaultValue={event.on} required/></label>
          <label>사유<input className={styles.input} name="reason" maxLength={300} list="leave-reasons" defaultValue={event.reason} placeholder="고르거나 직접 입력"/></label>
          <button className={styles.btn}>저장</button>
        </ActionForm></details>}
      </li>)}</ul> : <p>이 달에 휴학하거나 퇴원한 학생이 없습니다.</p>}<datalist id="leave-reasons">{reasons.map(reason => <option key={reason} value={reason}/>)}</datalist></div>
    </div>
    <p className={chart.hint}>학생이 그만두면 <Link href="/admin/coaching">학생 목록</Link>에서 상태를 휴학생이나 퇴원생으로 바꿔 주세요. 그날 날짜가 자동으로 기록되고, 실제 날짜와 사유는 여기에서 고칠 수 있습니다.</p>
    {noStart.length > 0 && <p className={styles.warn}>첫 수업일이 없어 집계에서 빠진 수강생: {noStart.map(row => row.name).join(', ')}</p>}
    {noDate.length > 0 && <p className={styles.warn}>그만둔 날짜 기록이 없어 퇴원 수에서 빠진 학생: {noDate.map(row => row.name).join(', ')}</p>}
  </section>;
}
