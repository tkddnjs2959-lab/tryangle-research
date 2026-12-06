'use client';
type Row={date:string;time:string;teacher:string;content:string};
const weekdays=['일','월','화','수','목','금','토'];
const weekStart=(date:string)=>{const d=new Date(`${date}T12:00:00Z`);d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10)};
const addDays=(date:string,days:number)=>{const d=new Date(`${date}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)};
function wrap(ctx:CanvasRenderingContext2D,value:string,width:number){const lines:string[]=[];for(const paragraph of value.split('\n')){let line='';for(const char of paragraph){if(line&&ctx.measureText(line+char).width>width){lines.push(line);line='';}line+=char;}lines.push(line);}return lines;}
export default function ExportPlan({name,month,notice,rows}:{name:string;month:string;notice:string;rows:Row[]}){
 const days=[...new Set(rows.map(r=>new Date(`${r.date}T12:00:00Z`).getUTCDay()))].sort((a,b)=>(a+6)%7-(b+6)%7);
 const weeks:string[]=[];const end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10);
 for(let week=weekStart(`${month}-01`);week<end;week=addDays(week,7))weeks.push(week);
 const entries=(week:string,day:number)=>rows.filter(r=>r.date===addDays(week,(day+6)%7));
 const content=(items:Row[])=>items.map(r=>r.content||'수업 내용 준비 중').join('\n');
 function download(){
  if(!days.length)return;
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)return;
  const width=1800,left=170,col=(width-left)/days.length;
  ctx.font='18px sans-serif';
  const blocks=weeks.map(week=>{const cells=days.map(day=>wrap(ctx,content(entries(week,day)),col-24));return {week,cells,height:Math.max(125,...cells.map(lines=>lines.length*26+22))};});
  ctx.font='18px sans-serif';const noticeLines=notice?wrap(ctx,notice,width-90):[];
  canvas.width=width;canvas.height=145+blocks.reduce((sum,b)=>sum+46+b.height+40,0)+(!notice?30:noticeLines.length*27+75);
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#231d20';ctx.font='bold 34px sans-serif';ctx.fillText(name,40,52,width-80);
  ctx.font='bold 27px sans-serif';ctx.fillText(`${Number(month.slice(5))}월 커리큘럼`,40,96);
  let y=125;
  const cell=(x:number,top:number,w:number,h:number,background:string)=>{ctx.fillStyle=background;ctx.fillRect(x,top,w,h);ctx.strokeStyle='#4e474b';ctx.lineWidth=1;ctx.strokeRect(x,top,w,h);};
  const centered=(value:string,x:number,top:number,w:number,h:number)=>{ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(value,x+w/2,top+h/2,w-20);};
  for(const block of blocks){
   cell(0,y,left,46,'#e7e4e7');ctx.fillStyle='#231d20';ctx.font='bold 18px sans-serif';centered('교육일',0,y,left,46);
   days.forEach((day,i)=>{const date=addDays(block.week,(day+6)%7),x=left+i*col;cell(x,y,col,46,'#e7e4e7');ctx.fillStyle='#231d20';ctx.font='bold 18px sans-serif';centered(date.startsWith(month)?`${Number(date.slice(8))}일 (${weekdays[day]})`:'',x,y,col,46);});y+=46;
   cell(0,y,left,block.height,'#faf9fa');ctx.fillStyle='#231d20';ctx.font='bold 18px sans-serif';centered('트레이닝 내용',0,y,left,block.height);
   days.forEach((day,i)=>{const x=left+i*col,lines=block.cells[i],lineHeight=26,firstY=y+block.height/2-(lines.length-1)*lineHeight/2;cell(x,y,col,block.height,'#fff');ctx.fillStyle='#231d20';ctx.font='18px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';lines.forEach((line,index)=>ctx.fillText(line,x+col/2,firstY+index*lineHeight,col-24));});y+=block.height;
   cell(0,y,left,40,'#faf9fa');ctx.fillStyle='#231d20';ctx.font='bold 18px sans-serif';centered('트레이너',0,y,left,40);
   days.forEach((day,i)=>{const x=left+i*col;cell(x,y,col,40,'#fff');ctx.fillStyle='#231d20';ctx.font='18px sans-serif';centered(entries(block.week,day).map(r=>r.teacher).join(' · '),x,y,col,40);});y+=40;
  }
  if(notice){y+=25;ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fillStyle='#231d20';ctx.font='bold 20px sans-serif';ctx.fillText('안내',40,y);ctx.font='18px sans-serif';noticeLines.forEach((line,i)=>ctx.fillText(line,40,y+28+i*27,width-80));}
  canvas.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`${month}-${name}-커리큘럼.png`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');
 }
 function print(){
  if(!days.length)return;const win=window.open('','_blank');if(!win)return;const doc=win.document;doc.title=`${month} ${name} 커리큘럼`;
  const style=doc.createElement('style');style.textContent='body{font:12px sans-serif;margin:22px;color:#222}h1{font-size:20px}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #555;padding:8px;vertical-align:top;white-space:pre-wrap}th{background:#eee}tr{break-inside:avoid}p{white-space:pre-wrap}';doc.head.append(style);
  const h=doc.createElement('h1');h.textContent=`${name} · ${Number(month.slice(5))}월 커리큘럼`;doc.body.append(h);
  const table=doc.createElement('table');doc.body.append(table);
  for(const week of weeks){const dateRow=table.insertRow(),label=dateRow.insertCell();label.textContent='교육일';days.forEach(day=>{const date=addDays(week,(day+6)%7),cell=dateRow.insertCell();cell.textContent=date.startsWith(month)?`${Number(date.slice(8))}일 (${weekdays[day]})`:'';});const contentRow=table.insertRow();contentRow.insertCell().textContent='트레이닝 내용';days.forEach(day=>{contentRow.insertCell().textContent=content(entries(week,day));});const trainerRow=table.insertRow();trainerRow.insertCell().textContent='트레이너';days.forEach(day=>{trainerRow.insertCell().textContent=entries(week,day).map(r=>r.teacher).join(' · ');});}
  if(notice){const p=doc.createElement('p');p.textContent=`안내\n${notice}`;doc.body.append(p);}win.focus();win.print();
 }
 return <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button type="button" onClick={download} disabled={!rows.length}>PNG 다운로드</button><button type="button" onClick={print} disabled={!rows.length}>인쇄 / PDF 저장</button></div>;
}
