import { db } from '@/lib/supabase';
import { recurringTuitionDue, pairAnchors } from '@/lib/tuition-recurring';
import { monthlyDueForMonth } from '@/lib/monthly-tuition';
import Link from 'next/link';
import ReceiptHistory from './ReceiptHistory';
import DueDateEditor from './DueDateEditor';
import ActionForm from '@/app/learning/ActionForm';
import { approveMonthlyDeferralDirect, decideMonthlyDeferral, recordTuition } from './tuition-actions';
import styles from '../../admin.module.css';

const plans: Record<string,string> = {one_lead:'1:1 대표',one_team:'1:1 소속',pair_once:'2:1 주 1회',pair_twice:'2:1 주 2회'};
type Student = { id:string; name:string; status:string; lesson_plan:string|null; homeroom_teacher:string|null; monthly_tuition:number|null; first_start_date:string|null };
type Registration = { id:string; student_id:string; service_month:string; paid_date:string|null; lesson_plan:string|null; teacher:string|null; tuition:number|null; deferral_requested_due_on:string|null; deferral_reason:string|null; deferral_status:string|null };
type Session = { student_id:string; lesson_date:string; teacher_name:string; tuition_amount:number|null; tuition_session_count:number|null };

export default async function MonthlyManagement({month, section, query='', status='all', plan='all', teacher='all', dueFrom='', dueTo='', canApprove=false}: {month:string; section:'receipts'|'closing'; query?:string; status?:string; plan?:string; teacher?:string; dueFrom?:string; dueTo?:string; canApprove?:boolean}) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const year=Number(month.slice(0,4));
  const end = new Date(Date.UTC(year+1,0,1)).toISOString().slice(0,10);
  const from = new Date(Date.UTC(year-1,11,1)).toISOString().slice(0,10);
  const recurrenceEnd=new Date(Date.UTC(year,Number(month.slice(5))+13,1)).toISOString().slice(0,10);
  const dueMonths=Array.from({length:13},(_,i)=>new Date(Date.UTC(year,Number(month.slice(5))-1+i,1)).toISOString().slice(0,7));
  const [studentsResult, registrationsResult, sessionsResult, overridesResult] = await Promise.all([
    db().from('coaching_students').select('id,name,status,lesson_plan,homeroom_teacher,monthly_tuition,first_start_date').order('name').limit(10000),
    db().from('coaching_monthly_registrations').select('id,student_id,service_month,paid_date,lesson_plan,teacher,tuition,deferral_requested_due_on,deferral_reason,deferral_status').lt('service_month',recurrenceEnd).limit(10000),
    db().from('lesson_sessions').select('student_id,lesson_date,teacher_name,tuition_amount,tuition_session_count').gte('lesson_date',from).lt('lesson_date',end).limit(10000),
    db().from('tuition_due_overrides').select('student_id,cycle_on,due_on').eq('kind','pair').lt('cycle_on',recurrenceEnd).limit(10000),
  ]);
  if (overridesResult.error) throw new Error('납부 예정일 설정을 불러오지 못했습니다.');
  const overrides=overridesResult.data??[];
  if (studentsResult.error || registrationsResult.error || sessionsResult.error) throw new Error('월별 관리 정보를 불러오지 못했습니다.');
  const students = (studentsResult.data ?? []) as Student[];
  const missingIds=students.filter(s=>!s.first_start_date&&['pair_once','pair_twice'].includes(s.lesson_plan??'')).map(s=>s.id);
  const fallback=missingIds.length?await db().from('coaching_first_lesson_dates').select('student_id,first_lesson_date').in('student_id',missingIds).limit(10000):null;
  if(fallback?.error)throw new Error('첫 수업일을 조회하지 못했습니다.');
  const starts=new Map((fallback?.data??[]).map(r=>[r.student_id,r.first_lesson_date]));
  const registrations = (registrationsResult.data ?? []) as Registration[];
  const sessions = (sessionsResult.data ?? []) as Session[];
  const monthSessions = sessions.filter(s => s.lesson_date.startsWith(month));
  const registration = (id:string, m:string) => registrations.find(r => r.student_id === id && r.service_month.slice(0,7) === m);
  const activeIds = new Set(monthSessions.map(s => s.student_id));
  const monthRegs = registrations.filter(r => r.service_month.startsWith(month));
  const rows = students.filter(s => (section !== 'receipts' || ['pair_once','pair_twice'].includes(s.lesson_plan??'')) && ((section==='receipts' && s.status==='active') || activeIds.has(s.id) || monthRegs.some(r => r.student_id === s.id))).map(student => {
    const reg=registration(student.id,month);
    const count=monthSessions.filter(x => x.student_id === student.id).length;
    const tuition=reg?.tuition ?? student.monthly_tuition;
    const rowTeacher=reg?.teacher ?? student.homeroom_teacher ?? '미배정';
    const rowPlan=reg?.lesson_plan ?? student.lesson_plan ?? '';
    const rowStatus=reg?.paid_date ? 'paid' : tuition == null ? 'unset' : 'unpaid';
    const first=student.first_start_date??starts.get(student.id);
    const anchors=pairAnchors(overrides.filter(r=>r.student_id===student.id),registrations.filter(r=>r.student_id===student.id));
    const currentDueOn=recurringTuitionDue(month+'-01',monthlyDueForMonth(first,month),anchors);
    const currentExpired=Boolean(currentDueOn&&currentDueOn<today);
    const candidateMonths=currentExpired?dueMonths.slice(1):dueMonths;
    const dueMonth=candidateMonths.find(m=>!first||m>=first.slice(0,7))??null;

    const dueOn=dueMonth?recurringTuitionDue(dueMonth+'-01',monthlyDueForMonth(first,dueMonth),anchors):null;
    const overdueCurrent=rowStatus==='unpaid'&&currentExpired;
    return {student,reg,count,tuition,rowTeacher,rowPlan,rowStatus,dueOn,dueMonth,overdueCurrent};
  });
  const validStatuses=['all','unpaid','paid','unset','no-session'];
  const selectedStatus=validStatuses.includes(status) ? status : 'all';
  const selectedPlan=plan==='all'||Object.hasOwn(plans,plan) ? plan : 'all';
  const safeQuery=query.trim().slice(0,100).toLocaleLowerCase('ko-KR');
  const teacherOptions=[...new Set(rows.map(row=>row.rowTeacher))].sort((a,b)=>a.localeCompare(b,'ko'));
  const validDateFilter=(value:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(value);
  const safeDueFrom=validDateFilter(dueFrom)?dueFrom:'';
  const safeDueTo=validDateFilter(dueTo)?dueTo:'';
  const filteredRows=rows.filter(row=>
    (!safeQuery||row.student.name.toLocaleLowerCase('ko-KR').includes(safeQuery)) &&
    (selectedStatus==='all'||(selectedStatus==='no-session'?row.count===0:row.rowStatus===selectedStatus)) &&
    (selectedPlan==='all'||row.rowPlan===selectedPlan) &&
    (teacher==='all'||row.rowTeacher===teacher) &&
    (!safeDueFrom||Boolean(row.dueOn&&row.dueOn>=safeDueFrom)) && (!safeDueTo||Boolean(row.dueOn&&row.dueOn<=safeDueTo))
  ).sort((a,b)=>{
    return (a.dueOn??'9999').localeCompare(b.dueOn??'9999')||a.student.name.localeCompare(b.student.name,'ko');
  });
  const billing=rows.reduce((sum,row)=>sum+(row.tuition??0),0);
  const received=rows.reduce((sum,row)=>sum+(row.reg?.paid_date?row.tuition??0:0),0);
  const outstanding=rows.reduce((sum,row)=>sum+(row.rowStatus==='unpaid'?row.tuition??0:0),0);
  const unpaidCount=rows.filter(row=>row.rowStatus==='unpaid').length;
  const unsetCount=rows.filter(row=>row.rowStatus==='unset').length;
  const last = new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-2,1)).toISOString().slice(0,7);
  const previous = new Set(sessions.filter(s => s.lesson_date.startsWith(last)).map(s => s.student_id));
  const retained = [...previous].filter(id => Boolean(registration(id,month)?.paid_date)).length;
  const paid = registrations.filter(r => r.paid_date);
  const average = (ids:string[], teacher?:string) => ids.length ? (ids.reduce((sum,id) => sum + paid.filter(r => r.student_id === id && (!teacher || r.teacher === teacher)).length,0)/ids.length).toFixed(1) : '0.0';
  const months = Array.from({length:12},(_,i) => new Date(Date.UTC(year,i,1)).toISOString().slice(0,7));

  const totals = months.map(m => sessions.filter(s => s.lesson_date.startsWith(m)).reduce((sum, s) => {
    const student = students.find(x => x.id === s.student_id);
    const amount = s.tuition_amount ?? student?.monthly_tuition;
    const count = s.tuition_session_count ?? (student?.lesson_plan === 'pair_twice' ? 8 : student?.lesson_plan ? 4 : null);
    const value = amount != null && count ? amount / count : 0;
    return s.lesson_date < today
      ? { confirmed: sum.confirmed + value, estimated: sum.estimated }
      : { confirmed: sum.confirmed, estimated: sum.estimated + value };
  }, { confirmed: 0, estimated: 0 }));
  const selected = totals[months.indexOf(month)] ?? { confirmed: 0, estimated: 0 };
  const teacherRevenue = ['이주아 T','김유리 T'].map(teacher => ({teacher, total:monthSessions.filter(row => row.teacher_name===teacher).reduce((sum,row) => { const student=students.find(x=>x.id===row.student_id); const amount=row.tuition_amount??student?.monthly_tuition; const count=row.tuition_session_count??(student?.lesson_plan==='pair_twice'?8:student?.lesson_plan?4:null); return sum+(amount!=null&&count?Number(amount)/count:0); },0)}));
  const max = Math.max(...totals.map(total => total.confirmed + total.estimated),1);
  
  const urgencyFor=(dueOn:string|null,_status:string)=>{
    if(!dueOn)return null;
    const days=Math.round((Date.parse(dueOn)-Date.parse(today))/86400000);
    if(!Number.isFinite(days))return null;
    if(days<0)return {level:'overdue' as const,label:`${-days}일 지남`,bg:'#fee2e2',color:'#991b1b',badge:'#fecaca'};
    if(days===0)return {level:'today' as const,label:'오늘 납부',bg:'#ffedd5',color:'#9a3412',badge:'#fed7aa'};
    if(days<=3)return {level:'soon' as const,label:`D-${days}`,bg:'#fff1df',color:'#9a3412',badge:'#ffddb0'};
    if(days<=7)return {level:'week' as const,label:`D-${days}`,bg:'#fef9c3',color:'#854d0e',badge:'#fef08a'};
    return {level:"later" as const,label:"D-"+days,color:"#6b583a",badge:"#f5ead5"};
  };
  if (section === 'receipts') return <section className={styles.block}>
    <h2 className={styles.blockTitle}>2:1 월별 수납 관리</h2>
    <p>2:1은 월별 정액입니다. 수업·출결 횟수와 관계없이 월 수강료를 청구합니다. <Link href={`/admin/operations/receipts?month=${month}&tab=one`}>1:1 결제 관리</Link></p>
    <p className={styles.blockHint}>2:1 월 수강료는 학생별 첫 수업일과 매월 같은 날짜에 납부합니다. 해당 날짜가 없는 달은 월말을 기준으로 계산합니다. 트레이너의 납부 연기는 대표/관리자 승인 후 반영됩니다.</p>
    <div className={styles.metrics}>
      <div>청구 합계<strong>{billing.toLocaleString('ko-KR')}원</strong></div>
      <div>입금 합계<strong>{received.toLocaleString('ko-KR')}원</strong></div>
      <div>미수 합계 · 미납 {unpaidCount}명<strong className={styles.danger}>{outstanding.toLocaleString('ko-KR')}원</strong></div>
      <div>청구액 미설정<strong>{unsetCount}명</strong></div>
    </div>
    <form className={styles.receiptFilters} method="get" action="/admin/operations/receipts">
      <input type="hidden" name="tab" value="pair"/>
      <input type="hidden" name="month" value={month}/>
      <label>학생 검색<input type="search" name="q" maxLength={100} placeholder="학생 이름" defaultValue={query}/></label>
      <label>상태<select name="status" defaultValue={selectedStatus}><option value="all">전체</option><option value="unpaid">미납</option><option value="paid">납부 완료</option><option value="unset">청구액 미설정</option><option value="no-session">수업 배정 없음</option></select></label>
      <label>수강 구분<select name="plan" defaultValue={selectedPlan}><option value="all">전체</option>{Object.entries(plans).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label>담임<select name="teacher" defaultValue={teacher}><option value="all">전체</option>{teacherOptions.map(name=><option key={name} value={name}>{name}</option>)}</select></label>
      <label>납부 예정일 시작<input type="date" name="dueFrom" defaultValue={safeDueFrom}/></label>
      <label>납부 예정일 종료<input type="date" name="dueTo" defaultValue={safeDueTo}/></label>
      <button className={styles.btn} type="submit">적용</button><span>{filteredRows.length}명 / 전체 {rows.length}명</span>
    </form>
    <p className={styles.blockHint}>선택 월 기준일을 우선 표시하며, 해당 날짜가 지난 경우 다음 달 예정일을 표시합니다.</p>
    <div aria-label="납부 예정일 색상 안내" style={{display:'flex',flexWrap:'wrap',gap:8,margin:'12px 0'}}>
      {[['기한 지남','#fee2e2','#991b1b'],['오늘','#ffedd5','#9a3412'],['3일 이내','#fff1df','#9a3412'],['7일 이내','#fff8e8','#854d0e'],['8일 이후','#fffdf5','#6b583a']].map(([label,bg,color])=><span key={label} style={{background:bg,color,borderRadius:999,padding:'5px 10px',fontSize:12,fontWeight:700}}>{label}</span>)}
    </div>
    <div className={styles.receiptTableWrap}><table className={styles.table}><thead><tr><th>학생</th><th>수강 구분</th><th>담임</th><th>청구액</th><th>배정</th><th>다음 납부 예정일</th><th>미수</th><th>실제 납부일</th><th>연기 요청·처리</th><th>상태</th></tr></thead><tbody>
      {filteredRows.map(({student:s,reg,count,tuition,rowTeacher,rowPlan,rowStatus,dueOn,dueMonth,overdueCurrent})=>{const deferralMonth=dueMonths.find(m=>(!dueMonth||m>=dueMonth)&&!registration(s.id,m)?.paid_date)??null; const deferralReg=deferralMonth?registration(s.id,deferralMonth):undefined; const due=rowStatus==='unpaid'?tuition??0:0; const urgency=overdueCurrent?{level:'overdue' as const,label:'기한 지남',color:'#991b1b',badge:'#fecaca'}:urgencyFor(dueOn,rowStatus); const label=rowStatus==='paid'?'납부 완료':rowStatus==='unset'?'청구액 미설정':'미납'; return <tr key={s.id} style={{backgroundColor:urgency?(urgency.level==='overdue'?'#fff0f0':urgency.level==='today'?'#ffedd5':urgency.level==='soon'?'#fff1df':urgency.level==='week'?'#fff8e8':'#fffdf5'):undefined,color:urgency?.color}} className={urgency?({overdue:styles.pairDueOverdue,today:styles.pairDueToday,soon:styles.pairDueSoon,week:styles.pairDueWeek,later:undefined,unknown:undefined}[urgency.level]):undefined}>
        <td style={{backgroundColor:urgency?(urgency.level==="overdue"?"#fff0f0":urgency.level==="today"?"#ffedd5":urgency.level==="soon"?"#fff1df":urgency.level==="week"?"#fff8e8":"#fffdf5"):undefined}}><strong>{s.name}</strong><small className={styles.receiptMeta}>{registration(s.id,last)?.paid_date?'재등록':registrations.some(r=>r.student_id===s.id&&r.paid_date&&r.service_month<month+'-01')?'복귀':''}</small></td>
        <td style={{backgroundColor:urgency?(urgency.level==="overdue"?"#fff0f0":urgency.level==="today"?"#ffedd5":urgency.level==="soon"?"#fff1df":urgency.level==="week"?"#fff8e8":"#fffdf5"):undefined}}>{plans[rowPlan]??'미설정'}</td><td style={{backgroundColor:urgency?(urgency.level==="overdue"?"#fff0f0":urgency.level==="today"?"#ffedd5":urgency.level==="soon"?"#fff1df":urgency.level==="week"?"#fff8e8":"#fffdf5"):undefined}}>{rowTeacher}</td><td style={{backgroundColor:urgency?(urgency.level==="overdue"?"#fff0f0":urgency.level==="today"?"#ffedd5":urgency.level==="soon"?"#fff1df":urgency.level==="week"?"#fff8e8":"#fffdf5"):undefined}}>{tuition?.toLocaleString('ko-KR')??'미설정'}</td><td style={{backgroundColor:urgency?(urgency.level==="overdue"?"#fff0f0":urgency.level==="today"?"#ffedd5":urgency.level==="soon"?"#fff1df":urgency.level==="week"?"#fff8e8":"#fffdf5"):undefined}}>{count}타임</td>
        <td style={{backgroundColor:urgency?(urgency.level==="overdue"?"#fff0f0":urgency.level==="today"?"#ffedd5":urgency.level==="soon"?"#fff1df":urgency.level==="week"?"#fff8e8":"#fffdf5"):undefined}}><DueDateEditor studentId={s.id} kind="pair" cycleOn={dueMonth?dueMonth+'-01':null} dueOn={dueOn} overridden={!!dueMonth&&overrides.some(r=>r.student_id===s.id&&r.cycle_on===dueMonth+'-01')} canEdit={canApprove}/>{dueMonth&&<small className={overdueCurrent?styles.danger:styles.receiptMeta}>{overdueCurrent?'이번 달 기한 지남 · 다음 납부 예정':dueMonth+' 수납분'}</small>}{urgency&&<small style={{display:'inline-block',marginTop:5,padding:'3px 8px',borderRadius:999,background:urgency.badge,color:urgency.color,fontWeight:700}}>{urgency.label}</small>}</td>
        <td style={{backgroundColor:urgency?(urgency.level==="overdue"?"#fff0f0":urgency.level==="today"?"#ffedd5":urgency.level==="soon"?"#fff1df":urgency.level==="week"?"#fff8e8":"#fffdf5"):undefined}} className={due?styles.danger:undefined}>{due?due.toLocaleString('ko-KR')+'원':'—'}</td>
        <td style={{backgroundColor:urgency?(urgency.level==="overdue"?"#fff0f0":urgency.level==="today"?"#ffedd5":urgency.level==="soon"?"#fff1df":urgency.level==="week"?"#fff8e8":"#fffdf5"):undefined}}><form action={recordTuition} className={styles.receiptDateForm}><input type="hidden" name="studentId" value={s.id}/><input type="hidden" name="month" value={month}/><input aria-label={s.name+' 납부일'} type="date" name="paidDate" defaultValue={reg?.paid_date??''}/><button type="submit">저장</button></form></td>
        <td style={{backgroundColor:urgency?(urgency.level==="overdue"?"#fff0f0":urgency.level==="today"?"#ffedd5":urgency.level==="soon"?"#fff1df":urgency.level==="week"?"#fff8e8":"#fffdf5"):undefined}}>{reg?.deferral_status==='pending'?<><p>요청 {reg.deferral_requested_due_on}<br/>{reg.deferral_reason}</p><form action={decideMonthlyDeferral} style={{display:'flex',gap:4}}><input type='hidden' name='registrationId' value={reg.id}/>{canApprove&&<><button name='decision' value='approved'>승인</button><button name='decision' value='rejected'>반려</button></>}</form></>:reg?.deferral_status==='approved'?<>승인 · {reg.deferral_requested_due_on}<br/>{reg.deferral_reason}</>:reg?.deferral_status==='rejected'?<>반려 · {reg.deferral_reason}</>:'—'}
          {canApprove&&deferralMonth&&deferralReg?.deferral_status!=='pending'&&<details style={{minWidth:180}}><summary style={{cursor:'pointer',display:'inline-block',border:'1px solid #ddcbd5',borderRadius:8,padding:'7px 12px',background:'#fff',color:'#5b334b',fontWeight:700}}>{deferralMonth} 납부 연기</summary><div style={{marginTop:10,padding:12,background:'#fff',border:'1px solid #eadde5',borderRadius:10,maxWidth:280}}><ActionForm action={approveMonthlyDeferralDirect}>
            <input type="hidden" name="studentId" value={s.id}/><input type="hidden" name="month" value={deferralMonth??month}/>
            <label style={{display:"grid",gap:5,fontWeight:600}}>연기할 납부일<input className={styles.input} type="date" name="requestedDueOn" defaultValue={deferralReg?.deferral_requested_due_on??""} required/></label>
            <label style={{display:"grid",gap:5,fontWeight:600}}>연기 사유<textarea className={styles.input} name="reason" rows={3} placeholder="연기 사유를 입력해 주세요" maxLength={500} defaultValue={deferralReg?.deferral_reason??""} required/></label><button className={styles.btn}>연기 저장</button>
          </ActionForm></div></details>}</td>
        <td style={{backgroundColor:urgency?(urgency.level==="overdue"?"#fff0f0":urgency.level==="today"?"#ffedd5":urgency.level==="soon"?"#fff1df":urgency.level==="week"?"#fff8e8":"#fffdf5"):undefined}}><span className={rowStatus==='unpaid'?styles.danger:undefined}>{label}</span>{count===0&&<small className={styles.receiptMeta}>배정 없음</small>}</td>
      </tr>;})}
    </tbody></table></div>
    {!filteredRows.length&&<p>조건에 맞는 학생이 없습니다.</p>}
    <ReceiptHistory month={month} kind="pair" canEdit={canApprove}/>
  </section>;
  return <section className={styles.block}><h2>월별 수업 매출</h2><p>선택한 월 확정 {Math.round(selected.confirmed).toLocaleString('ko-KR')}원 · 예상 {Math.round(selected.estimated).toLocaleString('ko-KR')}원 · 합계 {Math.round(selected.confirmed + selected.estimated).toLocaleString('ko-KR')}원</p><p>배정된 수업일이 지나면 확정, 오늘과 이후는 예상으로 표시합니다. 회당 금액은 월 수강료를 4타임 또는 8타임으로 나눕니다.</p><div style={{display:'flex',alignItems:'end',gap:8,height:180,overflowX:'auto'}}>{months.map((m,i)=><div key={m} style={{minWidth:55,textAlign:'center',fontSize:12}}><div>{Math.round(totals[i].confirmed + totals[i].estimated).toLocaleString()}원</div><div title={'예상 ' + Math.round(totals[i].estimated).toLocaleString() + '원'} style={{height:totals[i].estimated/max*125,background:'#93c5fd',borderRadius:'4px 4px 0 0'}}/><div title={'확정 ' + Math.round(totals[i].confirmed).toLocaleString() + '원'} style={{height:totals[i].confirmed/max*125,background:'#d83d8b'}}/><div>{m.slice(2)}</div></div>)}</div><h2>선생님별 배정 매출</h2><p>{teacherRevenue.map(x => x.teacher+' '+Math.round(x.total).toLocaleString('ko-KR')+'원').join(' · ')}</p><p>각 회차의 담당 선생님에게 해당 학생의 타임당 매출을 귀속합니다. 2:1 수업은 학생별 금액을 합산합니다.</p><h2>학생 현황</h2><p>수업 배정 학생 {activeIds.size}명 · 재등록 {retained}/{previous.size}명 ({previous.size ? Math.round(retained/previous.size*100) : 0}%) · 평균 등록 {average([...activeIds])}개월</p><p>등록 기간은 기록된 납부 완료 월 수를 기준으로 합니다.</p><h3>수강 구분별</h3>{Object.entries(plans).map(([key,label]) => <span key={key} style={{marginRight:16}}>{label} {rows.filter(r => r.count && (r.reg?.lesson_plan ?? r.student.lesson_plan) === key).length}명</span>)}<h3>담임별</h3>{['이주아 T','김유리 T','미배정'].map(teacher => { const ids=rows.filter(r=>r.count && (r.reg?.teacher ?? r.student.homeroom_teacher ?? '미배정')===teacher).map(r=>r.student.id); return <p key={teacher}>{teacher} {ids.length}명 · 학생 평균 등록 {average(ids)}개월 · 해당 담임 등록 {average(ids,teacher)}개월</p>; })}</section>;
}
