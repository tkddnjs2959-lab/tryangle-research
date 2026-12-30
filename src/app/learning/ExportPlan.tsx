'use client';
import { fourLessonSets } from '@/lib/lesson-format';
import plan from './curriculum.module.css';
type Row={date:string;time:string;teacher:string;content:string;closed:boolean};
const weekdays=['일','월','화','수','목','금','토'];
const weekStart=(date:string)=>{const d=new Date(`${date}T12:00:00Z`);d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10)};
const addDays=(date:string,days:number)=>{const d=new Date(`${date}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)};
function wrap(ctx:CanvasRenderingContext2D,value:string,width:number){const lines:string[]=[];for(const paragraph of value.split('\n')){let line='';for(const char of paragraph){if(line&&ctx.measureText(line+char).width>width){lines.push(line);line='';}line+=char;}lines.push(line);}return lines;}
export default function ExportPlan({name,month,notice,used,rows:all}:{name:string;month:string;notice:string;used:number|null;rows:Row[]}){
 // 1:1은 휴강 없이 진행한 수업만 회차로 내보낸다.
 const solo=used!==null,rows=solo?all.filter(r=>!r.closed):all,sets=solo?fourLessonSets(rows,used,()=>false):[];
 // 이미지는 결제 한 번(4회)마다 한 장이다. 아직 아무것도 쓰지 않은 묶음은 빼고, 전부 비어 있으면 첫 묶음만 받는다.
 const written=sets.filter(set=>set.some(({lesson})=>lesson.content.trim())),images=written.length?written:sets.slice(0,1);
 const range=(set:typeof sets[number])=>set.length>1?`${parseInt(set[0].round)}~${set[set.length-1].round}`:set[0].round;
 const days=[...new Set(rows.map(r=>new Date(`${r.date}T12:00:00Z`).getUTCDay()))].sort((a,b)=>(a+6)%7-(b+6)%7);
 const weeks:string[]=[];const end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10);
 for(let week=weekStart(`${month}-01`);week<end;week=addDays(week,7))if(days.some(day=>addDays(week,(day+6)%7).startsWith(month)))weeks.push(week);
 const entries=(week:string,day:number)=>rows.filter(r=>r.date===addDays(week,(day+6)%7));
 const content=(items:Row[])=>items.map(r=>r.content||(r.closed?'휴강':'수업 내용 준비 중')).join('\n');
 // 휴강한 날은 회색으로 칠하고 트레이너를 적지 않는다.
 const closed=(items:Row[])=>items.length>0&&items.every(r=>r.closed);
 const trainers=(items:Row[])=>[...new Set(items.filter(r=>!r.closed).map(r=>r.teacher))].join(' · ');
 function download(part:typeof sets=[],suffix=''){
  if(!days.length)return;
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)return;
  // 표의 줄과 칸은 화면과 같다. 주마다 모서리가 둥근 표 하나로 그린다.
  const width=solo?1200:1800,margin=50,left=170,col=(width-margin*2-left)/days.length,gap=22,font='"Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  const dateHeight=54,trainerHeight=44,line=30,text=(size:number,weight=400)=>{ctx.font=`${weight} ${size}px ${font}`;};
  text(20);
  const blocks=weeks.map(week=>{const cells=days.map(day=>wrap(ctx,content(entries(week,day)),col-48));return {week,cells,height:Math.max(112,...cells.map(lines=>lines.length*line+40))};});
  const groups=part.map(set=>{const rounds=set.map(({lesson,round})=>{const lines=wrap(ctx,content([lesson]),width-margin*2-left-60);return {lesson,round,lines,height:Math.max(84,lines.length*line+40)};});return {rounds,height:dateHeight+rounds.reduce((sum,r)=>sum+r.height,0)+trainerHeight};});
  const tableHeight=solo?groups.reduce((sum,g)=>sum+g.height+gap,0):blocks.reduce((sum,b)=>sum+dateHeight+b.height+trainerHeight+gap,0);
  const noticeLines=notice?wrap(ctx,notice,width-margin*2-60):[];
  canvas.width=width;canvas.height=160+tableHeight+(notice?noticeLines.length*line+110:28);
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.textBaseline='alphabetic';ctx.fillStyle='#b8316a';text(24,700);ctx.fillText(`${Number(month.slice(5))}월 커리큘럼`,margin,62);
  ctx.fillStyle='#211b20';text(38,800);ctx.fillText(name,margin,112,width-margin*2);
  let y=145;
  const fill=(x:number,top:number,w:number,h:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x,top,w,h);};
  const centered=(value:string,x:number,top:number,w:number,h:number,color:string)=>{ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(value,x+w/2,top+h/2,w-20);};
  if(solo)for(const {rounds,height} of groups){
   const x0=margin,w=width-margin*2,x=x0+left;let top=y+dateHeight;
   ctx.save();ctx.beginPath();ctx.roundRect(x0,y,w,height,18);ctx.clip();
   fill(x0,y,left,height,'#fbf8f9');fill(x0,y,w,dateHeight,'#fbe9f0');
   text(18,700);centered('회차',x0,y,left,dateHeight,'#8c2450');centered('트레이닝 내용',x,y,w-left,dateHeight,'#8c2450');
   ctx.strokeStyle='#eadde4';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+height);ctx.stroke();
   for(const {lesson,round,lines,height:h} of rounds){
    ctx.beginPath();ctx.moveTo(x0,top);ctx.lineTo(x0+w,top);ctx.stroke();
    text(21,800);centered(round,x0,top,left,h,'#8c2450');
    text(20);lines.forEach((value,index)=>centered(value,x,top+h/2-lines.length*line/2+index*line,w-left,line,lesson.content?'#211b20':'#a3969d'));
    top+=h;
   }
   ctx.beginPath();ctx.moveTo(x0,top);ctx.lineTo(x0+w,top);ctx.stroke();
   text(18,700);centered('트레이너',x0,top,left,trainerHeight,'#776a71');text(18);centered(trainers(rounds.map(r=>r.lesson)),x,top,w-left,trainerHeight,'#5e5057');ctx.restore();
   ctx.strokeStyle='#eadde4';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(x0,y,w,height,18);ctx.stroke();
   y+=height+gap;
  }
  else for(const block of blocks){
   const x0=margin,w=width-margin*2,height=dateHeight+block.height+trainerHeight,body=y+dateHeight,foot=body+block.height;
   ctx.save();ctx.beginPath();ctx.roundRect(x0,y,w,height,18);ctx.clip();
   fill(x0,y,w,height,'#fff');fill(x0,y,left,height,'#fbf8f9');fill(x0,y,w,dateHeight,'#fbe9f0');
   text(18,700);centered('교육일',x0,y,left,dateHeight,'#8c2450');centered('트레이닝 내용',x0,body,left,block.height,'#776a71');centered('트레이너',x0,foot,left,trainerHeight,'#776a71');
   days.forEach((day,i)=>{
    const date=addDays(block.week,(day+6)%7),x=x0+left+i*col,items=entries(block.week,day),lines=block.cells[i],off=closed(items);
    if(!items.length)fill(x,body,col,block.height+trainerHeight,'#fcfafb');
    if(off){fill(x,y,col,dateHeight,'#dcd9dc');fill(x,body,col,block.height+trainerHeight,'#e8e6e8');}
    text(21,800);centered(date.startsWith(month)?`${Number(date.slice(8))}일 (${weekdays[day]})`:'',x,y,col,dateHeight,off?'#5f5a5e':'#8c2450');
    text(20);const firstY=body+block.height/2-lines.length*line/2;lines.forEach((value,index)=>centered(value,x,firstY+index*line,col,line,off?'#5f5a5e':items[0]?.content?'#211b20':'#a3969d'));
    text(18);centered(trainers(items),x,foot,col,trainerHeight,'#5e5057');
   });
   ctx.strokeStyle='#eadde4';ctx.lineWidth=1.5;ctx.beginPath();
   ctx.moveTo(x0,body);ctx.lineTo(x0+w,body);ctx.moveTo(x0,foot);ctx.lineTo(x0+w,foot);
   days.forEach((_,i)=>{const x=x0+left+i*col;ctx.moveTo(x,y);ctx.lineTo(x,y+height);});ctx.stroke();ctx.restore();
   ctx.strokeStyle='#eadde4';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(x0,y,w,height,18);ctx.stroke();
   y+=height+gap;
  }
  if(notice){ctx.fillStyle='#f8f3f5';ctx.beginPath();ctx.roundRect(margin,y,width-margin*2,noticeLines.length*line+68,18);ctx.fill();ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fillStyle='#9c2558';text(19,800);ctx.fillText('안내',margin+30,y+38);ctx.fillStyle='#211b20';text(20);noticeLines.forEach((value,i)=>ctx.fillText(value,margin+30,y+72+i*line,width-margin*2-60));}
  canvas.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`${month}-${name}-커리큘럼${suffix}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');
 }
 function print(){
  if(!days.length)return;const win=window.open('','_blank');if(!win)return;const doc=win.document;doc.title=`${month} ${name} 커리큘럼`;
  const style=doc.createElement('style');style.textContent='body{font:12px/1.6 Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;margin:22px;color:#211b20;print-color-adjust:exact;-webkit-print-color-adjust:exact}h1{font-size:20px}table{margin-bottom:16px;width:100%;border-collapse:collapse;table-layout:fixed;font-size:13px}td{word-break:keep-all;overflow-wrap:anywhere;border:1px solid #e3d3db;padding:9px;text-align:center;white-space:pre-wrap}td:first-child{width:96px;background:#fbf8f9;color:#776a71;font-weight:700}'+(solo?'tr:first-child':'tr:nth-child(3n+1)')+' td{background:#fbe9f0;color:#8c2450;font-weight:700}tr{break-inside:avoid}'+(solo?'':'tr:not(:nth-child(3n)){break-after:avoid}')+'table td.off{background:#e8e6e8;color:#5f5a5e}p{padding:12px;background:#f8f3f5;white-space:pre-wrap}';doc.head.append(style);
  const h=doc.createElement('h1');h.textContent=`${name} · ${Number(month.slice(5))}월 커리큘럼`;doc.body.append(h);
  const newTable=()=>{const table=doc.createElement('table');doc.body.append(table);return table;};
  const add=(row:HTMLTableRowElement,value:string,off:boolean)=>{const cell=row.insertCell();cell.textContent=value;if(off)cell.className='off';};
  if(solo)for(const set of sets){const table=newTable();for(const cells of [['회차','트레이닝 내용'],...set.map(({lesson,round})=>[round,content([lesson])]),['트레이너',trainers(set.map(item=>item.lesson))]]){const row=table.insertRow();cells.forEach(value=>add(row,value,false));}}
  else{const table=newTable();for(const week of weeks){const dateRow=table.insertRow(),label=dateRow.insertCell();label.textContent='교육일';days.forEach(day=>{const date=addDays(week,(day+6)%7),items=entries(week,day);add(dateRow,date.startsWith(month)?`${Number(date.slice(8))}일 (${weekdays[day]})`:'',closed(items));});const contentRow=table.insertRow();contentRow.insertCell().textContent='트레이닝 내용';days.forEach(day=>add(contentRow,content(entries(week,day)),closed(entries(week,day))));const trainerRow=table.insertRow();trainerRow.insertCell().textContent='트레이너';days.forEach(day=>add(trainerRow,trainers(entries(week,day)),closed(entries(week,day))));}}
  if(notice){const p=doc.createElement('p');p.textContent=`안내\n${notice}`;doc.body.append(p);}win.focus();win.print();
 }
 return <div className={plan.exports}>{images.length>1?images.map((set,index)=><button key={index} type="button" className={plan.soft} onClick={()=>download([set],`-${index+1}`)}>PNG {index+1}번째 묶음 ({range(set)})</button>):<button type="button" className={plan.soft} onClick={()=>download(images)} disabled={!rows.length}>PNG 다운로드</button>}<button type="button" className={plan.soft} onClick={print} disabled={!rows.length}>인쇄 / PDF 저장</button></div>;
}
