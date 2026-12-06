import { Fragment } from 'react';
import ActionForm from './ActionForm';
import ExportPlan from './ExportPlan';
import { savePlan } from './actions';
import styles from '../admin/admin.module.css';

type Session={id:string;student_id:string;lesson_date:string;start_time:string;teacher_name:string};
type Plan={class_id:string;lesson_date:string;start_time:string;teacher_name:string;topic:string;content:string;preparation:string};
type ClassRow={id:string;name:string;student_ids:string[];notice:string};
const weekdayNames=['일','월','화','수','목','금','토'];
const weekStart=(date:string)=>{const d=new Date(`${date}T12:00:00Z`);d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10)};
const addDays=(date:string,days:number)=>{const d=new Date(`${date}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)};

export default function CurriculumCalendar({month,classes,sessions,plans,names,editor}:{month:string;classes:ClassRow[];sessions:Session[];plans:Plan[];names:Map<string,string>;editor:{admin:boolean;teacher:string|null}}){
 return <section className={styles.block}><h2>{month} 월간 커리큘럼</h2>{!classes.length&&<p>이번 달에 배정된 반이 없습니다.</p>}
 {classes.map(c=>{
  const lessons=sessions.filter(s=>s.lesson_date.startsWith(month)&&c.student_ids.includes(s.student_id));
  const unique=[...new Map(lessons.map(s=>[`${s.lesson_date}|${s.start_time}|${s.teacher_name}`,s])).values()].sort((a,b)=>a.lesson_date.localeCompare(b.lesson_date)||a.start_time.localeCompare(b.start_time));
  const days=[...new Set(unique.map(s=>new Date(`${s.lesson_date}T12:00:00Z`).getUTCDay()))].sort((a,b)=>(a+6)%7-(b+6)%7);
  const weeks:string[]=[];
  const end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10);
  for(let week=weekStart(`${month}-01`);week<end;week=addDays(week,7))weeks.push(week);
  const rows=unique.map(s=>{const p=plans.find(p=>p.class_id===c.id&&p.lesson_date===s.lesson_date&&p.start_time===s.start_time&&p.teacher_name===s.teacher_name);return {date:s.lesson_date,time:s.start_time.slice(0,5),teacher:s.teacher_name,topic:p?.topic??'',content:p?.content??'',preparation:p?.preparation??''};});
  const displayName=`${c.student_ids.map(id=>names.get(id)??'학생').join(', ')} (${c.name})`;
  return <details key={c.id} style={{border:'1px solid #eadde5',borderRadius:12,padding:14,margin:'12px 0'}}><summary style={{cursor:'pointer',fontWeight:800,fontSize:18}}>{displayName}</summary>
   <div style={{paddingTop:16}}><h3 style={{margin:'0 0 8px'}}>{Number(month.slice(5))}월 수업 계획</h3><ExportPlan name={displayName} month={month} notice={c.notice} rows={rows}/>{c.notice&&<p style={{whiteSpace:'pre-wrap'}}>반 안내: {c.notice}</p>}
   {!unique.length?<p>시간표에 수업을 먼저 배정해 주세요.</p>:<div style={{overflowX:'auto',marginTop:14}}><table style={{borderCollapse:'collapse',width:'100%',minWidth:Math.max(640,days.length*230)}}><tbody>
    {weeks.map((week,weekIndex)=><Fragment key={week}>
      <tr key={`${week}-date`} style={{background:'#e7e4e7'}}><th style={cellStyle}>교육일 · {weekIndex+1}주</th>{days.map(day=>{const date=addDays(week,(day+6)%7);return <th key={day} style={cellStyle}>{date.startsWith(month)?`${Number(month.slice(5))}월 ${Number(date.slice(8))}일`:''}</th>})}</tr>
      <tr key={`${week}-day`}><th style={cellStyle}>요일</th>{days.map(day=><th key={day} style={cellStyle}>{weekdayNames[day]}</th>)}</tr>
      <tr key={`${week}-content`}><th style={cellStyle}>트레이닝 내용</th>{days.map(day=>{const date=addDays(week,(day+6)%7),items=unique.filter(s=>s.lesson_date===date);return <td key={day} style={{...cellStyle,verticalAlign:'top',minHeight:110}}>{items.length?items.map(s=>{const p=plans.find(p=>p.class_id===c.id&&p.lesson_date===s.lesson_date&&p.start_time===s.start_time&&p.teacher_name===s.teacher_name),canEdit=editor.admin||s.teacher_name===editor.teacher;return <div key={s.id} style={{padding:'5px 0'}}>{canEdit?<ActionForm action={savePlan}><input type="hidden" name="classId" value={c.id}/><input type="hidden" name="sessionId" value={s.id}/><label style={labelStyle}>주제<input className={styles.input} name="topic" maxLength={120} defaultValue={p?.topic??''}/></label><label style={labelStyle}>수업 내용<textarea className={styles.input} name="content" rows={4} maxLength={2000} defaultValue={p?.content??''}/></label><label style={labelStyle}>준비물·과제<input className={styles.input} name="preparation" maxLength={500} defaultValue={p?.preparation??''}/></label><button className={styles.btn}>저장</button></ActionForm>:<><strong>{p?.topic||'미작성'}</strong><p style={{whiteSpace:'pre-wrap'}}>{p?.content??''}</p>{p?.preparation&&<small>준비물·과제: {p.preparation}</small>}</>}</div>}):<span style={{color:'#978c94'}}>수업 없음</span>}</td>})}</tr>
      <tr key={`${week}-teacher`}><th style={cellStyle}>트레이너</th>{days.map(day=>{const date=addDays(week,(day+6)%7);return <td key={day} style={cellStyle}>{unique.filter(s=>s.lesson_date===date).map(s=>s.teacher_name).join(' · ')}</td>})}</tr>
    </Fragment>)}
   </tbody></table></div>}</div>
  </details>;
 })}</section>;
}
const cellStyle={border:'1px solid #7d777c',padding:8,textAlign:'center' as const,color:'#221d21'};
const labelStyle={display:'grid',gap:4,fontSize:12,textAlign:'left' as const};
