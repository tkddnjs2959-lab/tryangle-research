import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isLoggedIn } from '@/lib/admin-auth';
import { listCoachingStudents } from '@/lib/admin-data';
import { loadStudentProfits } from '@/lib/student-profit-server';
import { db } from '@/lib/supabase';
import AdminTabs from '../AdminTabs';
import StudentDetails from './StudentDetails';
import styles from '../admin.module.css';
import AddCoachingStudentForm from './AddCoachingStudentForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: '학생 목록 · 매체연기 어드민', robots: { index: false, follow: false } };

const planNames: Record<string, string> = { one_lead: '1:1 대표', one_team: '1:1 소속', pair_once: '2:1 주 1회', pair_twice: '2:1 주 2회' };

export default async function CoachingAdminPage({ searchParams }: { searchParams: Promise<{ gender?: string; age?: string; status?: string; page?: string; q?: string }> }) {
  if (!(await isLoggedIn())) redirect('/admin/login');

  const params = await searchParams;
  const gender = params.gender === 'female' || params.gender === 'male' ? params.gender : undefined;
  const status = ['active','waitlist','unregistered','leave','withdrawn'].includes(params.status ?? '') ? params.status as 'active'|'waitlist'|'unregistered'|'leave'|'withdrawn' : undefined;
  const age = ['under20', '20s', '30s', '40plus', 'unknown'].includes(params.age ?? '')
    ? params.age as 'under20' | '20s' | '30s' | '40plus' | 'unknown'
    : undefined;
  const query = (params.q ?? '').trim().slice(0, 80);
  const requestedPage = Number(params.page);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const [result, profits] = await Promise.all([listCoachingStudents({ gender, age, status, page, query }), loadStudentProfits()]);
  const active = result.students;
  const ids = active.map(student => student.id);
  const accountResult = ids.length ? await db().from('student_accounts').select('student_id,login_id,active,must_change_password,locked_at,issued_at,last_login_at').in('student_id',ids) : {data:[],error:null};
  if(accountResult.error) throw new Error('학생 로그인 정보를 불러오지 못했습니다.');
  const accounts = new Map((accountResult.data??[]).map(account=>[account.student_id,account]));
  const photoPaths = active.map(student => student.photoPath).filter((path): path is string => Boolean(path));
  const photoLinks = photoPaths.length
    ? await db().storage.from('student-photos').createSignedUrls(photoPaths, 1800)
    : { data: [], error: null };
  if (photoLinks.error) throw new Error('학생 사진을 불러오지 못했습니다.');
  const photoUrls = new Map((photoLinks.data ?? []).map(item => [item.path, item.signedUrl]));
  const starts = ids.length ? await db().from('lesson_sessions').select('student_id, lesson_date').in('student_id', ids).order('lesson_date', { ascending: true }).limit(10000) : { data: [], error: null };
  if (starts.error) throw new Error('수강 시작일을 조회하지 못했습니다.');
  const startDates = new Map<string, string>();
  for (const row of starts.data ?? []) if (!startDates.has(row.student_id)) startDates.set(row.student_id, row.lesson_date);
  const consultationResult = ids.length ? await db().from('coaching_consultations').select('id, student_id, consultation_date, consultation_time, status, teacher, note, follow_up_date, follow_up_time, next_action').in('student_id', ids).order('consultation_date', { ascending: false }).limit(3000) : { data: [], error: null };
  if (consultationResult.error) throw new Error('상담 기록을 조회하지 못했습니다.');
  const consultationsByStudent = new Map<string, typeof consultationResult.data>();
  for (const row of consultationResult.data ?? []) consultationsByStudent.set(row.student_id, [...(consultationsByStudent.get(row.student_id) ?? []), row]);
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
  const upcomingResult=ids.length?await db().from('coaching_consultations').select('student_id,consultation_date,consultation_time,status,follow_up_date,follow_up_time').in('student_id',ids).neq('status','canceled').or(`follow_up_date.gte.${today},and(status.eq.planned,consultation_date.gte.${today})`).limit(10000):{data:[],error:null};
  if(upcomingResult.error)throw new Error('다음 상담 일정을 조회하지 못했습니다.');
  const upcoming=new Map<string,{date:string;time:string|null}>();
  for(const c of upcomingResult.data??[]){
    const candidates=[...(c.status==='planned'&&c.consultation_date>=today?[{date:c.consultation_date,time:c.consultation_time}]:[]),...(c.follow_up_date&&c.follow_up_date>=today?[{date:c.follow_up_date,time:c.follow_up_time}]:[])];
    for(const candidate of candidates){const old=upcoming.get(c.student_id);if(!old||(candidate.date+(candidate.time??'99'))<(old.date+(old.time??'99')))upcoming.set(c.student_id,candidate);}
  }
  const pageCount = Math.max(1, Math.ceil(result.total / result.pageSize));

  return (
    <main className={styles.page}>
      <header className={styles.topbar}>
        <div>
          <div className={styles.brand}>JAUT 매체연기</div>
          <h1 className={styles.h1}>학생 목록</h1>
        </div>
      </header>

      <AdminTabs active="coaching" />

      <AddCoachingStudentForm />
      <form action="/admin/coaching" className={styles.studentFilters}>
        <label>구분 <select name="status" defaultValue={status ?? 'all'}><option value="all">전체</option><option value="active">수강생</option><option value="waitlist">대기생</option><option value="unregistered">미등록</option><option value="leave">휴학생</option><option value="withdrawn">퇴원생</option></select></label>
        <label>성별 <select name="gender" defaultValue={gender ?? 'all'}><option value="all">전체</option><option value="female">여성</option><option value="male">남성</option></select></label>
        <label>나이 <select name="age" defaultValue={age ?? 'all'}><option value="all">전체</option><option value="under20">20세 미만</option><option value="20s">20대</option><option value="30s">30대</option><option value="40plus">40세 이상</option><option value="unknown">나이 미상</option></select></label>
        <label>학생 검색 <input className={styles.input} type="search" name="q" placeholder="이름 검색" defaultValue={query} /></label>
        <input type="hidden" name="page" value="1" />
        <button className={styles.btn} type="submit">적용</button><span>{result.total}명</span>
      </form>

      {active.length === 0 ? (
        <p className={styles.empty}>등록된 학생이 없습니다. 위에서 추가해주세요.</p>
      ) : (
        <ul className={`${styles.respList} ${styles.studentList}`}>
          {active.map((s) => (
            <li key={s.id} className={styles.resp}>
              <div className={styles.respHead}>
                <StudentDetails student={s} profit={profits?.get(s.id) ?? null} account={accounts.get(s.id)??null} consultations={consultationsByStudent.get(s.id) ?? []} photoUrl={s.photoPath ? photoUrls.get(s.photoPath) ?? null : null} />
                <span className={styles.studentPlan}>{s.lessonPlan ? planNames[s.lessonPlan] ?? '상품 미정' : '상품 미정'} · {s.homeroomTeacher ?? '담임 미배정'}</span>
                <span className={`${styles.meta} ${styles.studentExtra}`}>
                  {[s.birthYear && `${s.birthYear}년생`, s.gender === 'female' ? '여' : '남', s.contact]
                    .concat(s.residence ? [`사는 곳 ${s.residence}`] : [])
                    .concat(s.school ? [s.school] : [])
                    .concat(s.university ? [s.university] : [])
                    .concat(s.actingLevel ? [`연기 ${s.actingLevel}`] : [])
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <span className={`${styles.meta} ${styles.studentExtra}`}>수강 시작 {s.firstStartDate ?? startDates.get(s.id) ?? '미배정'} · 월 수강료 {s.monthlyTuition === null ? '미설정' : s.monthlyTuition.toLocaleString('ko-KR') + '원'}</span>
                <span className={`${styles.meta} ${upcoming.has(s.id)?'':styles.studentExtra}`}>다음 상담 {upcoming.has(s.id)?`${upcoming.get(s.id)!.date} ${upcoming.get(s.id)!.time?.slice(0,5)??'시간 미정'}`:'예정 없음'}</span>
                {s.actor && <span className={styles.linkTag}>퍼스널 브랜딩 연동</span>}
              </div>

              {s.actor && <div className={styles.studentActions}><Link href={`/admin/${s.actor.id}`} className={styles.back}>연동 상세</Link></div>}
            </li>
          ))}
        </ul>
      )}
      {pageCount > 1 && <nav className={styles.tabs} aria-label="학생 목록 페이지">
        {page > 1 && <Link className={styles.tab} href={{ pathname: '/admin/coaching', query: { gender, age, status, q: query, page: page - 1 } }}>이전</Link>}
        <span aria-current="page" className={`${styles.tab} ${styles.tabOn}`}>{page} / {pageCount}</span>
        {page < pageCount && <Link className={styles.tab} href={{ pathname: '/admin/coaching', query: { gender, age, status, q: query, page: page + 1 } }}>다음</Link>}
      </nav>}
    </main>
  );
}
