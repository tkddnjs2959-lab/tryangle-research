import { db } from '@/lib/supabase';
import { savePackage } from '@/app/learning/actions';
import styles from '../../admin.module.css';

export default async function PrivateReceipts({month}:{month:string}) {
  const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Seoul'}).format(new Date());
  const [studentsResult, packagesResult, sessionsResult, attendanceResult] = await Promise.all([
    db().from('coaching_students').select('id,name,lesson_plan,monthly_tuition').eq('status','active').in('lesson_plan',['one_lead','one_team']).order('name').limit(10000),
    db().from('lesson_packages').select('id,student_id,starts_on,paid_on,amount').order('starts_on').limit(10000),
    db().from('lesson_sessions').select('id,student_id,lesson_date,start_time').order('lesson_date').limit(10000),
    db().from('lesson_attendance').select('session_id,deduct').limit(10000),
  ]);
  if (studentsResult.error || packagesResult.error || sessionsResult.error || attendanceResult.error) throw new Error('1:1 수납 자료를 불러오지 못했습니다.');
  const students=studentsResult.data ?? [];
  const packages=packagesResult.data ?? [];
  const sessions=sessionsResult.data ?? [];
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
    return {student,purchased,used:cumulativeUsed,currentUsed,pending,remaining,nextLesson:upcoming[0]?.lesson_date??null,renewalLesson,awaitingDecision};
  }).sort((a,b)=>(a.purchased.length?a.remaining:-1)-(b.purchased.length?b.remaining:-1)||a.student.name.localeCompare(b.student.name,'ko'));
  const received=packages.filter(row=>row.paid_on.startsWith(month)).reduce((sum,row)=>sum+Number(row.amount),0);
  return <section className={styles.block}>
    <h2 className={styles.blockTitle}>1:1 · 4회 결제 관리</h2>
    <p>출석한 회차와 관리자가 차감을 확정한 회차만 사용 횟수에 반영합니다. 차감 결정 대기는 별도로 표시합니다.</p>
    <div className={styles.metrics}>
      <div>이번 달 실제 입금<strong>{received.toLocaleString('ko-KR')}원</strong></div>
      <div>결제 준비 · 잔여 1회<strong>{rows.filter(row=>row.purchased.length>0&&row.remaining===1).length}명</strong></div>
      <div>결제 필요 · 잔여 0회 이하<strong>{rows.filter(row=>row.purchased.length>0&&row.remaining<=0).length}명</strong></div>
      <div>초기 결제 등록 필요<strong>{rows.filter(row=>!row.purchased.length).length}명</strong></div>
    </div>
    {rows.map(({student,purchased,used,currentUsed,pending,remaining,nextLesson,renewalLesson,awaitingDecision})=><details key={student.id} open={!purchased.length||remaining<=1||awaitingDecision} style={{padding:12,borderBottom:'1px solid #eadde5'}}>
      <summary><strong>{student.name}</strong> · {!purchased.length?'초기 결제 등록 필요':remaining<=0?'결제 필요':remaining===1?'다음 결제 준비':'이용 중'} · {purchased.length?`총 ${used}회차 완료 · 이번 권 ${currentUsed}/4회 · 잔여 ${remaining}회`:'잔여 —'}</summary>
      <p>차감 결정 대기 {pending}건 · 다음 배정 수업 {nextLesson ?? '없음'}{renewalLesson?` · 결제 예정 기준 수업 ${renewalLesson}`:''}</p>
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
