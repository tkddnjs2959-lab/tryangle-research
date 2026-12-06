import { NextResponse } from 'next/server';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { uuid } from '@/lib/learning';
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
 const recorded=attendance.data??[];
 const attended=recorded.filter(a=>a.status==='present'||a.status==='late').length;
 const student=await db().from('coaching_students').select('lesson_plan').eq('id',id).single();
 if(student.error)return NextResponse.json({error:'학생 정보 조회 실패'},{status:500});
 let payment:{kind:string;label:string;detail:string}={kind:'none',label:'수강 상품 미설정',detail:''};
 if(['one_lead','one_team'].includes(student.data.lesson_plan??'')){
  const packages=await db().from('lesson_packages').select('starts_on,paid_on').eq('student_id',id).order('starts_on',{ascending:false}).limit(500);
  if(packages.error)return NextResponse.json({error:'수강권 조회 실패'},{status:500});
  const latest=packages.data?.[0];
  const used=latest?(sessions.data??[]).filter(s=>s.lesson_date>=latest.starts_on&&byId.get(s.id)?.deduct===true).length:0;
  const remaining=latest?Math.max(0,4-used):0;
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const upcoming=(sessions.data??[]).filter(s=>s.lesson_date>=today&&!byId.has(s.id)).reverse();
  const nextDue=upcoming[remaining]?.lesson_date;
  payment={kind:'private',label:latest?remaining<=1?'다음 결제 예정':'이용 중':'수강권 미등록',detail:latest?`잔여 ${remaining}회 · 다음 결제 대상 수업 ${nextDue??'시간표 미배정'} · 최근 결제 ${latest.paid_on}`:'관리자가 4회 수강권을 등록해 주세요.'};
 }else if(['pair_once','pair_twice'].includes(student.data.lesson_plan??'')){
  const month=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit'}).format(new Date());
  const registration=await db().from('coaching_monthly_registrations').select('paid_date').eq('student_id',id).eq('service_month',`${month}-01`).maybeSingle();
  if(registration.error)return NextResponse.json({error:'월 수납 조회 실패'},{status:500});
  const nextMonth=new Date(`${month}-01T00:00:00Z`);nextMonth.setUTCMonth(nextMonth.getUTCMonth()+1);
  payment={kind:'monthly',label:registration.data?.paid_date?'이번 달 납부 완료':'이번 달 납부 확인 필요',detail:registration.data?.paid_date?`납부일 ${registration.data.paid_date} · 다음 납부 대상 월 ${nextMonth.toISOString().slice(0,7)}`:`납부 대상 월 ${month}`};
 }
 return NextResponse.json({lessons:(sessions.data??[]).map((s,index)=>{const a=byId.get(s.id),f=feedbackById.get(s.id);return {id:s.id,date:s.lesson_date,time:s.start_time.slice(0,5),teacher:s.teacher_name,sequence:(sessions.data??[]).length-index,status:a?labels[a.status]??a.status:'미기록',reason:a?.reason??'',feedback:f?.body??'',published:f?.published??false};}),summary:{recorded:recorded.length,attended,rate:recorded.length?Math.round(attended/recorded.length*100):null,payment}},{headers:{'Cache-Control':'private, no-store'}});
}
