'use client';
import { useState } from 'react';
import ActionForm from '../learning/ActionForm';
import AttendanceStatusFields from '../learning/AttendanceStatusFields';
import QuickAbsenceButton from '../learning/QuickAbsenceButton';
import { saveTrainerScheduleAttendance } from './actions';
import styles from '../admin/admin.module.css';

type Session={id:string;student_id:string;lesson_date:string;start_time:string;end_time:string;teacher_name:string;coaching_students:{name:string;lesson_plan:string|null}|null};
const plans:Record<string,string>={one_lead:'1:1 대표',one_team:'1:1 소속',pair_once:'2:1 주 1회',pair_twice:'2:1 주 2회'};
const localDate=(date:Date)=>date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
type Attendance={status:string;reason:string;deduct:boolean|null};
export default function TrainerSchedule({month,sessions,ownedIds,teacherName,attendance,closedIds}:{month:string;sessions:Session[];ownedIds:string[];teacherName:string;attendance:Record<string,Attendance>;closedIds:string[]}){
 const [view,setView]=useState<'week'|'month'>('week');
 const [week,setWeek]=useState(0);
 const current=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
 const base=new Date((current.startsWith(month)?current:month+'-01')+'T12:00:00');
 base.setDate(base.getDate()-(base.getDay()+6)%7+week*7);
 const days=Array.from({length:7},(_,i)=>{const day=new Date(base);day.setDate(day.getDate()+i);return localDate(day)});
 const monthDays=Array.from({length:new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate()},(_,i)=>month+'-'+String(i+1).padStart(2,'0'));
 const hours=[...new Set([...Array.from({length:12},(_,i)=>String(i+10).padStart(2,'0')+':00'),...sessions.map(s=>s.start_time.slice(0,5))])].sort();
 const owned=new Set(ownedIds);
 const closed=new Set(closedIds);
 const downloadWeek=()=>{
  const canvas=document.createElement('canvas');
  const left=96,top=145,column=226;
  const rowHeights=hours.map(hour=>Math.max(112,14+46*Math.max(...days.map(day=>sessions.filter(s=>s.lesson_date===day&&s.start_time.startsWith(hour)).length))));
  const rowTops=rowHeights.map((_,row)=>top+rowHeights.slice(0,row).reduce((sum,height)=>sum+height,0));
  canvas.width=left+column*7;canvas.height=top+rowHeights.reduce((sum,height)=>sum+height,0)+30;
  const ctx=canvas.getContext('2d');if(!ctx)return;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#2d1727';ctx.font='bold 30px sans-serif';ctx.fillText('주간 수업 시간표',30,43);
  ctx.font='20px sans-serif';ctx.fillText(days[0]+' ~ '+days[6],30,78);
  days.forEach((day,i)=>{const x=left+i*column;ctx.fillStyle='#fdf0f7';ctx.fillRect(x,top-38,column,38);ctx.fillStyle='#342130';ctx.font='bold 17px sans-serif';ctx.fillText(day.slice(5)+' ('+'일월화수목금토'[new Date(day+'T12:00:00').getDay()]+')',x+9,top-12);});
  hours.forEach((hour,row)=>{const y=rowTops[row];ctx.fillStyle='#422a3a';ctx.font='bold 18px sans-serif';ctx.fillText(hour,10,y+31);days.forEach((day,i)=>{const x=left+i*column;ctx.strokeStyle='#ddd2d9';ctx.strokeRect(x,y,column,rowHeights[row]);const items=sessions.filter(s=>s.lesson_date===day&&s.start_time.startsWith(hour));items.forEach((s,index)=>{const cy=y+8+index*46;ctx.fillStyle=s.teacher_name==='김유리 T'?'#2563eb':'#ec4899';ctx.fillRect(x+7,cy,5,40);ctx.fillStyle='#32202d';ctx.font='bold 15px sans-serif';ctx.fillText((s.coaching_students?.name??'학생').slice(0,15),x+18,cy+17);ctx.font='12px sans-serif';ctx.fillText(s.teacher_name+' · '+(plans[s.coaching_students?.lesson_plan??'']??'수업'),x+18,cy+35);});});});
  const link=document.createElement('a');link.href=canvas.toDataURL('image/png');link.download=`주간시간표_${days[0]}_${days[6]}.png`;link.click();
 };
 const card=(items:Session[])=><div style={{display:'grid',gap:3}}>{items.map(s=>{const a=attendance[s.id];const editable=owned.has(s.student_id)&&s.teacher_name===teacherName;const name=s.coaching_students?.name??'학생';return <div key={s.id} style={{borderLeft:'4px solid '+(closed.has(s.id)?'#9ca3af':s.teacher_name==='김유리 T'?'#2563eb':'#ec4899'),background:closed.has(s.id)?'#e5e7eb':s.teacher_name==='김유리 T'?'#eff6ff':'#fff1f7',padding:6,borderRadius:7,fontSize:12}}><span>{s.start_time.slice(0,5)} </span>{editable?<><details><summary style={{cursor:'pointer',fontWeight:700}}>{name} · {a?({present:'출석',late:'지각',absent:'결석',canceled:'취소',closure:'학원 휴강'}[a.status]??a.status):'출결 미입력'}</summary><ActionForm action={saveTrainerScheduleAttendance}><input type="hidden" name="sessionId" value={s.id}/><AttendanceStatusFields initialStatus={a?.status??'present'} initialReason={a?.reason??''}/>{a?.status==='canceled'&&a.deduct===null&&<small>취소 차감 여부는 관리자가 결정합니다.</small>}<button>출결 저장</button></ActionForm></details><QuickAbsenceButton sessionId={s.id} lessonPlan={s.coaching_students?.lesson_plan??null} trainer/></>:<strong>{name}</strong>}<br/>{s.teacher_name} · {plans[s.coaching_students?.lesson_plan??'']??'수업'}</div>})}</div>;
 return <section className={styles.block}><h2>{month} 전체 시간표</h2><p>모든 학생의 배정 수업을 볼 수 있습니다. 출결은 담당 학생의 본인 수업에만 입력할 수 있습니다.</p><div className={styles.summary}><button className={styles.btn} onClick={()=>setView('week')}>주간</button><button className={styles.btn} onClick={()=>setView('month')}>월간</button>{view==='week'&&<><button className={styles.btn} onClick={downloadWeek}>주간 시간표 다운로드</button><button className={styles.btn} onClick={()=>setWeek(w=>w-1)}>이전 주</button><strong>{days[0]} ~ {days[6]}</strong><button className={styles.btn} onClick={()=>setWeek(w=>w+1)}>다음 주</button></>}</div>
 {view==='week'?<div style={{overflowX:'auto'}}><div style={{display:'grid',gridTemplateColumns:'68px repeat(7,minmax(145px,1fr))',minWidth:1100,border:'1px solid #e8dfe5',borderRadius:12,background:'#fff'}}><strong style={{padding:12}}>시간</strong>{days.map(day=><strong key={day} style={{padding:12,background:'#fcf5f9'}}>{day.slice(5)} ({'일월화수목금토'[new Date(day+'T12:00:00').getDay()]})</strong>)}{hours.map(hour=><div key={hour} style={{display:'contents'}}><strong style={{padding:12,borderTop:'1px solid #e8dfe5'}}>{hour}</strong>{days.map(day=><div key={day} style={{minHeight:90,padding:7,borderTop:'1px solid #e8dfe5',borderLeft:'1px solid #e8dfe5'}}>{card(sessions.filter(s=>s.lesson_date===day&&s.start_time.startsWith(hour)))}</div>)}</div>)}</div></div>:<div style={{display:'grid',gridTemplateColumns:'repeat(7,minmax(0,1fr))',gap:5,background:'#fff',borderRadius:12,padding:6}}>{['월','화','수','목','금','토','일'].map(d=><strong key={d} style={{textAlign:'center'}}>{d}</strong>)}{Array.from({length:(new Date(month+'-01T12:00:00').getDay()+6)%7},(_,i)=><div key={i}/>)}{monthDays.map(day=><div key={day} style={{minHeight:110,padding:6,border:'1px solid #eadce5',borderRadius:8}}><strong>{Number(day.slice(-2))}</strong>{card(sessions.filter(s=>s.lesson_date===day))}</div>)}</div>}
 {!sessions.length&&<p>해당 월에 배정된 수업이 없습니다.</p>}</section>;
}
