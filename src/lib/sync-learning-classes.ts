import 'server-only';
import { splitLessons } from './lesson-format';
import { db } from './supabase';

type Session = { student_id:string; lesson_date:string; start_time:string; teacher_name:string };
type Student = { id:string; lesson_plan:string|null };
const weekdays=['일','월','화','수','목','금','토'];

// A timetable change for one week must not create a new monthly class.
export async function syncLearningClasses(month:string, sessions:Session[], students:Student[]) {
 const client=db();
 const existing=await client.from('learning_classes').select('student_ids').eq('month',`${month}-01`);
 if(existing.error)throw new Error('반 배정을 확인하지 못했습니다.');
 const planById=new Map(students.map(s=>[s.id,s.lesson_plan]));
 const assigned=new Set((existing.data??[]).flatMap(c=>c.student_ids as string[]));
 const slots=new Map<string,Map<string,number>>();
 const meetings=new Map<string,Set<string>>();
 for(const s of sessions.filter(s=>s.lesson_date.startsWith(month)&&planById.has(s.student_id))){
  const day=new Date(`${s.lesson_date}T12:00:00Z`).getUTCDay();
  const key=`${day}|${s.start_time.slice(0,5)}|${s.teacher_name}`;
  if(!slots.has(key))slots.set(key,new Map());
  slots.get(key)!.set(s.student_id,(slots.get(key)!.get(s.student_id)??0)+1);
  const meeting=`${s.lesson_date}|${s.start_time.slice(0,5)}|${s.teacher_name}`;
  if(!meetings.has(meeting))meetings.set(meeting,new Set());
  meetings.get(meeting)!.add(s.student_id);
 }
 const together=new Map<string,Map<string,number>>();
 const crowded=[...new Set([...meetings.values()].filter(ids=>ids.size>2).flatMap(ids=>[...ids]))];
 const starts=crowded.length?await client.from('coaching_students').select('id,first_start_date').in('id',crowded):null;
 if(starts?.error)throw new Error('학생 시작일을 확인하지 못했습니다.');
 const since=new Map((starts?.data??[]).map(s=>[s.id as string,s.first_start_date as string|null]));
 // 한 시간에 수업이 둘이면 수업별로 나눠 짝을 찾는다.
 const lessons=[...meetings.values()].flatMap(ids=>ids.size>2?splitLessons([...ids],id=>({id,plan:planById.get(id),since:since.get(id)})):[[...ids]]);
 for(const ids of lessons)for(const id of ids){
  if(!together.has(id))together.set(id,new Map());
  for(const other of ids)if(other!==id)together.get(id)!.set(other,(together.get(id)!.get(other)??0)+1);
 }
 const groups:string[][]=[];
 for(const id of [...together.keys()].sort()){
  if(assigned.has(id))continue;
  const partner=[...(together.get(id)??new Map()).entries()].filter(([other,count])=>(count>=2||(together.get(id)?.size===1&&together.get(other)?.size===1))&&!assigned.has(other)&&planById.get(id)?.startsWith('pair_')&&planById.get(other)?.startsWith('pair_')).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0];
  const ids=partner?[id,partner].sort():[id];
  ids.forEach(value=>assigned.add(value));groups.push(ids);
 }
 for(const ids of groups){
  const groupSlots=[...slots.entries()].filter(([,members])=>ids.every(id=>members.has(id))).sort((a,b)=>Math.min(...ids.map(id=>b[1].get(id)??0))-Math.min(...ids.map(id=>a[1].get(id)??0))).map(([key])=>key);
  const label=groupSlots.map(key=>{const [day,time]=key.split('|');return `${weekdays[Number(day)]} ${time}`}).slice(0,2).join(' · ')||'시간표 배정';
  const result=await client.from('learning_classes').insert({month:`${month}-01`,name:label,student_ids:ids});
  // Concurrent page loads can both try to create the same class; the database guard keeps one.
  if(result.error&&result.error.code!=='P0001')throw new Error('시간표 반 배정을 저장하지 못했습니다.');
 }
}
