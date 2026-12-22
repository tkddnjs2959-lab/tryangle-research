import { NextResponse } from 'next/server';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { uuid } from '@/lib/learning';
import { loadPrivatePaymentSchedule } from '@/lib/private-payment-server';
import { monthlyDueForMonth, monthlyStartForStudent } from '@/lib/monthly-tuition';
export const dynamic='force-dynamic';
const labels:Record<string,string>={present:'출석',late:'지각',absent:'결석',canceled:'취소',closure:'학원 휴강'};
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const me=await currentAdminIdentity();if(!me)return NextResponse.json({error:'로그인이 필요합니다.'},{status:401});
 const {id}=await params;if(!uuid(id))return NextResponse.json({error:'학생을 확인해 주세요.'},{status:400});
 const sessions=await db().from('lesson_sessions').select('id,lesson_date,start_time,teacher_name').eq('student_id',id).order('lesson_date',{ascending:false}).limit(500);
 if(sessions.error)return NextResponse.json({error:'수업 이력 조회 실패'},{status:500});
 const ids=(sessions.data??[]).map(s=>s.id);
 const attendance=ids.length?await db().from('lesson_attendance').select('session_id,status,deduct,reason').in('session_id',ids):{data:[],error:null};
 if(attendance.error)return NextResponse.json({error:'출결 조회 실패'},{status:500});
 const byId=new Map((attendance.data??[]).map(a=>[a.session_id,a]));
 const feedback=ids.length?await db().from('lesson_feedback').select('session_id,body,published').in('session_id',ids):{data:[],error:null};
 if(feedback.error)return NextResponse.json({error:'피드백 조회 실패'},{status:500});
 const feedbackById=new Map((feedback.data??[]).map(f=>[f.session_id,f]));
 const recorded=(attendance.data??[]).filter(a=>a.status!=='closure');
 const attended=recorded.filter(a=>a.status==='present'||a.status==='late').length;
 const absent=recorded.filter(a=>a.status==='absent').length;
 const student=await db().from('coaching_students').select('lesson_plan,first_start_date').eq('id',id).single();
 if(student.error)return NextResponse.json({error:'학생 정보 조회 실패'},{status:500});
 const privateRounds=new Map<string,number>();
 let payment:{kind:string;label:string;detail:string}={kind:'none',label:'수강 상품 미설정',detail:''};
 if(['one_lead','one_team'].includes(student.data.lesson_plan??'')){
  const packages=await db().from('lesson_packages').select('starts_on,paid_on').eq('student_id',id).order('starts_on',{ascending:true}).limit(500);
  if(packages.error)return NextResponse.json({error:'수강권 조회 실패'},{status:500});
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
  let totalUsed=0,usedInCurrent=0,currentIndex=-1;
  for(let i=0;i<(packages.data??[]).length;i++){
   const pack=packages.data![i],next=packages.data![i+1]?.starts_on;
   const packSessions=(sessions.data??[]).filter(s=>s.lesson_date>=pack.starts_on&&(!next||s.lesson_date<next)).sort((a,b)=>a.lesson_date.localeCompare(b.lesson_date)||a.start_time.localeCompare(b.start_time));
   packSessions.forEach((session,index)=>privateRounds.set(session.id,index+1));
   const used=(sessions.data??[]).filter(s=>s.lesson_date>=pack.starts_on&&(!next||s.lesson_date<next)&&byId.get(s.id)?.deduct===true).length;
   totalUsed+=used;
   if(currentIndex<0&&(used<4||!next)){currentIndex=i;usedInCurrent=used;}
  }
  const current=currentIndex>=0?packages.data?.[currentIndex]:undefined;
  const nextStart=current?packages.data?.[currentIndex+1]?.starts_on:undefined;
  const remaining=current?Math.max(0,4-usedInCurrent):0;
  const upcoming=(sessions.data??[]).filter(s=>current&&s.lesson_date>=current.starts_on&&(!nextStart||s.lesson_date<nextStart)&&s.lesson_date>=today&&!byId.has(s.id)).reverse();
  const schedule=await loadPrivatePaymentSchedule(id,student.data.first_start_date);
  const nextDue=schedule.effectiveDue;
  payment={kind:'private',label:current?remaining<=1?'다음 결제 예정':'이용 중':'수강권 미등록',detail:current?`총 ${totalUsed}회차 완료 · 현재 권 ${usedInCurrent}/4회 · 잔여 ${remaining}회 · 다음 납부 예정일 ${nextDue??'4회차 일정 미확인'} · 최근 결제 ${current.paid_on}`:'관리자가 4회 수강권을 등록해 주세요.'};
 }else if(['pair_once','pair_twice'].includes(student.data.lesson_plan??'')){
  const month=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date()).slice(0,7);
  const registration=await db().from('coaching_monthly_registrations').select('paid_date').eq('student_id',id).eq('service_month',`${month}-01`).maybeSingle();
  if(registration.error)return NextResponse.json({error:'월 수납 조회 실패'},{status:500});
  const nextMonth=new Date(`${month}-01T00:00:00Z`);nextMonth.setUTCMonth(nextMonth.getUTCMonth()+1);
  payment={kind:'monthly',label:registration.data?.paid_date?'이번 달 납부 완료':'이번 달 납부 확인 필요',detail:registration.data?.paid_date?`납부일 ${registration.data.paid_date} · 다음 납부 대상 월 ${nextMonth.toISOString().slice(0,7)}`:`납부 대상 월 ${month}`};
 }
 const [paidPackages,paidMonths]=await Promise.all([
  db().from('lesson_packages').select('starts_on,paid_on,amount').eq('student_id',id).order('paid_on',{ascending:false}).limit(100),
  db().from('coaching_monthly_registrations').select('service_month,paid_date,tuition').eq('student_id',id).not('paid_date','is',null).order('paid_date',{ascending:false}).limit(100)
 ]);
 if(paidPackages.error||paidMonths.error)return NextResponse.json({error:'결제 이력 조회 실패'},{status:500});
 const payments=[...(paidPackages.data??[]).map(p=>({date:p.paid_on,label:'1:1 결제',detail:'시작 '+p.starts_on,amount:Number(p.amount)})),...(paidMonths.data??[]).map(p=>({date:p.paid_date!,label:'2:1 결제',detail:p.service_month.slice(0,7)+' 수납분',amount:Number(p.tuition??0)}))];
 const deferrals:{date:string|null;originalDate:string|null;days:number|null;reason:string;status:string}[]=[];
 const addDeferral=(date:string|null,originalDate:string|null,reason:string|null,status:string)=>{
  if(!date)return;
  const days=originalDate?Math.round((Date.parse(date)-Date.parse(originalDate))/86400000):null;
  deferrals.push({date,originalDate,days:days!==null&&Number.isFinite(days)?days:null,reason:reason??'',status});
 };
 if(['one_lead','one_team'].includes(student.data.lesson_plan??'')){
  const requests=await db().from('private_tuition_deferrals').select('due_on,original_due_on,requested_due_on,reason,status').eq('student_id',id).order('created_at',{ascending:false}).limit(50);
  if(requests.error)return NextResponse.json({error:'연기 내역 조회 실패'},{status:500});
  for(const r of requests.data??[])addDeferral(r.requested_due_on,r.original_due_on??r.due_on,r.reason,r.status);
 }else if(['pair_once','pair_twice'].includes(student.data.lesson_plan??'')){
  const first=await monthlyStartForStudent({id,first_start_date:student.data.first_start_date});
  const requests=await db().from('coaching_monthly_registrations').select('service_month,deferral_original_due_on,deferral_requested_due_on,deferral_reason,deferral_status').eq('student_id',id).in('deferral_status',['pending','approved','rejected']).order('service_month',{ascending:false}).limit(50);
  if(requests.error)return NextResponse.json({error:'연기 내역 조회 실패'},{status:500});
  for(const r of requests.data??[])addDeferral(r.deferral_requested_due_on,r.deferral_original_due_on??monthlyDueForMonth(first,r.service_month.slice(0,7)),r.deferral_reason,r.deferral_status);
 }
 return NextResponse.json({lessons:(sessions.data??[]).map((s,index)=>{const a=byId.get(s.id),f=feedbackById.get(s.id);return {id:s.id,date:s.lesson_date,time:s.start_time.slice(0,5),teacher:s.teacher_name,sequence:(sessions.data??[]).length-index,packageRound:privateRounds.get(s.id)??null,completed:a?.deduct===true,status:a?labels[a.status]??a.status:'미기록',reason:a?.reason??'',feedback:f?.body??'',published:f?.published??false};}),summary:{recorded:recorded.length,attended,absent,deferrals,payments,rate:recorded.length?Math.round(attended/recorded.length*100):null,payment}},{headers:{'Cache-Control':'private, no-store'}});
}
