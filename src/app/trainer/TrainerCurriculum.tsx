import { db } from '@/lib/supabase';
import CurriculumCalendar from '../learning/CurriculumCalendar';
import { syncLearningClasses } from '@/lib/sync-learning-classes';

type Session={id:string;student_id:string;lesson_date:string;start_time:string;teacher_name:string;coaching_students:{name:string}|null};
export default async function TrainerCurriculum({month,teacherName,sessions}:{month:string;teacherName:string;sessions:Session[]}){
 const first=`${month}-01`,next=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10);
 const allStudents=await db().from('coaching_students').select('id,lesson_plan').neq('status','archived').limit(5000);
 if(allStudents.error)throw new Error('학생 정보를 불러오지 못했습니다.');
 await syncLearningClasses(month,sessions,allStudents.data??[]);
 const [classesResult,plansResult]=await Promise.all([
  db().from('learning_classes').select('id,name,student_ids,notice').eq('month',first).order('name'),
  db().from('learning_plans').select('class_id,lesson_date,start_time,teacher_name,topic,content,preparation').gte('lesson_date',first).lt('lesson_date',next),
 ]);
 if(classesResult.error||plansResult.error)throw new Error('월간 커리큘럼을 불러오지 못했습니다.');
 const monthSessions=sessions.filter(s=>s.lesson_date.startsWith(month));
 const classes=(classesResult.data??[]).filter(c=>monthSessions.some(s=>s.teacher_name===teacherName&&c.student_ids.includes(s.student_id)));
 const names=new Map(sessions.map(s=>[s.student_id,s.coaching_students?.name??'학생']));
 return <CurriculumCalendar month={month} classes={classes} sessions={monthSessions} plans={plansResult.data??[]} names={names} privateIds={new Set((allStudents.data??[]).filter(s=>s.lesson_plan?.startsWith('one_')).map(s=>s.id))} editor={{admin:false,teacher:teacherName}}/>;
}
