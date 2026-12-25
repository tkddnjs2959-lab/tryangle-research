import ActionForm from '@/app/learning/ActionForm';
import { db } from '@/lib/supabase';
import { readAll } from '@/lib/read-all';
import Link from 'next/link';
import { tuitionUrgency } from '@/lib/tuition-urgency';
import { privatePaymentSchedule, privateEffectiveDue } from '@/lib/private-payment-schedule';
import PrivateDeferralForm, { type PrivateDeferral } from '@/app/learning/PrivateDeferralForm';
import ReceiptHistory from './ReceiptHistory';
import DueDateEditor from './DueDateEditor';
import PaymentEditor from './PaymentEditor';
import { savePackage } from '@/app/learning/actions';
import styles from '../../admin.module.css';

export default async function PrivateReceipts({month,canApprove=false,query='',status='all',plan='all',teacher='all',dueFrom='',dueTo=''}:{month:string;canApprove?:boolean;query?:string;status?:string;plan?:string;teacher?:string;dueFrom?:string;dueTo?:string}) {
  const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Seoul'}).format(new Date());
  const [studentsResult, packagesResult, sessionsResult, attendanceResult, deferralsResult, overridesResult] = await Promise.all([
    db().from('coaching_students').select('id,name,lesson_plan,monthly_tuition,first_start_date,homeroom_teacher').eq('status','active').in('lesson_plan',['one_lead','one_team']).order('name').limit(10000),
    readAll((a,b)=>db().from('lesson_packages').select('id,student_id,starts_on,paid_on,amount').order('starts_on').order('id').range(a,b)),
    readAll((a,b)=>db().from('lesson_sessions').select('id,student_id,lesson_date,start_time').order('lesson_date').order('id').range(a,b)),
    readAll((a,b)=>db().from('lesson_attendance').select('session_id,status,deduct').order('session_id').range(a,b)),
    db().from('private_tuition_deferrals').select('id,student_id,due_on,requested_due_on,reason,status').limit(10000),
    db().from('tuition_due_overrides').select('student_id,cycle_on,due_on').eq('kind','private').limit(10000),
  ]);
  if (studentsResult.error || packagesResult.error || sessionsResult.error || attendanceResult.error || deferralsResult.error || overridesResult.error) throw new Error('1:1 수납 자료를 불러오지 못했습니다.');
  const students=studentsResult.data ?? [];
  const packages=packagesResult.data ?? [];
  const sessions=sessionsResult.data ?? [];
  const soonUntil=new Date(new Date(today+'T12:00:00Z').getTime()+7*86400000).toISOString().slice(0,10);
  const attendanceDetails=new Map((attendanceResult.data ?? []).map(row=>[row.session_id,row]));
  const attendance=new Map((attendanceResult.data ?? []).map(row=>[row.session_id,row.status==='closure'?false:row.deduct]));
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
    const schedule=privatePaymentSchedule(student.first_start_date,ordered,studentSessions,attendanceDetails);
    const baseDue=schedule.cycle;
    const deferral=(deferralsResult.data??[]).find(r=>r.student_id===student.id&&(r.due_on===baseDue||r.due_on===schedule.legacyCycle)) as PrivateDeferral|undefined;
    const override=(overridesResult.data??[]).find(r=>r.student_id===student.id&&(r.cycle_on===baseDue||r.cycle_on===schedule.legacyCycle));
    const dueOn=privateEffectiveDue(baseDue,schedule.due,(overridesResult.data??[]).filter(r=>r.student_id===student.id),(deferralsResult.data??[]).filter(r=>r.student_id===student.id),schedule.legacyCycle);
    const urgency=dueOn===null?'unknown':dueOn<today?'overdue':dueOn<=soonUntil?'soon':'normal';
    return {student,purchased,used:cumulativeUsed,currentUsed,pending,remaining,nextLesson:upcoming[0]?.lesson_date??null,renewalLesson,awaitingDecision,dueOn,urgency,baseDue,deferral,projected:schedule.projected,overridden:!!override};
  }).sort((a,b)=>{
    const rank=(value:string)=>value==='overdue'?0:value==='soon'?1:value==='normal'?2:3;
    return rank(a.urgency)-rank(b.urgency)||(a.dueOn??'').localeCompare(b.dueOn??'')||a.student.name.localeCompare(b.student.name,'ko');
  });
  const validStatuses=['all','overdue','soon','payment','initial','pending','active','missing-date'];
  const selectedStatus=validStatuses.includes(status)?status:'all';
  const selectedPlan=['one_lead','one_team'].includes(plan)?plan:'all';
  const teachers=[...new Set(students.map(student=>student.homeroom_teacher).filter((name):name is string=>Boolean(name)))].sort((a,b)=>a.localeCompare(b,'ko'));
  const selectedTeacher=teachers.includes(teacher)?teacher:'all';
  const search=query.trim().slice(0,100).toLocaleLowerCase('ko-KR');
  const dateFilter=(value:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(value)?value:'';
  const from=dateFilter(dueFrom), to=dateFilter(dueTo);
  const filtered=rows.filter(row=>{
    const matchesStatus=selectedStatus==='all'
      ||(selectedStatus==='overdue'&&row.urgency==='overdue')
      ||(selectedStatus==='soon'&&row.urgency==='soon')
      ||(selectedStatus==='payment'&&row.purchased.length>0&&row.remaining<=0)
      ||(selectedStatus==='initial'&&!row.purchased.length)
      ||(selectedStatus==='pending'&&row.awaitingDecision)
      ||(selectedStatus==='active'&&row.purchased.length>0&&row.remaining>1)
      ||(selectedStatus==='missing-date'&&!row.dueOn);
    return (!search||row.student.name.toLocaleLowerCase('ko-KR').includes(search))
      &&(selectedPlan==='all'||row.student.lesson_plan===selectedPlan)
      &&(selectedTeacher==='all'||row.student.homeroom_teacher===selectedTeacher)
      &&matchesStatus&&(!from||Boolean(row.dueOn&&row.dueOn>=from))&&(!to||Boolean(row.dueOn&&row.dueOn<=to));
  });
  const received=packages.filter(row=>row.paid_on.startsWith(month)).reduce((sum,row)=>sum+Number(row.amount),0);
  return <section className={styles.block}>
    <h2 className={styles.blockTitle}>1:1 · 4회 결제 관리</h2>
    <p>현재 4회 수강권의 네 번째 차감 수업일을 다음 납부일로 계산합니다. 미입력 수업은 예정 기준이며 휴강과 미차감 수업은 제외합니다. 4회 수강권 사용 횟수는 출결 기록으로 집계합니다.</p>
    <div className={styles.metrics}>
      <div>이번 달 실제 입금<strong>{received.toLocaleString('ko-KR')}원</strong></div>
      <div>기한 초과<strong>{rows.filter(row=>row.urgency==='overdue').length}명</strong></div>
      <div>7일 이내 납부<strong>{rows.filter(row=>row.urgency==='soon').length}명</strong></div>
      <div>결제 준비 · 잔여 1회<strong>{rows.filter(row=>row.purchased.length>0&&row.remaining===1).length}명</strong></div>
      <div>결제 필요 · 잔여 0회 이하<strong>{rows.filter(row=>row.purchased.length>0&&row.remaining<=0).length}명</strong></div>
      <div>초기 결제 등록 필요<strong>{rows.filter(row=>!row.purchased.length).length}명</strong></div>
    </div>
    <form className={styles.receiptFilters} method="get" action="/admin/operations/receipts">
      <input type="hidden" name="tab" value="one"/>
      <input type="hidden" name="month" value={month}/>
      <label>학생 검색<input type="search" name="q" maxLength={100} placeholder="학생 이름" defaultValue={query}/></label>
      <label>상태<select name="status" defaultValue={selectedStatus}>
        <option value="all">전체</option><option value="overdue">기한 초과</option><option value="soon">7일 이내</option>
        <option value="payment">결제 필요 · 잔여 0회</option><option value="initial">초기 결제 미등록</option>
        <option value="pending">차감 결정 대기</option><option value="active">이용 중 · 잔여 2회 이상</option><option value="missing-date">첫 수업일 미등록</option>
      </select></label>
      <label>수강 구분<select name="plan" defaultValue={selectedPlan}><option value="all">전체</option><option value="one_lead">1:1 대표</option><option value="one_team">1:1 소속</option></select></label>
      <label>담당 선생님<select name="teacher" defaultValue={selectedTeacher}><option value="all">전체</option>{teachers.map(name=><option key={name} value={name}>{name}</option>)}</select></label>
      <label>납부 예정일 시작<input type="date" name="dueFrom" defaultValue={from}/></label>
      <label>납부 예정일 종료<input type="date" name="dueTo" defaultValue={to}/></label>
      <button className={styles.btn} type="submit">적용</button>
      <Link href={`/admin/operations/receipts?month=${month}&tab=one`}>초기화</Link>
      <span>{filtered.length}명 / 전체 {rows.length}명</span>
    </form>
    {!filtered.length&&<p>조건에 맞는 학생이 없습니다.</p>}
    {filtered.map(({student,purchased,used,currentUsed,pending,remaining,nextLesson,renewalLesson,awaitingDecision,dueOn,urgency,baseDue,deferral,overridden,projected})=><details key={student.id} style={{padding:12,borderBottom:'1px solid #eadde5',background:tuitionUrgency(dueOn,today)?.background,color:tuitionUrgency(dueOn,today)?.color}}>
      <summary><strong>{student.name}</strong> · <strong style={{color:urgency==='overdue'?'#b42318':urgency==='soon'?'#9a6700':undefined}}>{dueOn?('납부 예정 '+dueOn+(projected?' · 4회차 예정 기준':'')):'4회차 일정 미확인'}{urgency==='overdue'?' · 기한 초과':urgency==='soon'?' · 7일 이내':''}</strong> · {!purchased.length?'초기 결제 등록 필요':remaining<=0?'결제 필요':remaining===1?'다음 결제 준비':'이용 중'} · {purchased.length?`총 ${used}회차 완료 · 이번 권 ${currentUsed}/4회 · 잔여 ${remaining}회`:'잔여 —'}</summary>
      <p>4회차 기준 납부일 · 첫 수업일 {student.first_start_date??'미등록'} · 차감 결정 대기 {pending}건 · 다음 배정 수업 {nextLesson ?? '없음'}</p>
      <DueDateEditor studentId={student.id} kind="private" cycleOn={baseDue} dueOn={dueOn} overridden={overridden} canEdit={canApprove}/>
      <PrivateDeferralForm studentId={student.id} dueOn={baseDue} record={deferral} canApprove={canApprove}/>
      <ActionForm resetOnSuccess action={savePackage} className={styles.receiptFilters}>
        <input type="hidden" name="studentId" value={student.id}/>
        <label>이번 결제분 시작일<input type="date" name="startsOn" required/></label>
        <label>실제 결제일<input type="date" name="paidOn" defaultValue={today} max={today} required/></label>
        <label>4회 결제 금액<input type="number" name="amount" min={0} defaultValue={student.monthly_tuition ?? ''} required/></label>
        <button className={styles.btn}>결제 등록</button>
      </ActionForm>
      <div>결제 기록 {purchased.length?purchased.map(row=><div key={row.id}><p>{row.paid_on} · {Number(row.amount).toLocaleString('ko-KR')}원 · 시작 {row.starts_on}</p>{canApprove&&<PaymentEditor id={row.id} kind="private" paidOn={row.paid_on} startsOn={row.starts_on} amount={Number(row.amount)}/>}</div>):'없음'}</div>
    </details>)}
    <ReceiptHistory month={month} kind="private" canEdit={canApprove}/>
  </section>;
}
