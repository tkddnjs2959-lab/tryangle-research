import 'server-only';
import { db } from './supabase';

export type WeeklySlot={day:number;start:string;end:string;teacher:string};
export function validWeeklySchedule(value:unknown):value is WeeklySlot[]{
 if(!Array.isArray(value)||value.length>2)return false;
 if(value.some((slot,i)=>value.some((other,j)=>j>i&&slot?.day===other?.day&&slot?.start<other?.end&&slot?.end>other?.start)))return false;
 const seen=new Set<string>();
 return value.every(slot=>{
  if(!slot||typeof slot!=='object'||!Number.isInteger(slot.day)||slot.day<0||slot.day>6||!/^(0\d|1\d|2[0-3]):[0-5]\d$/.test(slot.start)||!/^(0\d|1\d|2[0-3]):[0-5]\d$/.test(slot.end)||slot.start>=slot.end||!['이주아 T','김유리 T'].includes(slot.teacher))return false;
  const key=`${slot.day}:${slot.start}`;if(seen.has(key))return false;seen.add(key);return true;
 });
}
export function mondayOf(day:string){const date=new Date(`${day}T12:00:00Z`);date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);return date.toISOString().slice(0,10)}
const plusDays=(day:string,count:number)=>{const date=new Date(`${day}T12:00:00Z`);date.setUTCDate(date.getUTCDate()+count);return date.toISOString().slice(0,10)};
export async function ensureRecurringSchedule(from:string,to:string,scope?:{studentId?:string;teacher?:string}){
 if(!/^20\d\d-\d\d-\d\d$/.test(from)||!/^20\d\d-\d\d-\d\d$/.test(to)||to<=from||(new Date(to).getTime()-new Date(from).getTime())>70*86400000)throw new Error('시간표 조회 기간을 확인해 주세요.');
 const client=db(),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
 let studentQuery=client.from('coaching_students').select('id,lesson_plan,first_start_date,weekly_schedule,status').neq('status','archived');
 if(scope?.studentId)studentQuery=studentQuery.eq('id',scope.studentId);
 if(scope?.teacher)studentQuery=studentQuery.or(`homeroom_teacher.eq.${scope.teacher},assistant_teacher.eq.${scope.teacher}`);
 const [studentsResult,sessionsResult,exceptionsResult,clearedResult,closuresResult,partnerPlansResult,versionsResult]=await Promise.all([
  studentQuery.limit(5000),
  client.from('lesson_sessions').select('id,student_id,lesson_date,start_time,end_time,teacher_name,schedule_source,recurrence_key').gte('lesson_date',from).lt('lesson_date',to).limit(10000),
  client.from('schedule_week_exceptions').select('student_id,week_start,slot_key').gte('week_start',mondayOf(from)).lt('week_start',to).limit(10000),
  client.from('schedule_cleared_weeks').select('week_start').gte('week_start',mondayOf(from)).lt('week_start',to),
  client.from('schedule_period_closures').select('period_type,period_key').limit(2000),
  client.from('coaching_students').select('id,lesson_plan').eq('status','active').limit(5000),
  client.from('student_weekly_schedule_versions').select('student_id,effective_on,slots').lte('effective_on',to).order('effective_on').limit(10000),
 ]);
 if(studentsResult.error||sessionsResult.error||exceptionsResult.error||clearedResult.error||closuresResult.error||partnerPlansResult.error||versionsResult.error)throw new Error('반복 시간표를 확인하지 못했습니다.');
 const partnerPlans=new Map((partnerPlansResult.data??[]).map(student=>[student.id,student.lesson_plan]));
 const versions=new Map<string,{effective_on:string;slots:unknown}[]>();
 for(const version of versionsResult.data??[])versions.set(version.student_id,[...(versions.get(version.student_id)??[]),version]);
 const slotsFor=(student:{id:string;weekly_schedule:unknown},day:string):WeeklySlot[]=>{
  const applicable=(versions.get(student.id)??[]).filter(version=>version.effective_on<=day).at(-1);
  const slots=applicable?.slots??(versions.has(student.id)?[]:student.weekly_schedule);
  return validWeeklySchedule(slots)?slots:[];
 };
 const scopedIds=new Set((studentsResult.data??[]).map(s=>s.id));
 const exceptions=new Set((exceptionsResult.data??[]).map(e=>`${e.student_id}|${e.week_start}|${e.slot_key}`));
 const cleared=new Set((clearedResult.data??[]).map(e=>e.week_start));
 const closures=closuresResult.data??[];
 const candidates:{student_id:string;lesson_date:string;start_time:string;end_time:string;teacher_name:string;schedule_source:'recurring';recurrence_key:string}[]=[];
 const desired=new Set<string>();
 for(const student of studentsResult.data??[]){
  if(student.status!=='active')continue;
  for(let day=from;day<to;day=plusDays(day,1)){
   if(day<today||student.first_start_date&&day<student.first_start_date)continue;
   const weekday=new Date(`${day}T12:00:00Z`).getUTCDay(),week=mondayOf(day);
   if(cleared.has(week)||closures.some(c=>c.period_type==='week'&&c.period_key===week||c.period_type==='month'&&c.period_key===day.slice(0,7)))continue;
   for(const slot of slotsFor(student,day).filter(s=>s.day===weekday)){const key=`${student.id}|${week}|${slot.day}:${slot.start}`;if(!exceptions.has(key))desired.add(key);}
  }
 }
 const stale=sessionsResult.data?.filter(s=>scopedIds.has(s.student_id)&&s.schedule_source==='recurring'&&s.lesson_date>today&&s.recurrence_key&&!desired.has(s.recurrence_key)&&!cleared.has(mondayOf(s.lesson_date)))??[];
 const deletedStaleIds=new Set<string>();
 if(stale.length){
  const staleIds=stale.map(s=>s.id);
  const attendance=await client.from('lesson_attendance').select('session_id,makeup_for').or(`session_id.in.(${staleIds.join(',')}),makeup_for.in.(${staleIds.join(',')})`);
  if(attendance.error)throw new Error('변경된 반복 시간표의 출결을 확인하지 못했습니다.');
  const protectedIds=new Set((attendance.data??[]).flatMap(a=>[a.session_id,a.makeup_for].filter(Boolean)));
  const removable=stale.filter(s=>!protectedIds.has(s.id));
  if(removable.length){
   const removed=await client.from('lesson_sessions').delete().in('id',removable.map(s=>s.id));
   if(removed.error)throw new Error('변경된 반복 시간표를 갱신하지 못했습니다.');
   removable.forEach(s=>deletedStaleIds.add(s.id));
  }
 }
 const sessions=(sessionsResult.data??[]).filter(s=>!deletedStaleIds.has(s.id));
 const existingKeys=new Set(sessions.map(s=>s.recurrence_key).filter(Boolean));
 for(const student of studentsResult.data??[]){
  if(student.status!=='active')continue;
  for(let day=from;day<to;day=plusDays(day,1)){
   if(day<today||student.first_start_date&&day<student.first_start_date)continue;
   const weekday=new Date(`${day}T12:00:00Z`).getUTCDay(),week=mondayOf(day);
   if(cleared.has(week)||closures.some(c=>c.period_type==='week'&&c.period_key===week||c.period_type==='month'&&c.period_key===day.slice(0,7)))continue;
   for(const slot of slotsFor(student,day).filter(s=>s.day===weekday)){
    const slotKey=`${slot.day}:${slot.start}`,key=`${student.id}|${week}|${slotKey}`;
    if(exceptions.has(key))continue;
    desired.add(key);
    if(existingKeys.has(key))continue;
    const overlapping=sessions.filter(s=>s.lesson_date===day&&s.start_time.slice(0,5)<slot.end&&s.end_time.slice(0,5)>slot.start);
    if(overlapping.some(s=>s.student_id===student.id))continue;
    const sameTeacher=overlapping.filter(s=>s.teacher_name===slot.teacher);
    if(sameTeacher.some(s=>s.start_time.slice(0,5)!==slot.start||s.end_time.slice(0,5)!==slot.end)||sameTeacher.length>=2)continue;
    if(sameTeacher.length){const partnerPlan=partnerPlans.get(sameTeacher[0].student_id);if(!student.lesson_plan?.startsWith('pair_')||!partnerPlan?.startsWith('pair_'))continue;}
    const row={student_id:student.id,lesson_date:day,start_time:slot.start,end_time:slot.end,teacher_name:slot.teacher,schedule_source:'recurring' as const,recurrence_key:key};
    candidates.push(row);sessions.push({...row,id:''});existingKeys.add(key);
   }
  }
 }
 if(candidates.length){const inserted=await client.from('lesson_sessions').upsert(candidates,{onConflict:'recurrence_key',ignoreDuplicates:true});if(inserted.error)throw new Error('반복 시간표를 생성하지 못했습니다.');}
}
