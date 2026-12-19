import { privateCycle } from '@/lib/private-tuition';
type Pack={starts_on:string};
type Session={id:string;lesson_date:string;start_time:string};
type Attendance={status:string;deduct:boolean|null};
export function privatePaymentSchedule(first:string|null,packages:Pack[],sessions:Session[],attendance:Map<string,Attendance>){
 const ordered=[...packages].sort((a,b)=>a.starts_on.localeCompare(b.starts_on));
 const active=ordered.find((p,i)=>sessions.filter(s=>s.lesson_date>=p.starts_on&&(!ordered[i+1]||s.lesson_date<ordered[i+1].starts_on)&&attendance.get(s.id)?.deduct===true&&attendance.get(s.id)?.status!=='closure').length<4)??ordered.at(-1);
 const latest=active?.starts_on;
 const next=ordered.find(p=>latest&&p.starts_on>latest)?.starts_on;
 const cycle=latest??first;
 const legacyCycle=privateCycle(first,latest);
 if(!latest)return {cycle,legacyCycle,due:first,projected:false};
 const eligible=sessions.filter(s=>s.lesson_date>=latest&&(!next||s.lesson_date<next)).sort((a,b)=>a.lesson_date.localeCompare(b.lesson_date)||a.start_time.localeCompare(b.start_time)||a.id.localeCompare(b.id))
  .filter(s=>{const a=attendance.get(s.id);return !a||(a.status!=='closure'&&a.deduct===true);});
 const fourth=eligible[3];
 return {cycle,legacyCycle,due:fourth?.lesson_date??null,projected:!!fourth&&!attendance.get(fourth.id)};
}
export function privateEffectiveDue(cycle:string|null,fallback:string|null,overrides:{cycle_on:string;due_on:string}[],requests:{due_on:string;requested_due_on:string;status:string}[],legacyCycle?:string|null){
 return (cycle?overrides.find(r=>r.cycle_on===cycle)?.due_on??requests.find(r=>r.due_on===cycle&&r.status==='approved')?.requested_due_on:null)??(legacyCycle?overrides.find(r=>r.cycle_on===legacyCycle)?.due_on??requests.find(r=>r.due_on===legacyCycle&&r.status==='approved')?.requested_due_on:null)??fallback;
}
