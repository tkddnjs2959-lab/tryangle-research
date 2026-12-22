import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { monthlyDueForMonth } from '@/lib/monthly-tuition';
import { pairAnchors, recurringTuitionDue } from '@/lib/tuition-recurring';
import { loadPrivatePaymentSchedule } from '@/lib/private-payment-server';
import AdminTabs from '../AdminTabs';
import styles from '../admin.module.css';
import chart from './revenue.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'매출 분석 · JAUT 매체연기',robots:{index:false,follow:false}};
const money=(n:number)=>`${Math.round(n).toLocaleString('ko-KR')}원`;
const monthOf=(date:string)=>date.slice(0,7);
const addMonth=(month:string,count:number)=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-1+count,1)).toISOString().slice(0,7);
const productNames:Record<string,string>={one_lead:'1:1 대표',one_team:'1:1 소속',pair_once:'2:1 주 1회',pair_twice:'2:1 주 2회'};
type Student={id:string;name:string;status:string;lesson_plan:string|null;homeroom_teacher:string|null;monthly_tuition:number|null;first_start_date:string|null};
type Registration={student_id:string;service_month:string;paid_date:string|null;tuition:number|null;lesson_plan:string|null;teacher:string|null;deferral_status:string|null;deferral_requested_due_on:string|null};
type Package={student_id:string;starts_on:string;paid_on:string;amount:number};
type Revenue={student_id:string;name:string;product:string;teacher:string;service_month:string;paid_on:string|null;amount:number;kind:'pair'|'one'};

export default async function RevenuePage({searchParams}:{searchParams:Promise<{month?:string;product?:string;teacher?:string}>}){
 const me=await currentAdminIdentity();if(!me)redirect('/admin/login');
 const params=await searchParams;
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
 const month=/^20\d{2}-(0[1-9]|1[0-2])$/.test(params.month??'')?params.month!:today.slice(0,7);
 const year=month.slice(0,4),from=`${year}-01-01`,until=`${Number(year)+1}-01-01`;
 const [studentsResult,registrationsResult,packagesResult,expensesResult,adsResult,sessionsResult,overridesResult,firstDatesResult]=await Promise.all([
  db().from('coaching_students').select('id,name,status,lesson_plan,homeroom_teacher,monthly_tuition,first_start_date').limit(10000),
  db().from('coaching_monthly_registrations').select('student_id,service_month,paid_date,tuition,lesson_plan,teacher,deferral_status,deferral_requested_due_on').order('service_month',{ascending:false}).limit(10000),
  db().from('lesson_packages').select('student_id,starts_on,paid_on,amount').limit(10000),
  db().from('operating_expenses').select('expense_date,amount,category').gte('expense_date',from).lt('expense_date',until).limit(10000),
  db().from('marketing_spend_daily').select('spend_date,spend').gte('spend_date',from).lt('spend_date',until).limit(10000),
  db().from('lesson_sessions').select('student_id,lesson_date,teacher_name,tuition_amount,tuition_session_count,coaching_students(monthly_tuition,lesson_plan)').gte('lesson_date',from).lt('lesson_date',until).limit(10000),
  db().from('tuition_due_overrides').select('student_id,cycle_on,due_on').eq('kind','pair').limit(10000),
  db().from('coaching_first_lesson_dates').select('student_id,first_lesson_date').limit(10000),
 ]);
 if([studentsResult,registrationsResult,packagesResult,expensesResult,adsResult,sessionsResult,overridesResult,firstDatesResult].some(r=>r.error))throw new Error('매출 분석 자료를 불러오지 못했습니다.');
 const students=(studentsResult.data??[]) as Student[],registrations=(registrationsResult.data??[]) as Registration[],packages=(packagesResult.data??[]) as Package[];
 const byStudent=new Map(students.map(s=>[s.id,s]));
 const firstDates=new Map((firstDatesResult.data??[]).map(x=>[x.student_id,x.first_lesson_date]));
 const hasSession=new Set((sessionsResult.data??[]).map(s=>`${s.student_id}|${monthOf(s.lesson_date)}`));
 const product=Object.hasOwn(productNames,params.product??'')?params.product!:'all';
 const teachers=[...new Set([...students.map(s=>s.homeroom_teacher),...registrations.map(r=>r.teacher)].filter((v):v is string=>Boolean(v)))].sort((a,b)=>a.localeCompare(b,'ko'));
 const teacher=teachers.includes(params.teacher??'')?params.teacher!:'all';
 const selected=(r:Revenue)=> (product==='all'||r.product===product)&&(teacher==='all'||r.teacher===teacher);
 const entries:Revenue[]=[];
 const registrationKey=new Set<string>();
 for(const r of registrations){
  const s=byStudent.get(r.student_id),plan=r.lesson_plan??s?.lesson_plan??'';
  if(!plan.startsWith('pair_'))continue;
  registrationKey.add(`${r.student_id}|${monthOf(r.service_month)}`);
  if(r.tuition!=null||s?.monthly_tuition!=null)entries.push({student_id:r.student_id,name:s?.name??'학생',product:plan,teacher:r.teacher??s?.homeroom_teacher??'미배정',service_month:monthOf(r.service_month),paid_on:r.paid_date,amount:Number(r.tuition??s?.monthly_tuition),kind:'pair'});
 }
 // A current 2:1 student can be billed before a monthly payment row is created.
 for(const s of students.filter(s=>s.status==='active'&&s.lesson_plan?.startsWith('pair_')&&s.monthly_tuition!=null)){
  for(let i=0;i<12;i++){
   const m=`${year}-${String(i+1).padStart(2,'0')}`;
   const first=s.first_start_date??firstDates.get(s.id);
   if(m>month||first&&m<monthOf(first)||registrationKey.has(`${s.id}|${m}`)||!hasSession.has(`${s.id}|${m}`)&&!(m===month&&first&&first<=today))continue;
   entries.push({student_id:s.id,name:s.name,product:s.lesson_plan!,teacher:s.homeroom_teacher??'미배정',service_month:m,paid_on:null,amount:Number(s.monthly_tuition),kind:'pair'});
  }
 }
 for(const p of packages){
  const s=byStudent.get(p.student_id);
  entries.push({student_id:p.student_id,name:s?.name??'학생',product:s?.lesson_plan?.startsWith('one_')?s.lesson_plan:'one_team',teacher:s?.homeroom_teacher??'미배정',service_month:monthOf(p.starts_on),paid_on:p.paid_on,amount:Number(p.amount),kind:'one'});
 }
 const scoped=entries.filter(selected);
 const annual=Array.from({length:12},(_,i)=>{
  const m=`${year}-${String(i+1).padStart(2,'0')}`;
  const service=scoped.filter(r=>r.service_month===m);
  const paid=scoped.filter(r=>r.paid_on&&monthOf(r.paid_on)===m);
  const cost=(expensesResult.data??[]).filter(x=>monthOf(x.expense_date)===m).reduce((sum,x)=>sum+Number(x.amount),0)+(adsResult.data??[]).filter(x=>monthOf(x.spend_date)===m).reduce((sum,x)=>sum+Number(x.spend),0);
  return {month:m,billed:service.reduce((sum,r)=>sum+r.amount,0),received:paid.reduce((sum,r)=>sum+r.amount,0),unpaid:service.filter(r=>!r.paid_on).reduce((sum,r)=>sum+r.amount,0),cost};
 });
 const selectedMonth=annual.find(x=>x.month===month)!;
 const monthEntries=scoped.filter(r=>r.service_month===month);
 const monthPaid=scoped.filter(r=>r.paid_on&&monthOf(r.paid_on)===month);
 const products=Object.entries(productNames).map(([key,label])=>{const rows=monthEntries.filter(r=>r.product===key),paid=monthPaid.filter(r=>r.product===key);return {key,label,billed:rows.reduce((sum,r)=>sum+r.amount,0),received:paid.reduce((sum,r)=>sum+r.amount,0),students:new Set(rows.map(r=>r.student_id)).size};});
 const teacherNames=(teacher==='all'?[...new Set([...teachers,...scoped.map(r=>r.teacher)])]:[teacher]).sort((a,b)=>a.localeCompare(b,'ko'));
 const paidHistory=scoped.filter(r=>r.paid_on&&r.paid_on<=today&&r.paid_on<`${addMonth(month,1)}-01`&&r.service_month<=month);
 const teacherRows=teacherNames.map(name=>{
  const billed=monthEntries.filter(r=>r.teacher===name).reduce((sum,r)=>sum+r.amount,0);
  const received=monthPaid.filter(r=>r.teacher===name).reduce((sum,r)=>sum+r.amount,0);
  const monthsByStudent=new Map<string,Set<string>>();
  for(const r of paidHistory.filter(r=>r.teacher===name)){
   if(!monthsByStudent.has(r.student_id))monthsByStudent.set(r.student_id,new Set());
   monthsByStudent.get(r.student_id)!.add(r.service_month);
  }
  const paidStudentCount=monthsByStudent.size;
  const averageMonths=paidStudentCount?[...monthsByStudent.values()].reduce((sum,months)=>sum+months.size,0)/paidStudentCount:0;
  return {name,billed,received,students:new Set(monthEntries.filter(r=>r.teacher===name).map(r=>r.student_id)).size,paidStudentCount,averageMonths};
 }).filter(row=>row.billed||row.received||row.paidStudentCount);
 const teacherRevenueRows=teacherRows.filter(row=>row.billed||row.received);
 const maxTeacher=Math.max(1,...teacherRows.map(r=>Math.max(r.billed,r.received)));
 const maxRetention=Math.max(1,...teacherRows.map(r=>r.averageMonths));
 const cost=selectedMonth.cost;
 const scheduled=(sessionsResult.data??[]).filter(s=>monthOf(s.lesson_date)===month).reduce((sum,s)=>{const student=s.coaching_students as unknown as {monthly_tuition:number|null;lesson_plan:string|null}|null;const plan=byStudent.get(s.student_id)?.lesson_plan??student?.lesson_plan;if(product!=='all'&&plan!==product||teacher!=='all'&&s.teacher_name!==teacher)return sum;const amount=s.tuition_amount??student?.monthly_tuition;const count=s.tuition_session_count??(student?.lesson_plan==='pair_twice'?8:student?.lesson_plan?4:null);return sum+(amount!=null&&count?Number(amount)/count:0)},0);
 const max=Math.max(1,...annual.map(x=>Math.max(x.billed,x.received)));
 const maxProduct=Math.max(1,...products.map(x=>Math.max(x.billed,x.received)));
 const productColors=['#a5285d','#d87fa4','#8b6a9d','#e4b670'];
 let shareEnd=0;
 const productGradient=products.map((p,i)=>{const start=shareEnd;shareEnd+=p.billed/Math.max(1,selectedMonth.billed)*100;return `${productColors[i]} ${start}% ${shareEnd}%`}).join(',');
 const pairDueRows=students.filter(s=>s.status==='active'&&s.lesson_plan?.startsWith('pair_')&&s.monthly_tuition!=null&&(product==='all'||s.lesson_plan===product)&&(teacher==='all'||s.homeroom_teacher===teacher)).flatMap(s=>{
  const anchors=pairAnchors((overridesResult.data??[]).filter(x=>x.student_id===s.id),registrations.filter(r=>r.student_id===s.id));
  return [month,addMonth(month,1)].flatMap(m=>{
   const first=s.first_start_date??firstDates.get(s.id);
   if(first&&m<monthOf(first))return [];
   const reg=registrations.find(r=>r.student_id===s.id&&monthOf(r.service_month)===m);
   if(reg?.paid_date)return [];
   const due=recurringTuitionDue(`${m}-01`,monthlyDueForMonth(first,m),anchors);
   return due?[{name:s.name,due,amount:Number(reg?.tuition??s.monthly_tuition),product:s.lesson_plan??''}]:[];
  });
 });
 const privateStudents=students.filter(s=>s.status==='active'&&s.lesson_plan?.startsWith('one_')&&(product==='all'||s.lesson_plan===product)&&(teacher==='all'||s.homeroom_teacher===teacher));
 const privateSchedules=await Promise.all(privateStudents.map(s=>loadPrivatePaymentSchedule(s.id,s.first_start_date??firstDates.get(s.id)??null)));
 const privateDueRows=privateSchedules.flatMap((schedule,i)=>schedule.effectiveDue?[{name:privateStudents[i].name,due:schedule.effectiveDue,amount:Number(privateStudents[i].monthly_tuition??0),product:privateStudents[i].lesson_plan??''}]:[]);
 const dueRows=[...pairDueRows,...privateDueRows].sort((a,b)=>a.due.localeCompare(b.due));
 const due7=new Date(`${today}T12:00:00Z`);due7.setUTCDate(due7.getUTCDate()+7);const weekEnd=due7.toISOString().slice(0,10);
 const link=(m:string)=>`/admin/revenue?month=${m}&product=${product}&teacher=${encodeURIComponent(teacher)}`;
 return <main className={styles.page}><header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>매출 분석</h1></div></header><AdminTabs active="revenue"/>
  <section className={chart.controls}><Link href={link(addMonth(month,-1))} aria-label="이전 달">‹</Link><strong>{month.slice(0,4)}년 {Number(month.slice(5))}월</strong><Link href={link(addMonth(month,1))} aria-label="다음 달">›</Link><form><label>조회 월<input type="month" name="month" defaultValue={month}/></label><label>상품<select name="product" defaultValue={product}><option value="all">전체</option>{Object.entries(productNames).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><label>담당 선생님<select name="teacher" defaultValue={teacher}><option value="all">전체</option>{teachers.map(t=><option key={t}>{t}</option>)}</select></label><button className={styles.btn}>적용</button></form></section>
  <section className={chart.metrics} aria-label="이번 달 핵심 지표"><div><span>실제 수납</span><strong>{money(selectedMonth.received)}</strong><small>이달 납부일 기준</small></div><div><span>수강 청구 기준</span><strong>{money(selectedMonth.billed)}</strong><small>2:1 월 수강료 + 1:1 수강권</small></div><div><span>미납 예정액</span><strong>{money(selectedMonth.unpaid)}</strong><small>선택 월 서비스 기준</small></div><div><span>진행·예정 수업 금액</span><strong>{money(scheduled)}</strong><small>시간표 배정 기준 · 별도 지표</small></div></section>
  <section className={styles.block}><h2>월별 수납 흐름</h2><p className={chart.hint}>막대는 서비스 월의 청구 기준 금액, 선은 실제 납부일이 속한 월의 수납액입니다. 두 금액은 서로 다른 월에 잡힐 수 있습니다.</p><div className={chart.trend} role="img" aria-label="월별 청구액과 실제 수납액 비교">{annual.map(x=><Link key={x.month} href={link(x.month)} className={`${chart.trendMonth} ${x.month===month?chart.selected:''}`} title={`${x.month} · 청구 ${money(x.billed)} · 수납 ${money(x.received)}`}><span className={chart.trendTrack}><i style={{height:`${x.billed/max*100}%`}}/><b style={{bottom:`${x.received/max*100}%`}}/></span><span>{Number(x.month.slice(5))}월</span></Link>)}</div><div className={chart.legend}><span><i className={chart.billedDot}/>청구 기준</span><span><i className={chart.receivedDot}/>실제 수납</span></div></section>
  <div className={chart.columns}><section className={styles.block}><h2>상품별 청구·수납</h2><div className={chart.productSummary}><div className={chart.donut} style={{background:selectedMonth.billed?`conic-gradient(${productGradient})`:'#f3e9ed'}}><span>{money(selectedMonth.billed)}</span></div><p>원형 그래프는 선택 월 청구 비중입니다. 각 상품 아래의 진한 막대는 선택 월 실제 수납액입니다.</p></div>{products.map((p,i)=><div key={p.key} className={chart.product}><div><strong><i className={chart.productDot} style={{background:productColors[i]}}/>{p.label}</strong><span>{p.students}명 · 청구 {money(p.billed)} · {selectedMonth.billed?Math.round(p.billed/selectedMonth.billed*100):0}%</span></div><div className={chart.productTrack}><i style={{width:`${p.billed/maxProduct*100}%`}}/><b style={{width:`${p.received/maxProduct*100}%`}}/></div><small>선택 월 수납 {money(p.received)}</small></div>)}</section><section className={styles.block}><h2>납부 예정·미수</h2><p>2:1 월 수납·1:1 4회 수강권 기준 · <Link href={`/admin/operations/receipts?month=${month}`}>수납 관리 열기</Link></p><div className={chart.dueCards}><div><span>기한 경과</span><strong>{money(dueRows.filter(r=>r.due<today).reduce((v,r)=>v+r.amount,0))}</strong></div><div><span>7일 이내</span><strong>{money(dueRows.filter(r=>r.due>=today&&r.due<=weekEnd).reduce((v,r)=>v+r.amount,0))}</strong></div></div>{dueRows.slice(0,8).map((r,i)=><p className={chart.due} key={`${r.name}-${r.due}-${i}`}><span>{r.name} · {productNames[r.product]} · {r.due}</span><strong>{money(r.amount)}</strong></p>)}{!dueRows.length&&<p>표시할 납부 예정이 없습니다.</p>}<Link href={`/admin/operations/receipts?month=${month}&tab=one`}>1:1 4회 수강권 관리 →</Link></section></div>
  <section className={styles.block}><h2>선생님별 매출</h2><p className={chart.hint}>청구는 선택 월 수업분, 수납은 선택 월에 실제 납부한 금액입니다. 1:1 수강권은 학생의 현재 담임 기준으로 표시합니다.</p><div className={chart.teacherRows}>{teacherRevenueRows.map(r=><div key={r.name} className={chart.teacherRow}><div className={chart.teacherHeading}><strong>{r.name}</strong><span>배정 학생 {r.students}명</span></div><div className={chart.teacherBar}><i style={{width:`${r.billed/maxTeacher*100}%`}}/><span>청구 {money(r.billed)}</span></div><div className={`${chart.teacherBar} ${chart.teacherPaid}`}><i style={{width:`${r.received/maxTeacher*100}%`}}/><span>수납 {money(r.received)}</span></div></div>)}</div>{!teacherRevenueRows.length&&<p>선택한 조건의 선생님별 매출이 없습니다.</p>}</section>
  <section className={styles.block}><h2>선생님별 평균 유지 개월수</h2><p className={chart.hint}>선택 월까지 학생마다 결제 기록이 있는 서로 다른 수강 월을 세고 선생님별 평균을 냅니다. 결제 학생이 없는 선생님은 제외합니다. 1:1 과거 기록은 현재 담임 기준입니다.</p><div className={chart.retentionRows}>{teacherRows.filter(r=>r.paidStudentCount).map(r=><div key={r.name} className={chart.retentionRow}><div><strong>{r.name}</strong><span>결제 학생 {r.paidStudentCount}명</span></div><div className={chart.retentionTrack}><i style={{width:`${r.averageMonths/maxRetention*100}%`}}/></div><strong>{r.averageMonths.toFixed(1)}개월</strong></div>)}</div>{!teacherRows.some(r=>r.paidStudentCount)&&<p>결제 이력이 없어 평균을 계산할 수 없습니다.</p>}</section>
  <section className={styles.block}><h2>비용과 수납 비교</h2><p className={chart.hint}>수납 {money(selectedMonth.received)} · 운영비와 기존 광고 기록 {money(cost)} · 운영 참고 차액 {money(selectedMonth.received-cost)}</p><p className={chart.hint}>비용은 학원 전체 기준입니다. 상품·선생님 필터를 선택해도 비용을 임의로 배분하지 않습니다. 급여 관리에 입력한 금액은 운영비에 자동 합산하지 않습니다.</p><div className={chart.costTrend}>{annual.map(x=>{const scale=Math.max(1,...annual.map(v=>Math.max(v.received,v.cost)));return <div key={x.month} title={`${x.month} · 수납 ${money(x.received)} · 비용 ${money(x.cost)}`}><div className={chart.costBars}><i style={{height:`${x.received/scale*100}%`}}/><b style={{height:`${x.cost/scale*100}%`}}/></div><small>{Number(x.month.slice(5))}월</small></div>})}</div><div className={chart.legend}><span><i className={chart.receiptDot}/>실제 수납</span><span><i className={chart.costDot}/>학원 전체 비용</span></div><Link href={`/admin/operations/costs?month=${month}`}>비용 내역 확인 →</Link></section>
 </main>;
}
