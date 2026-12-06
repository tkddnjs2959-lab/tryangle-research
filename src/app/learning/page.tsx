import Link from 'next/link';
import { redirect } from 'next/navigation';
import { db } from '@/lib/supabase';
import { learningIdentity,koreanToday } from '@/lib/learning';
import AdminTabs from '../admin/AdminTabs';
import ActionForm from './ActionForm';
import ExportPlan from './ExportPlan';
import ClassDetails from './ClassDetails';
import {saveClass,savePlan,saveAttendance,savePackage} from './actions';
import styles from '../admin/admin.module.css';
export const dynamic='force-dynamic';
export const metadata={title:'커리큘럼·출결 · JAUT 매체연기',robots:{index:false,follow:false}};
type Session={id:string;student_id:string;lesson_date:string;start_time:string;end_time:string;teacher_name:string};
async function readPages<T>(load:(start:number,end:number)=>PromiseLike<{data:T[]|null;error:unknown}>){
 const data:T[]=[];for(let start=0;;start+=1000){const r=await load(start,start+999);if(r.error)throw new Error('자료를 불러오지 못했습니다.');data.push(...(r.data??[]));if((r.data??[]).length<1000)break;}return {data,error:null};
}
const labels:Record<string,string>={present:'출석',late:'지각',absent:'결석',canceled:'취소',closure:'학원 휴강'};
export default async function Page({searchParams}:{searchParams:Promise<{month?:string;tab?:string}>}){
 const me=await learningIdentity();if(!me)redirect('/admin/login');
 const search=await searchParams,today=koreanToday();
 const month=/^20\d{2}-(0[1-9]|1[0-2])$/.test(search.month??'')?search.month!:today.slice(0,7);
 const tab=['plans','attendance','billing'].includes(search.tab??'')?search.tab!:'plans';
 const end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10);
 const client=db();
 const [st,cl,pl,at,pk]=await Promise.all([
  readPages((a,b)=>client.from('coaching_students').select('id,name,lesson_plan,monthly_tuition,homeroom_teacher,assistant_teacher').neq('status','archived').order('name').order('id').range(a,b)),
  client.from('learning_classes').select('*').eq('month',month+'-01').order('name'),
  client.from('learning_plans').select('*').gte('lesson_date',month+'-01').lt('lesson_date',end),
  readPages((a,b)=>client.from('lesson_attendance').select('*').order('session_id').range(a,b)),
  me.admin?readPages((a,b)=>client.from('lesson_packages').select('*').order('starts_on').order('id').range(a,b)):null
 ]);
 if(st.error||cl.error||pl.error||at.error||pk?.error)throw new Error('수업 운영 자료를 불러오지 못했습니다.');
 const sessions:Session[]=[];
 for(let offset=0;;offset+=1000){const r=await client.from('lesson_sessions').select('id,student_id,lesson_date,start_time,end_time,teacher_name').order('lesson_date').order('id').range(offset,offset+999);if(r.error)throw new Error('시간표를 불러오지 못했습니다.');sessions.push(...r.data);if(r.data.length<1000)break;}
 const allStudents=st.data??[],students=me.admin?allStudents:allStudents.filter(s=>s.homeroom_teacher===me.teacher||s.assistant_teacher===me.teacher||sessions.some(l=>l.student_id===s.id&&l.teacher_name===me.teacher));
 const names=new Map(students.map(s=>[s.id,s.name]));
 const monthSessions=sessions.filter(s=>s.lesson_date.startsWith(month)&&(me.admin||s.teacher_name===me.teacher));
 const attendance=new Map((at.data??[]).map(a=>[a.session_id,a]));
 const classes=(cl.data??[]).filter(c=>me.admin||monthSessions.some(s=>c.student_ids.includes(s.student_id)));
 const plans=pl.data??[];
 const packages=pk?.data??[];
 const privateStudents=students.filter(s=>['one_lead','one_team'].includes(s.lesson_plan));
 const balances=privateStudents.map(s=>{const p=packages.filter(p=>p.student_id===s.id);const first=p[0]?.starts_on;const used=first?sessions.filter(l=>l.student_id===s.id&&l.lesson_date>=first&&attendance.get(l.id)?.deduct===true).length:0;return {student:s,packages:p,used,remaining:p.length*4-used};}).sort((a,b)=>(a.packages.length?a.remaining:-999)-(b.packages.length?b.remaining:-999));
 return <main className={styles.page}><header className={styles.topbar}><h1 className={styles.h1}>커리큘럼·출결</h1></header>
  {me.admin?<AdminTabs active="learning"/>:<Link href="/trainer">내 수업으로</Link>}
  <nav className={styles.tabs}>{[['plans','월간 커리큘럼'],['attendance','출결 관리'],...(me.admin?[['billing','1:1 수강권']]:[])].map(([key,label])=><Link key={key} className={styles.tab} href={`/learning?tab=${key}&month=${month}`}>{label}</Link>)}</nav>
  <form><input type="hidden" name="tab" value={tab}/><label>조회 월 <input type="month" name="month" defaultValue={month}/></label> <button>조회</button></form>
  {tab==='plans'&&<>
   {me.admin&&<section className={styles.block}><h2>월간 반 배정</h2><p>같은 시간에 함께 수업받는 학생 2명을 선택하세요. 1:1은 학생 1명을 선택합니다. 날짜와 담당자는 시간표에서 가져옵니다.</p><ActionForm action={saveClass}><input type="hidden" name="month" value={month}/><label>반 이름<input name="name" required maxLength={80} className={styles.input} placeholder="월·수 14시 A반"/></label><label>학생<select name="students" multiple required size={6} className={styles.input}>{students.map(s=><option key={s.id} value={s.id}>{s.name} · {s.lesson_plan?.startsWith('one_')?'1:1':'2:1'}</option>)}</select></label><label>학생 안내 공지<textarea name="notice" maxLength={2000} className={styles.input}/></label><button>반 등록</button></ActionForm></section>}
   {classes.map(c=>{const lessons=sessions.filter(s=>s.lesson_date.startsWith(month)&&c.student_ids.includes(s.student_id));const unique=[...new Map(lessons.map(l=>[`${l.lesson_date}|${l.start_time}|${l.teacher_name}`,l])).values()];const rows=unique.map(l=>{const p=plans.find(p=>p.class_id===c.id&&p.lesson_date===l.lesson_date&&p.start_time===l.start_time&&p.teacher_name===l.teacher_name);return {date:l.lesson_date,time:l.start_time.slice(0,5),teacher:l.teacher_name,topic:p?.topic??'',content:p?.content??'',preparation:p?.preparation??''};});return <section className={styles.block} key={c.id}><h2>{c.name}</h2>{me.admin&&<ClassDetails id={c.id} name={c.name} month={month} ids={c.student_ids} notice={c.notice} students={students}/> }<p>{c.student_ids.map((id:string)=>names.get(id)??'학생').join(' · ')}</p><ExportPlan name={c.name} month={month} notice={c.notice} rows={rows}/>{unique.length===0&&<p>시간표에 수업을 먼저 배정해 주세요.</p>}{unique.map(l=>{const p=plans.find(p=>p.class_id===c.id&&p.lesson_date===l.lesson_date&&p.start_time===l.start_time&&p.teacher_name===l.teacher_name);return <details key={l.id} style={{padding:12,borderBottom:'1px solid #eadde5'}}><summary>{l.lesson_date} {l.start_time.slice(0,5)} · {l.teacher_name} · {p?.topic||'미작성'}</summary>{me.admin||l.teacher_name===me.teacher?<ActionForm action={savePlan}><input type="hidden" name="classId" value={c.id}/><input type="hidden" name="sessionId" value={l.id}/><label>주제<input name="topic" maxLength={120} defaultValue={p?.topic??''} className={styles.input}/></label><label>수업 내용<textarea name="content" maxLength={2000} defaultValue={p?.content??''} className={styles.input} rows={4}/></label><label>준비물·과제<input name="preparation" maxLength={500} defaultValue={p?.preparation??''} className={styles.input}/></label><button>커리큘럼 저장</button></ActionForm>:<p style={{whiteSpace:'pre-wrap'}}>{p?.content||'담당 선생님 작성 대기'}</p>}</details>})}</section>})}
  </>}
  {tab==='attendance'&&<section className={styles.block}><h2>{month} 출결</h2><p>출석·지각은 1회 차감합니다. 결석·취소는 관리자가 결정합니다. 2:1 출결은 월별 결제 금액에 영향을 주지 않습니다.</p>{monthSessions.sort((a,b)=>Number(attendance.get(a.id)?.deduct!==null)-Number(attendance.get(b.id)?.deduct!==null)||a.lesson_date.localeCompare(b.lesson_date)).map(l=>{const a=attendance.get(l.id);return <details key={l.id} style={{padding:12,borderBottom:'1px solid #eadde5'}}><summary>{l.lesson_date} {l.start_time.slice(0,5)} · {names.get(l.student_id)} · {a?labels[a.status]:'미기록'} {a?.deduct===null?'— 차감 결정 대기':''}</summary><ActionForm action={saveAttendance}><input type="hidden" name="sessionId" value={l.id}/><label>출결<select name="status" defaultValue={a?.status??'present'}>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>{me.admin&&<label>결석·취소 차감 결정<select name="deduct" defaultValue={a?.deduct===null||!a?'':a.deduct?'yes':'no'}><option value="">결정 대기</option><option value="yes">차감</option><option value="no">미차감</option></select></label>}<label>사유·메모<input name="reason" defaultValue={a?.reason??''} maxLength={500} className={styles.input}/></label><label>보강할 원래 수업<select name="makeupFor" defaultValue={a?.makeup_for??''}><option value="">일반 수업</option>{sessions.filter(o=>o.student_id===l.student_id&&o.id!==l.id&&attendance.get(o.id)?.deduct===false).map(o=><option key={o.id} value={o.id}>{o.lesson_date} {o.start_time.slice(0,5)}</option>)}</select></label><button>출결 저장</button></ActionForm></details>})}</section>}
  {tab==='billing'&&me.admin&&<section className={styles.block}><h2>1:1 · 4회 수강권</h2><p>첫 등록 시 현재 결제분의 시작일을 지정하고 해당일부터 출결을 입력하세요. 다음 결제를 미리 등록하면 잔여 횟수에 4회가 추가됩니다.</p><p><Link href={`/admin/operations/receipts?month=${month}`}>2:1 월별 수납 관리</Link> · 2:1은 월별 정액이며 출결 횟수에 따라 달라지지 않습니다.</p>{balances.map(({student:s,packages:p,used,remaining})=><details key={s.id} open={p.length>0&&remaining<=1} style={{padding:12,borderBottom:'1px solid #eadde5'}}><summary>{s.name} · {!p.length?'초기 등록 필요':remaining<=0?'결제 필요':remaining===1?'다음 결제 예정':'이용 중'} · {p.length?`잔여 ${remaining}회 / 총 ${used}회 차감`:''}</summary><p>다음 결제 대상 수업: {p.length ? (sessions.filter(l=>l.student_id===s.id&&l.lesson_date>=today&&!attendance.has(l.id))[Math.max(0,remaining)]?.lesson_date??'시간표 배정 필요') : '현재 결제분 등록 필요'}</p><p>결석·취소 중 차감 결정 대기: {sessions.filter(l=>l.student_id===s.id&&attendance.get(l.id)?.deduct===null).length}건</p><ActionForm action={savePackage}><input type="hidden" name="studentId" value={s.id}/><label>{p.length?'다음 결제분 시작일':'현재 결제분 시작일'}<input type="date" name="startsOn" required/></label><label>결제일<input type="date" name="paidOn" defaultValue={today} required max={today}/></label><label>4회 결제 금액<input name="amount" type="number" min={0} defaultValue={s.monthly_tuition??''} required/></label><button>4회 결제 등록</button></ActionForm><ul>{p.map(p=><li key={p.id}>{p.paid_on} · {Number(p.amount).toLocaleString('ko-KR')}원 · 시작 {p.starts_on}</li>)}</ul></details>)}</section>}
 </main>;
}
