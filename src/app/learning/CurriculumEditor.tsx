'use client';
import { useEffect, useState } from 'react';
import ActionForm from './ActionForm';
import ExportPlan from './ExportPlan';
import { savePlans } from './actions';
import { addDays, fourLessonSets, isClosureText, weekdayNames, weekdayOf } from '@/lib/lesson-format';
import lessons from '../lessons/lessons.module.css';
import plan from './curriculum.module.css';

export type Cell={id:string;date:string;time:string;teacher:string;canEdit:boolean;content:string;/** 출결에 학원 휴강으로 기록된 수업 */closed:boolean};
type Source={id:string;label:string;contents:string[];own:boolean};

/** 빈 줄이 있으면 빈 줄로, 없으면 한 줄씩 나눈다. 앞의 '1주차', '2회차', '3.' 같은 번호는 뺀다. */
export function splitPlan(text:string){
 const clean=text.replace(/\r/g,'').trim();
 return clean.split(/\n[ \t]*\n/.test(clean)?/\n(?:[ \t]*\n)+/:/\n/).map(part=>part.trim().replace(/^\d{1,2}\s*(?:(?:주차|회차)\s*[:.)-]?|[.)])\s*/,'').trim()).filter(Boolean);
}

export default function CurriculumEditor({classId,name,month,notice,cells:own,before=[],after=[],used,sources,phrases,nextPlans}:{classId:string;name:string;month:string;notice:string;cells:Cell[];/** 1:1에서 첫 묶음의 지난달 수업과, 마지막 묶음을 4회로 채울 다음 달 수업 */before?:Cell[];after?:Cell[];/** 1:1에서 before 앞에 진행한 횟수(4의 배수). 2:1은 null */used:number|null;sources:Source[];phrases:string[];nextPlans:{name:string;text:string}[]}){
 const [edits,setEdits]=useState<Record<string,string>>({});
 const [focused,setFocused]=useState('');
 const [source,setSource]=useState(sources[0]?.id??'');
 const [pasted,setPasted]=useState('');
 const [message,setMessage]=useState('');
 const text=(cell:Cell)=>edits[cell.id]??cell.content;
 const closed=(cell:Cell)=>cell.closed||isClosureText(text(cell));
 // 1:1은 달이 바뀌어도 묶음마다 1~4회차가 되도록 앞뒤 달 수업을 이어 붙인다.
 const cells=[...before,...own];
 if(used!==null&&own.length){let count=cells.filter(cell=>!closed(cell)).length;for(const cell of after){if(count%4===0)break;cells.push(cell);if(!closed(cell))count++;}}
 const sets=used===null?[]:fourLessonSets(cells,used,closed);
 const roundOf=(cell:Cell)=>sets.flat().find(item=>item.lesson===cell)?.round;
 const changed=cells.filter(cell=>cell.canEdit&&text(cell).trim()!==cell.content);
 const empty=cells.filter(cell=>cell.canEdit&&!text(cell).trim());
 const unsaved=changed.length>0;
 useEffect(()=>{if(!unsaved)return;const warn=(event:BeforeUnloadEvent)=>event.preventDefault();window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[unsaved]);

 const fill=(contents:string[])=>{
  const pairs=empty.slice(0,contents.length).map((cell,index)=>[cell.id,contents[index]]);
  setEdits(previous=>({...previous,...Object.fromEntries(pairs)}));
  setMessage(!pairs.length?'채울 빈칸이나 넣을 내용이 없습니다.':`빈칸 ${pairs.length}개를 채웠습니다. 확인하고 저장해 주세요.${contents.length>pairs.length?` 남은 내용 ${contents.length-pairs.length}개는 넣지 않았습니다.`:''}`);
  return pairs.length;
 };
 const insert=(phrase:string)=>{
  const target=cells.find(cell=>cell.id===focused&&cell.canEdit)??empty[0];
  if(!target){setMessage('넣을 칸을 먼저 눌러 주세요.');return;}
  setEdits(previous=>({...previous,[target.id]:[(previous[target.id]??target.content).trim(),phrase].filter(Boolean).join('\n').slice(0,2000)}));
  setFocused(target.id);
  setMessage(`${roundOf(target)??`${Number(target.date.slice(5,7))}/${Number(target.date.slice(8))}`} 칸에 넣었습니다.`);
 };

 const days=[...new Set(cells.map(cell=>weekdayOf(cell.date)))].sort((a,b)=>(a+6)%7-(b+6)%7);
 const first=`${month}-01`,end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10);
 // 수업 요일이 모두 다른 달에 있는 주는 빈 표가 되므로 뺀다.
 const weeks:string[]=[];
 for(let week=addDays(first,-((weekdayOf(first)+6)%7));week<end;week=addDays(week,7))if(days.some(day=>addDays(week,(day+6)%7).startsWith(month)))weeks.push(week);
 const on=(week:string,day:number)=>cells.filter(cell=>cell.date===addDays(week,(day+6)%7));
 const trainers=(items:Cell[])=>[...new Set(items.filter(cell=>!closed(cell)).map(cell=>cell.teacher))].join(' · ');
 const editable=cells.some(cell=>cell.canEdit);
 const input=(cell:Cell)=>cell.canEdit?<textarea className={`${plan.cell} ${changed.includes(cell)?plan.changed:''}`} placeholder="내용 적기" aria-label={`${roundOf(cell)??`${cell.date} ${cell.time}`} 수업 내용`} rows={3} maxLength={2000} value={text(cell)} onFocus={()=>setFocused(cell.id)} onChange={event=>{const next=event.target.value;setEdits(previous=>({...previous,[cell.id]:next}));}}/>:<p style={{whiteSpace:'pre-wrap'}}>{cell.content||'미작성'}</p>;

 return <>
  <div className={plan.title}><h3>{Number(month.slice(5))}월 수업 계획</h3><ExportPlan name={name} month={month} notice={notice} used={used} rows={cells.map(cell=>({...cell,content:text(cell),closed:closed(cell)}))}/></div>
  {notice&&<p className={plan.notice}><b>반 안내</b>{notice}</p>}
  {!cells.length?<p>시간표에 수업을 먼저 배정해 주세요.</p>:<>
   {editable&&<div className={plan.help}>
    {sources.length>0&&<div className={plan.row}><label>다른 커리큘럼 불러오기<select value={source} onChange={event=>setSource(event.target.value)}>{sources.map(item=><option key={item.id} value={item.id}>{item.own?'이 학생 · ':''}{item.label}</option>)}</select></label><button type="button" className={plan.button} onClick={()=>fill(sources.find(item=>item.id===source)?.contents??[])}>빈칸에 넣기</button></div>}
    <details><summary>한 달 치 붙여넣기</summary><div className={plan.row}><label>수업 한 번에 한 줄씩 적어 주세요. 한 수업에 여러 줄을 쓰려면 수업 사이에 빈 줄을 넣습니다.<textarea rows={5} value={pasted} onChange={event=>setPasted(event.target.value)} placeholder={['발성과 호흡','카메라 시선','대본 읽기'].map((line,index)=>`${index+1}${used!==null?'회차':'주차'} ${line}`).join('\n')}/></label><button type="button" className={plan.button} disabled={!pasted.trim()} onClick={()=>{if(fill(splitPlan(pasted)))setPasted('');}}>빈칸에 차례로 넣기</button></div></details>
    {(nextPlans.length>0||phrases.length>0)&&<div><p className={lessons.hint}>칸을 누른 다음 문구를 누르면 그 칸에 들어갑니다.</p><div className={plan.chips}>
     {nextPlans.map(item=><button type="button" key={item.name} className={plan.next} onClick={()=>insert(item.text)}><small>{item.name} 일지의 다음 계획</small>{item.text}</button>)}
     {phrases.map(phrase=><button type="button" key={phrase} onClick={()=>insert(phrase)}>{phrase}</button>)}
    </div></div>}
    {message&&<p role="status" className={plan.message}>{message}</p>}
   </div>}
   {used!==null?<><table className={`${plan.table} ${plan.rounds}`}>{sets.map(set=><tbody key={set[0].lesson.id}>
    <tr className={plan.dates}><th scope="col">회차</th><th scope="col">트레이닝 내용</th></tr>
    {set.map(({lesson,round})=><tr key={lesson.id}><th scope="row">{round}{!lesson.date.startsWith(month)&&<small>{Number(lesson.date.slice(5,7))}월 수업</small>}</th><td className={plan.content}>{input(lesson)}</td></tr>)}
    <tr className={plan.trainers}><th scope="row">트레이너</th><td>{trainers(set.map(item=>item.lesson))}</td></tr>
   </tbody>)}</table><p className={lessons.hint}>결제 1번인 4회씩 나눕니다. 달이 바뀌는 묶음은 앞뒤 달 수업까지 함께 보여 주고, 어느 달에서 고쳐도 똑같이 저장됩니다.</p></>:<div className={plan.scroll}><table className={plan.table} style={{minWidth:Math.max(days.length>1?640:0,days.length*230)}}>
    {weeks.map((week,weekIndex)=><tbody key={week}>
     <tr className={plan.dates}><th scope="row">교육일<small>{weekIndex+1}주</small></th>{days.map(day=>{const date=addDays(week,(day+6)%7);return <th key={day}>{date.startsWith(month)?`${Number(month.slice(5))}월 ${Number(date.slice(8))}일`:''}</th>;})}</tr>
     <tr className={plan.weekdays}><th scope="row">요일</th>{days.map(day=><td key={day}>{weekdayNames[day]}</td>)}</tr>
     <tr><th scope="row">트레이닝 내용</th>{days.map(day=>{const items=on(week,day);return <td key={day} className={items.length?plan.content:plan.none}>{items.length?items.map(cell=><div key={cell.id}>{input(cell)}</div>):'수업 없음'}</td>;})}</tr>
     <tr className={plan.trainers}><th scope="row">트레이너</th>{days.map(day=><td key={day}>{trainers(on(week,day))}</td>)}</tr>
    </tbody>)}
   </table></div>}
   {editable&&<div className={plan.bar}><ActionForm action={savePlans} className={plan.save}>
    <input type="hidden" name="classId" value={classId}/>
    {changed.map(cell=><input key={cell.id} type="hidden" name={`content_${cell.id}`} value={text(cell)}/>)}
    <button className={plan.button} disabled={!unsaved}>{unsaved?`바뀐 ${changed.length}칸 모두 저장`:'바뀐 내용 없음'}</button>
    {unsaved&&<button type="button" className={plan.soft} onClick={()=>{setEdits({});setMessage('저장된 내용으로 되돌렸습니다.');}}>되돌리기</button>}
   </ActionForm></div>}
  </>}
 </>;
}
