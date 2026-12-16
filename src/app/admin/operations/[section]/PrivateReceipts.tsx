import { db } from '@/lib/supabase';
import { savePackage } from '@/app/learning/actions';
import styles from '../../admin.module.css';

function shiftMonthDate(anchor:string, offset:number, dayOffset=0) {
  const [year,month,day]=anchor.split('-').map(Number);
  const target=new Date(Date.UTC(year,month-1+offset,1));
  const lastDay=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();
  target.setUTCDate(Math.min(day,lastDay)+dayOffset);
  return target.toISOString().slice(0,10);
}
function nextPrivateDue(first:string|null, latestStart:string|undefined) {
  if(!first)return null;
  const [year,month]=first.split('-').map(Number);
  const [latestYear,latestMonth]=(latestStart??first).split('-').map(Number);
  const cycle=latestStart?Math.max(1,(latestYear-year)*12+latestMonth-month+1):0;
  return shiftMonthDate(first,cycle,-1);
}

export default async function PrivateReceipts({month}:{month:string}) {
  const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Seoul'}).format(new Date());
  const [studentsResult, packagesResult, sessionsResult, attendanceResult] = await Promise.all([
    db().from('coaching_students').select('id,name,lesson_plan,monthly_tuition,first_start_date').eq('status','active').in('lesson_plan',['one_lead','one_team']).order('name').limit(10000),
    db().from('lesson_packages').select('id,student_id,starts_on,paid_on,amount').order('starts_on').limit(10000),
    db().from('lesson_sessions').select('id,student_id,lesson_date,start_time').order('lesson_date').limit(10000),
    db().from('lesson_attendance').select('session_id,deduct').limit(10000),
  ]);
  if (studentsResult.error || packagesResult.error || sessionsResult.error || attendanceResult.error) throw new Error('1:1 수납 자료를 불러오지 못했습니다.');
  const students=studentsResult.data ?? [];
  const packages=packagesResult.data ?? [];
  const sessions=sessionsResult.data ?? [];
  const soonUntil=new Date(new Date(today+'T12:00:00Z').getTime()+7*86400000).toISOString().slice(0,10);
  const attendance=new Map((attendanceResult.data ?? []).map(row=>[row.session_id,row.deduct]));
  const rows=students.map(student=>{
    const purchased=packages.filter(row=>row.student_id===student.id);
    const ordered=[...purchased].sort((a,b)=>a.starts_on.localeCompare(b.starts_on));
    const studentSessions=sessions.filter(row=>row.student_id===student.id);
    let cumulativeUsed=0;
    let currentPackage:typeof purchased[number]|undefined;
    let currentUsed=0;
    for(let index=0;index<ordered.length;index++){
      const pack=ordered[index];
      const next=ordered[index+1]?.starts_on;
      const usedInPack=studentSessions.filter(row=>row.lesson_date>=pack.starts_on&&(!next||row.lesson_date<next)&&attendance.get(row.id)===true).length;
      cumulativeUsed+=usedInPack;
      if(!currentPackage&&(usedInPack<4||index===ordered.length-1)){currentPackage=pack;currentUsed=usedInPack;}
    }
    const packStart=currentPackage?.starts_on;
    const packEnd=packStart?ordered.find(item=>item.starts_on>packStart)?.starts_on:null;
    const remaining=currentPackage?Math.max(0,4-currentUsed):0;
    const packSessions=studentSessions.filter(row=>packStart&&row.lesson_date>=packStart&&(!packEnd||row.lesson_date<packEnd));
    const pending=packSessions.filter(row=>attendance.has(row.id)&&attendance.get(row.id)===null).length;
    const upcoming=packSessions.filter(row=>row.lesson_date>=today&&!attendance.has(row.id));
    const awaitingDecision=pending>0;
    const renewalLesson=remaining===1?upcoming[0]?.lesson_date??null:upcoming[Math.max(remaining-1,0)]?.lesson_date??null;
    const dueOn=nextPrivateDue(student.first_start_date,ordered.at(-1)?.starts_on);
    const urgency=dueOn===null?'unknown':dueOn<today?'overdue':dueOn<=soonUntil?'soon':'normal';
    return {student,purchased,used:cumulativeUsed,currentUsed,pending,remaining,nextLesson:upcoming[0]?.lesson_date??null,renewalLesson,awaitingDecision,dueOn,urgency};
  }).sort((a,b)=>{
    const rank=(value:string)=>value==='overdue'?0:value==='soon'?1:value==='normal'?2:3;
    return rank(a.urgency)-rank(b.urgency)||(a.dueOn??'').localeCompare(b.dueOn??'')||a.student.name.localeCompare(b.student.name,'ko');
  });
  const received=packages.filter(row=>row.paid_on.startsWith(month)).reduce((sum,row)=>sum+Number(row.amount),0);
  return <section className={styles.block}>
    <h2 className={styles.blockTitle}>1:1 · 4회 결제 관리</h2>
    <p>첫 수업일의 매월 같은 날짜를 기준으로 하루 전을 납부 예정일로 계산합니다. 4회 수강권 사용 횟수는 출결 기록으로 집계합니다.</p>
    <div className={styles.metrics}>
      <div>이번 달 실제 입금<strong>{received.toLocaleString('ko-KR')}원</strong></div>
      <div>기한 초과<strong>{rows.filter(row=>row.urgency==='overdue').length}명</strong></div>
      <div>7일 이내 납부<strong>{rows.filter(row=>row.urgency==='soon').length}명</strong></div>
      <div>결제 준비 · 잔여 1회<strong>{rows.filter(row=>row.purchased.length>0&&row.remaining===1).length}명</strong></div>
      <div>결제 필요 · 잔여 0회 이하<strong>{rows.filter(row=>row.purchased.length>0&&row.remaining<=0).length}명</strong></div>
      <div>초기 결제 등록 필요<strong>{rows.filter(row=>!row.purchased.length).length}명</strong></div>
    </div>
    {rows.map(({student,purchased,used,currentUsed,pending,remaining,nextLesson,renewalLesson,awaitingDecision,dueOn,urgency})=><details key={student.id} open={urgency==='overdue'||urgency==='soon'||!purchased.length||remaining<=1||awaitingDecision} style={{padding:12,borderBottom:'1px solid #eadde5',background:urgency==='overdue'?'#fff0f0':urgency==='soon'?'#fff8e8':undefined,color:urgency==='overdue'?'#a61b1b':undefined}}>
      <summary><strong>{student.name}</strong> · <strong style={{color:urgency==='overdue'?'#b42318':urgency==='soon'?'#9a6700':undefined}}>{dueOn?('납부 예정 '+dueOn):'첫 수업일 미등록'}{urgency==='overdue'?' · 기한 초과':urgency==='soon'?' · 7일 이내':''}</strong> · {!purchased.length?'초기 결제 등록 필요':remaining<=0?'결제 필요':remaining===1?'다음 결제 준비':'이용 중'} · {purchased.length?`총 ${used}회차 완료 · 이번 권 ${currentUsed}/4회 · 잔여 ${remaining}회`:'잔여 —'}</summary>
      <p>첫 수업일 {student.first_start_date??'미등록'} · 차감 결정 대기 {pending}건 · 다음 배정 수업 {nextLesson ?? '없음'}</p>
      <form action={savePackage} className={styles.receiptFilters}>
        <input type="hidden" name="studentId" value={student.id}/>
        <label>이번 결제분 시작일<input type="date" name="startsOn" required/></label>
        <label>실제 결제일<input type="date" name="paidOn" defaultValue={today} max={today} required/></label>
        <label>4회 결제 금액<input type="number" name="amount" min={0} defaultValue={student.monthly_tuition ?? ''} required/></label>
        <button className={styles.btn}>결제 등록</button>
      </form>
      <p>결제 기록: {purchased.length?purchased.map(row=>`${row.paid_on} ${Number(row.amount).toLocaleString('ko-KR')}원 (시작 ${row.starts_on})`).join(' · '):'없음'}</p>
    </details>)}
  </section>;
}
