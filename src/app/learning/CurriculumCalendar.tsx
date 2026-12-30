import ClassDetails from './ClassDetails';
import CurriculumEditor, { type Cell } from './CurriculumEditor';
import { readAll } from '@/lib/read-all';
import { loadCurriculumHelp } from '@/lib/curriculum-help';
import { db } from '@/lib/supabase';
import { loadSetNeighbors } from '@/lib/curriculum-rounds';
import styles from '../admin/admin.module.css';
import plan from './curriculum.module.css';

type Session={id:string;student_id:string;lesson_date:string;start_time:string;teacher_name:string};
type Plan={class_id:string;lesson_date:string;start_time:string;teacher_name:string;content:string};
type ClassRow={id:string;name:string;student_ids:string[];notice:string};

export default async function CurriculumCalendar({month,classes,sessions,plans,names,privateIds,editor,students=[]}:{month:string;classes:ClassRow[];sessions:Session[];plans:Plan[];names:Map<string,string>;privateIds:Set<string>;editor:{admin:boolean;teacher:string|null};students?:{id:string;name:string}[]}){
 const isPrivate=(c:ClassRow)=>c.student_ids.length===1&&privateIds.has(c.student_ids[0]);
 const [help,skipped]=await Promise.all([
  loadCurriculumHelp(month,classes.flatMap(c=>c.student_ids),editor.admin?null:editor.teacher??''),
  readAll<{session_id:string;status:string}>((a,b)=>db().from('lesson_attendance').select('session_id,status').eq('deduct',false).order('session_id').range(a,b)),
 ]);
 if(skipped.error)throw new Error('출결을 불러오지 못했습니다.');
 const skippedIds=new Set(skipped.data.map(row=>row.session_id)),closedIds=new Set(skipped.data.filter(row=>row.status==='closure').map(row=>row.session_id));
 const neighbors=await loadSetNeighbors(month,classes.filter(isPrivate).map(c=>c.student_ids[0]),skippedIds);
 return <section className={styles.block}><h2>{month} 월간 커리큘럼</h2>{!classes.length&&<p>이번 달에 배정된 반이 없습니다.</p>}
 {classes.map(c=>{
  const lessons=sessions.filter(s=>s.lesson_date.startsWith(month)&&c.student_ids.includes(s.student_id));
  const unique=[...new Map(lessons.map(s=>[`${s.lesson_date}|${s.start_time}|${s.teacher_name}`,s])).values()].sort((a,b)=>a.lesson_date.localeCompare(b.lesson_date)||a.start_time.localeCompare(b.start_time));
  const solo=isPrivate(c);
  const all:Cell[]=unique.map(s=>({id:s.id,date:s.lesson_date,time:s.start_time.slice(0,5),teacher:s.teacher_name,canEdit:editor.admin||s.teacher_name===editor.teacher,closed:lessons.filter(l=>l.lesson_date===s.lesson_date&&l.start_time===s.start_time&&l.teacher_name===s.teacher_name).every(l=>closedIds.has(l.id)),content:plans.find(p=>p.class_id===c.id&&p.lesson_date===s.lesson_date&&p.start_time===s.start_time&&p.teacher_name===s.teacher_name)?.content??''}));
  // 1:1은 휴강과 차감하지 않은 취소를 보여 주지 않는다. 직접 '휴강'이라고 적은 칸은 다시 고칠 수 있게 입력 화면에만 남긴다.
  const cells=!solo?all:all.filter(cell=>!skippedIds.has(cell.id));
  const near=solo?neighbors.get(c.student_ids[0]):undefined;
  const extra=(list:NonNullable<typeof near>['before'])=>list.map(l=>({...l,canEdit:editor.admin||l.teacher===editor.teacher,closed:false}));
  const displayName=c.student_ids.map(id=>names.get(id)??'학생').join(', ');
  const filled=cells.filter(cell=>cell.content).length;
  return <details key={c.id} className={plan.card}><summary><span>{displayName}<small>{c.name}</small></span><em data-done={cells.length>0&&filled===cells.length||undefined}>{filled}/{cells.length}회 작성</em></summary>
   <div className={plan.body}>{editor.admin&&<ClassDetails id={c.id} name={c.name} month={month} ids={c.student_ids} notice={c.notice} students={students}/>}
   <CurriculumEditor classId={c.id} name={displayName} month={month} notice={c.notice} cells={cells} before={extra(near?.before??[])} after={extra(near?.after??[])} used={solo?near?.used??0:null}
    sources={help.sources.filter(source=>source.classId!==c.id).map(source=>({id:source.classId,label:`${Number(source.month.slice(5))}월 ${source.studentIds.map(id=>help.names.get(id)??'학생').join(', ')} · ${source.contents.length}회`,contents:source.contents,own:source.studentIds.some(id=>c.student_ids.includes(id))})).sort((a,b)=>Number(b.own)-Number(a.own))}
    phrases={help.phrases} nextPlans={c.student_ids.flatMap(id=>{const text=help.nextPlans.get(id);return text?[{name:names.get(id)??'학생',text}]:[];})}/></div>
  </details>;
 })}</section>;
}
