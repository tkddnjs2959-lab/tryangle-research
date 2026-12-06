'use client';
type Row={date:string;time:string;teacher:string;topic:string;content:string;preparation:string};
export default function ExportPlan({name,month,notice,rows}:{name:string;month:string;notice:string;rows:Row[]}){
 function download(){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)return;
  canvas.width=1200;
  const lines:{text:string;size:number;color:string}[]=[];
  const add=(text:string,size=24,color='#362b33')=>{ctx.font=`${size}px sans-serif`;for(const paragraph of text.split('\n')){let line='';for(const char of paragraph){if(ctx.measureText(line+char).width>1080){lines.push({text:line,size,color});line='';}line+=char;}lines.push({text:line,size,color});}};
  add('JAUT 매체연기',28,'#a32862');add(`${month} · ${name}`,40);add('월간 커리큘럼',28);add('');
  rows.forEach(r=>{add(`${r.date} ${r.time} · ${r.teacher}`,28,'#a32862');add(r.topic||'수업 내용 준비 중',28);add(r.content);if(r.preparation)add('준비물 · '+r.preparation);add('');});
  if(notice){add('공지',28);add(notice);}add('수정일 '+new Date().toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}),20);
  canvas.height=100+lines.reduce((s,l)=>s+l.size*1.6,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);let y=60;
  for(const l of lines){ctx.fillStyle=l.color;ctx.font=`${l.size}px sans-serif`;ctx.fillText(l.text,60,y);y+=l.size*1.6;}
  canvas.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`${month}-${name}-커리큘럼.png`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');
 }
 function print(){
  const win=window.open('','_blank');if(!win)return;
  const doc=win.document;doc.title=`${month} ${name} 커리큘럼`;
  const style=doc.createElement('style');style.textContent='body{font:14px sans-serif;padding:24px;color:#362b33}h1{font-size:24px}article{break-inside:avoid;border-bottom:1px solid #ddd;padding:12px 0}p{white-space:pre-wrap}';doc.head.append(style);
  const text=(tag:string,value:string,parent:HTMLElement=doc.body)=>{const e=doc.createElement(tag);e.textContent=value;parent.append(e);};
  text('h1',`JAUT 매체연기 · ${month} ${name}`);
  rows.forEach(r=>{const a=doc.createElement('article');doc.body.append(a);text('h2',`${r.date} ${r.time} · ${r.teacher}`,a);text('h3',r.topic||'수업 내용 준비 중',a);text('p',r.content,a);if(r.preparation)text('p','준비물 · '+r.preparation,a);});
  if(notice)text('p','공지\n'+notice);text('p','수정일 '+new Date().toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}));win.focus();win.print();
 }
 return <div style={{display:'flex',gap:8}}><button type="button" onClick={download}>PNG 다운로드</button><button type="button" onClick={print}>인쇄 / PDF 저장</button></div>;
}
