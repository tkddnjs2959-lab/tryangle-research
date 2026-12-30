import Link from 'next/link';
import { monthlyDueForMonth } from '@/lib/monthly-tuition';
import { redirect } from 'next/navigation';
import { trainerIdentity } from '@/lib/trainer-auth';
import { db } from '@/lib/supabase';
import { ensureRecurringSchedule } from '@/lib/recurring-schedule';
import { trainerLogout, trainerRecordTuition, trainerChangePassword, trainerSaveConsultation, trainerRequestMonthlyDeferral } from './actions';
import styles from '../admin/admin.module.css';
import TodayLessons from '@/app/lessons/TodayLessons';
import { loadLessonSummary } from '@/lib/lesson-log';
import TrainerSchedule from './TrainerSchedule';
import TrainerStudentPhotoManager from './TrainerStudentPhotoManager';
import TrainerCurriculum from './TrainerCurriculum';
import TrainerMetrics from './TrainerMetrics';
import TrainerPrivateDeferrals from '@/app/learning/TrainerPrivateDeferrals';
import { saveLessonFeedback } from '@/app/feedback/actions';
export const dynamic='force-dynamic';
export const metadata={title:'내 수업·학생 · JAUT 매체연기',robots:{index:false,follow:false}};
const plans:Record<string,string>={one_lead:'1:1 대표',one_team:'1:1 소속',pair_once:'2:1 주 1회',pair_twice:'2:1 주 2회'};
const attendanceLabels:Record<string,string>={present:'출석',late:'지각',absent:'결석',canceled:'취소',closure:'학원 휴강'};
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
export default async function TrainerPage({searchParams}:{searchParams:Promise<{month?:string;tab?:string;student?:string}>}) {
  const me=await trainerIdentity();
  if (!me) redirect('/trainer/login');
  const baseName=me.displayName.trim().replace(/(?:\s*·?\s*트레이너)+$/u,'').trim();
  const trainerName=baseName?`${baseName} · 트레이너`:'트레이너';
  const params=await searchParams;
  const month=/^20\d{2}-(0[1-9]|1[0-2])$/.test(params.month??'')?params.month!:today().slice(0,7);
  const tab=['schedule','curriculum','students','metrics','receipts','profile'].includes(params.tab??'')?params.tab!:'schedule';
  const first=month+'-01';
  const nextMonth=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,7);
  const nextFirst=nextMonth+'-01';
  const scheduleStart=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-1,-6)).toISOString().slice(0,10);
  const scheduleEnd=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))+(tab==='curriculum'?1:0),tab==='curriculum'?1:8)).toISOString().slice(0,10);
  await ensureRecurringSchedule(scheduleStart,scheduleEnd,tab==='curriculum'?undefined:{teacher:me.teacherName});
  const client=db();
  const [ownedResult,sessionsResult,registrationsResult]=await Promise.all([
    client.from('coaching_students').select('id,name,contact,birth_year,gender,status,lesson_plan,homeroom_teacher,assistant_teacher,photo_path,school,university,level,first_start_date').or(`homeroom_teacher.eq.${me.teacherName},assistant_teacher.eq.${me.teacherName}`).neq('status','archived').order('name').limit(5000),
    client.from('lesson_sessions').select('id,student_id,lesson_date,start_time,end_time,teacher_name,coaching_students(name,lesson_plan)').gte('lesson_date',scheduleStart).lt('lesson_date',scheduleEnd).order('lesson_date').order('start_time').limit(10000),
    tab==='receipts'?client.from('coaching_monthly_registrations').select('id,student_id,service_month,paid_date,trainer_checked_at,deferral_requested_due_on,deferral_reason,deferral_status').in('service_month',[first,nextFirst]).limit(10000):null,
  ]);
  if (ownedResult.error || sessionsResult.error || registrationsResult?.error) throw new Error('트레이너 자료를 불러오지 못했습니다.');
  const owned=ownedResult.data??[];
  const missingStarts=tab==='receipts'?owned.filter(s=>!s.first_start_date&&['pair_once','pair_twice'].includes(s.lesson_plan??'')).map(s=>s.id):[];
  const fallback=missingStarts.length?await client.from('coaching_first_lesson_dates').select('student_id,first_lesson_date').in('student_id',missingStarts).limit(5000):null;
  if(fallback?.error)throw new Error('첫 수업일을 불러오지 못했습니다.');
  const firstDates=new Map((fallback?.data??[]).map(r=>[r.student_id,r.first_lesson_date]));
  const overrideResult=tab==='receipts'&&owned.length?await client.from('tuition_due_overrides').select('student_id,due_on').eq('kind','pair').eq('cycle_on',nextFirst).in('student_id',owned.map(s=>s.id)).limit(10000):null;
  if(overrideResult?.error)throw new Error('납부 예정일을 불러오지 못했습니다.');
  const pairOverrides=new Map((overrideResult?.data??[]).map(r=>[r.student_id,r.due_on]));
  const nextDue=(s:{id:string;first_start_date:string|null})=>pairOverrides.get(s.id)??monthlyDueForMonth(s.first_start_date??firstDates.get(s.id),nextMonth);
  const effectiveDue=(s:{id:string;first_start_date:string|null})=>pairOverrides.get(s.id)??(nextRegistrations.get(s.id)?.deferral_status==='approved'?nextRegistrations.get(s.id)?.deferral_requested_due_on??nextDue(s):nextDue(s));
  const ownedIds=new Set(owned.map(s=>s.id));
  const sessions=sessionsResult.data??[];
  const attendanceIds=tab==='schedule'?sessions.filter(s=>s.teacher_name===me.teacherName&&ownedIds.has(s.student_id)).map(s=>s.id):[];
  const attendanceResult=attendanceIds.length?await client.from('lesson_attendance').select('session_id,status,reason,deduct').in('session_id',attendanceIds).limit(10000):null;
  if(attendanceResult?.error)throw new Error('출결 정보를 불러오지 못했습니다.');
  const scheduleClosures=tab==='schedule'&&sessions.length?await client.from('lesson_attendance').select('session_id').in('session_id',sessions.map(s=>s.id)).eq('status','closure').limit(10000):null;
  if(scheduleClosures?.error)throw new Error('휴강 정보를 불러오지 못했습니다.');
  const attendance=Object.fromEntries((attendanceResult?.data??[]).map(a=>[a.session_id,{status:a.status,reason:a.reason??'',deduct:a.deduct}]));
  const registrationRows=(registrationsResult?.data??[]).filter(r=>ownedIds.has(r.student_id));
  const registrations=new Map(registrationRows.filter(r=>r.service_month===first).map(r=>[r.student_id,r]));
  const nextRegistrations=new Map(registrationRows.filter(r=>r.service_month===nextFirst).map(r=>[r.student_id,r]));
  const selected=owned.find(s=>s.id===params.student);
  const historyResult=selected?await client.from('lesson_sessions').select('id,lesson_date,start_time,teacher_name').eq('student_id',selected.id).order('lesson_date',{ascending:false}).order('start_time',{ascending:false}).limit(500):null;
  if(historyResult?.error)throw new Error('학생 수업 이력을 불러오지 못했습니다.');
  const historyIds=(historyResult?.data??[]).map(s=>s.id);
  const historyAttendance=historyIds.length?await client.from('lesson_attendance').select('session_id,status,deduct,reason').in('session_id',historyIds):null;
  if(historyAttendance?.error)throw new Error('학생 출결 이력을 불러오지 못했습니다.');
  const historyById=new Map((historyAttendance?.data??[]).map(a=>[a.session_id,a]));
  const consultationsResult=selected?await client.from('coaching_consultations').select('id,consultation_date,consultation_time,status,teacher,note,follow_up_date,next_action').eq('student_id',selected.id).eq('teacher',me.teacherName).order('consultation_date',{ascending:false}).order('consultation_time',{ascending:false}).limit(100):null;
  if(consultationsResult?.error)throw new Error('상담 기록을 불러오지 못했습니다.');
  const feedbackResult=historyIds.length?await client.from('lesson_feedback').select('session_id,body,published').in('session_id',historyIds):null;
  if(feedbackResult?.error)throw new Error('수업 피드백을 불러오지 못했습니다.');
  const feedbackById=new Map((feedbackResult?.data??[]).map(f=>[f.session_id,f]));
  const paths=owned.map(s=>s.photo_path).filter((path):path is string=>Boolean(path));
  const photoLinks=tab==='students'&&paths.length?await client.storage.from('student-photos').createSignedUrls(paths,1800):null;
  if(photoLinks?.error)throw new Error('학생 사진을 불러오지 못했습니다.');
  const photos=new Map((photoLinks?.data??[]).map(item=>[item.path,item.signedUrl]));
  return <main className={styles.page}>
    <header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>{trainerName}</h1></div><form action={trainerLogout}><button className={styles.btn}>로그아웃</button></form></header>
    <nav className={styles.tabs}><Link className={styles.tab} href="/notices">공지사항</Link><Link className={`${styles.tab} ${tab==='schedule'?styles.tabOn:''}`} href={`/trainer?tab=schedule&month=${month}`}>시간표</Link><Link className={`${styles.tab} ${tab==='curriculum'?styles.tabOn:''}`} href={`/trainer?tab=curriculum&month=${month}`}>월간 커리큘럼</Link>{[['students','내 학생'],['metrics','내 지표'],['receipts','내 수납'],['profile','개인정보 변경']].map(([key,label])=><Link className={`${styles.tab} ${tab===key?styles.tabOn:''}`} key={key} href={`/trainer?tab=${key}&month=${month}`}>{label}</Link>)}</nav>
    {(tab==='schedule'||tab==='curriculum'||tab==='metrics'||tab==='receipts')&&<form><input type="hidden" name="tab" value={tab}/><label>조회 월 <input type="month" name="month" defaultValue={month}/></label><button className={styles.btn}>조회</button></form>}
    {tab==='profile'&&<section className={styles.block}><h2>개인정보 변경</h2><p>로그인한 계정의 비밀번호를 변경합니다.</p><form action={trainerChangePassword} style={{display:'grid',gap:12,maxWidth:420}}><label>현재 비밀번호<input className={styles.input} name="currentPassword" type="password" autoComplete="current-password" required/></label><label>새 비밀번호<input className={styles.input} name="newPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label><label>새 비밀번호 확인<input className={styles.input} name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label><button className={styles.btn}>비밀번호 변경</button></form></section>}
    {tab==='schedule'&&<TodayLessons data={await loadLessonSummary({admin:false,id:me.id,teacher:me.teacherName},today())} showTeacher={false}/>}
    {tab==='schedule'&&<TrainerSchedule month={month} sessions={sessions.map(s=>({...s,coaching_students:s.coaching_students as unknown as {name:string;lesson_plan:string|null}|null}))} ownedIds={[...ownedIds]} teacherName={me.teacherName} attendance={attendance} closedIds={(scheduleClosures?.data??[]).map(r=>r.session_id)}/>}
    {tab==='curriculum'&&<TrainerCurriculum month={month} teacherName={me.teacherName} sessions={sessions.map(s=>({...s,coaching_students:s.coaching_students as unknown as {name:string}|null}))}/>}
    {tab==='metrics'&&<TrainerMetrics month={month} today={today()} teacherName={me.teacherName}/>}
    {tab==='students'&&<section className={styles.block}><h2>담당 학생 {owned.length}명</h2><ul className={styles.respList}>{owned.map(s=><li key={s.id} className={styles.resp}><div className={styles.respHead}>{s.photo_path&&photos.get(s.photo_path)&&<img className={styles.studentPhotoThumb} src={photos.get(s.photo_path)??''} alt=""/>}<Link className={styles.btn} href={`/trainer?tab=students&student=${s.id}`}>{s.name}</Link><span className={styles.meta}>{s.birth_year?`${s.birth_year}년생 · `:''}{s.gender==='female'?'여':'남'} · {s.contact??'연락처 미입력'}</span></div></li>)}</ul>
      {selected&&<article style={{marginTop:16,padding:16,border:'1px solid #eadde5',borderRadius:10}}>
        <h3>{selected.name} · {selected.status==='active'?'수강생':selected.status==='waitlist'?'대기생':selected.status}</h3>
        {selected.photo_path&&photos.get(selected.photo_path)&&<img src={photos.get(selected.photo_path)??''} alt={`${selected.name} 학생 사진`} style={{display:'block',width:'min(100%,420px)',maxHeight:520,objectFit:'contain',margin:'0 auto 20px',borderRadius:12}}/>}
        <p><Link className={styles.btn} href={`/lessons/students/${selected.id}`}>학생 카드·수업 일지</Link></p>
        <TrainerStudentPhotoManager key={selected.id} studentId={selected.id} photoUrl={selected.photo_path ? photos.get(selected.photo_path) ?? null : null}/>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:12}}>{[
          ['이름',selected.name],['연락처',selected.contact],['출생년도',selected.birth_year],['성별',selected.gender==='female'?'여성':'남성'],['학생 상태',selected.status],['수강 상품',plans[selected.lesson_plan??'']],['담임 선생님',selected.homeroom_teacher],['부담임 선생님',selected.assistant_teacher],['첫 시작일',selected.first_start_date],['학교',selected.school],['대학교',selected.university],['연기 레벨',selected.level],['이번 달 배정',sessions.filter(s=>s.student_id===selected.id&&s.lesson_date.startsWith(month)).length+'타임']
        ].map(([label,value])=><div key={String(label)} style={{border:'1px solid #eadde5',padding:10,borderRadius:8}}><small>{label}</small><br/><strong>{value||'미입력'}</strong></div>)}</div>
        <section style={{marginTop:20,borderTop:'1px solid #f0e3eb',paddingTop:14}}><h4>수업·출결 이력</h4>{!historyResult?.data?.length&&<p>배정된 수업이 없습니다.</p>}{(historyResult?.data??[]).map((s,index)=>{const a=historyById.get(s.id);return <div key={s.id} style={{padding:'8px 0',borderBottom:'1px solid #eee'}}><strong>{selected?.lesson_plan?.startsWith('pair_')&&a?.status==='absent'?'결석 1회':`${(historyResult?.data??[]).length-index}회차`} · {s.lesson_date} {s.start_time.slice(0,5)} · {s.teacher_name}</strong> · {a?(attendanceLabels[a.status]??a.status):'미기록'}{a?.reason&&<p>{a.reason}</p>}{s.teacher_name===me.teacherName&&<details><summary>수업 피드백</summary><form action={saveLessonFeedback} style={{display:'grid',gap:8}}><input type='hidden' name='sessionId' value={s.id}/><textarea name='body' defaultValue={feedbackById.get(s.id)?.body??''} maxLength={3000} rows={3} required/><label><input type='checkbox' name='published' defaultChecked={feedbackById.get(s.id)?.published??false}/> 학생에게 공개</label><button className={styles.btn}>피드백 저장</button></form></details>}</div>})}</section>
        <section style={{marginTop:20,borderTop:'1px solid #f0e3eb',paddingTop:14}}><h4>상담 내용 기록</h4>
          <form action={trainerSaveConsultation} style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))',gap:9,marginBottom:14}}>
            <input type="hidden" name="studentId" value={selected.id}/>
            <label>상담일<input className={styles.input} type="date" name="date" defaultValue={today()} required/></label>
            <label>시간<input className={styles.input} type="time" name="time"/></label>
            <label>다음 상담일<input className={styles.input} type="date" name="followUpDate"/></label>
            <label>다음 상담 시간<input className={styles.input} type="time" name="followUpTime"/></label>
            <label style={{gridColumn:'1 / -1'}}>상담 내용<textarea className={styles.input} name="note" maxLength={3000} rows={4} required/></label>
            <label style={{gridColumn:'1 / -1'}}>후속 조치<input className={styles.input} name="nextAction" maxLength={500}/></label>
            <button className={styles.btn} type="submit">상담 내용 저장</button>
          </form>
          {(consultationsResult?.data??[]).length===0?<p>내가 기록한 상담 내용이 없습니다.</p>:(consultationsResult?.data??[]).map(c=><article key={c.id} style={{padding:'10px 0',borderTop:'1px solid #eee'}}><strong>{c.consultation_date}{c.consultation_time?` ${c.consultation_time.slice(0,5)}`:''} · {c.teacher??'담당 미정'}</strong>{c.note&&<p style={{whiteSpace:'pre-wrap',margin:'6px 0'}}>{c.note}</p>}{c.next_action&&<small>후속 조치: {c.next_action}{c.follow_up_date?` (연락 예정 ${c.follow_up_date})`:''}</small>}</article>)}
        </section>
      </article>}
    </section>}
    {tab==='receipts'&&<section className={styles.block}><h2>{month} 담당 학생 수납</h2><p>2:1 납부 예정일은 학생별 첫 수업일과 매월 같은 날짜의 하루 전입니다. 연기가 필요하면 사유와 희망일을 제출해 대표/관리자의 승인을 받으세요.</p><div style={{overflowX:'auto'}}><table className={styles.table}><thead><tr><th>학생</th><th>배정 타임</th><th>다음 납부일</th><th>관리자 입력 납부일</th><th>수납 확인</th></tr></thead><tbody>
      {owned.filter(s=>['pair_once','pair_twice'].includes(s.lesson_plan)).sort((a,b)=>(effectiveDue(a)??'9999').localeCompare(effectiveDue(b)??'9999')||a.name.localeCompare(b.name,'ko')).map(s=><tr key={s.id}>
        <td>{s.name}</td><td>{sessions.filter(x=>x.student_id===s.id&&x.lesson_date.startsWith(month)).length}</td><td style={{color:effectiveDue(s)&&effectiveDue(s)!<today()?'#b42318':undefined,fontWeight:700}}>{effectiveDue(s)??'미등록'}</td><td>{registrations.get(s.id)?.paid_date??'미입력'}</td>
        <td>{registrations.get(s.id)?.trainer_checked_at?'확인 완료':<form action={trainerRecordTuition}><input type="hidden" name="studentId" value={s.id}/><input type="hidden" name="month" value={month}/><button className={styles.btn}>수납 확인</button></form>}</td>
      </tr>)}</tbody></table></div><h3>납부 연기 요청</h3>{owned.filter(s=>['pair_once','pair_twice'].includes(s.lesson_plan)).map(s=>{const reg=nextRegistrations.get(s.id);return <details key={s.id}><summary>{s.name} · {reg?.deferral_status==='pending'?'승인 대기':reg?.deferral_status==='approved'?'승인됨':reg?.deferral_status==='rejected'?'반려됨':'요청'}</summary>{reg?.deferral_status==='approved'?<p>승인일 {reg.deferral_requested_due_on} · {reg.deferral_reason}</p>:reg?.deferral_status==='pending'?<p>희망일 {reg.deferral_requested_due_on} · {reg.deferral_reason}</p>:<form action={trainerRequestMonthlyDeferral} style={{display:'grid',gap:6,maxWidth:420}}><input type='hidden' name='studentId' value={s.id}/><input type='hidden' name='month' value={nextMonth}/><label>희망 납부일<input className={styles.input} type='date' name='requestedDueOn' required/></label><label>연기 사유<textarea className={styles.input} name='reason' maxLength={500} rows={2} required/></label><button className={styles.btn}>승인 요청</button></form>}</details>})}<TrainerPrivateDeferrals students={owned}/></section>}
  </main>;
}
