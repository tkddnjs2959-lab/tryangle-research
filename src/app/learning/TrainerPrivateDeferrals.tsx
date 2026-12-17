import { db } from '@/lib/supabase';
import { recurringTuitionDue, privateAnchors } from '@/lib/tuition-recurring';
import { nextPrivateDue, privateCycle } from '@/lib/private-tuition';
import PrivateDeferralForm, { type PrivateDeferral } from './PrivateDeferralForm';
export default async function TrainerPrivateDeferrals({students}:{students:{id:string;name:string;lesson_plan:string|null;first_start_date:string|null}[]}){
 const privateStudents=students.filter(s=>['one_lead','one_team'].includes(s.lesson_plan??''));
 if(!privateStudents.length)return null;
 const ids=privateStudents.map(s=>s.id);
 const [p,d,o]=await Promise.all([
   db().from('lesson_packages').select('student_id,starts_on').in('student_id',ids).order('starts_on',{ascending:false}).limit(10000),
   db().from('private_tuition_deferrals').select('id,student_id,due_on,requested_due_on,reason,status').in('student_id',ids).limit(10000),
   db().from('tuition_due_overrides').select('student_id,cycle_on,due_on').eq('kind','private').in('student_id',ids).limit(10000)
 ]);
 if(p.error||d.error||o.error)throw new Error('1:1 연기 요청을 불러오지 못했습니다.');
 const records=(d.data??[]) as PrivateDeferral[];
 return <section><h3>1:1 납부 연기 요청</h3>{privateStudents.map(s=>{
   const latest=(p.data??[]).find(x=>x.student_id===s.id)?.starts_on;
   const due=privateCycle(s.first_start_date,latest);
   const effective=recurringTuitionDue(due,nextPrivateDue(s.first_start_date,latest),privateAnchors((o.data??[]).filter(r=>r.student_id===s.id),records.filter(r=>r.student_id===s.id)));
   return <details key={s.id}><summary>{s.name} · {effective??'첫 수업일 미등록'}</summary><PrivateDeferralForm studentId={s.id} dueOn={due} record={records.find(r=>r.student_id===s.id&&r.due_on===due)}/></details>;
 })}</section>;
}
