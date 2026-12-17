import { privateCycle } from '@/lib/private-tuition';
type Pack={starts_on:string};
type Session={id:string;lesson_date:string;start_time:string};
type Attendance={status:string;deduct:boolean|null};
export function privatePaymentSchedule(first:string|null,packages:Pack[],sessions:Session[],attendance:Map<string,Attendance>){
 const latest=[...packages].sort((a,b)=>a.starts_on.localeCompare(b.starts_on)).at(-1)?.starts_on;
 const cycle=privateCycle(first,latest)??latest??first;
 if(!latest)return {cycle,due:first,projected:false};
 const eligible=sessions.filter(s=>s.lesson_date>=latest).sort((a,b)=>a.lesson_date.localeCompare(b.lesson_date)||a.start_time.localeCompare(b.start_time)||a.id.localeCompare(b.id))
  .filter(s=>{const a=attendance.get(s.id);return !a||(a.status!=='closure'&&a.deduct===true);});
 const fourth=eligible[3];
 return {cycle,due:fourth?.lesson_date??null,projected:!!fourth&&!attendance.get(fourth.id)};
}
export function privateEffectiveDue(cycle:string|null,fallback:string|null,overrides:{cycle_on:string;due_on:string}[],requests:{due_on:string;requested_due_on:string;status:string}[]){
 return (cycle?overrides.find(r=>r.cycle_on===cycle)?.due_on??requests.find(r=>r.due_on===cycle&&r.status==='approved')?.requested_due_on:null)??fallback;
}
