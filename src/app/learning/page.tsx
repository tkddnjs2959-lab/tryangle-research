import Link from 'next/link';
import { redirect } from 'next/navigation';
import { db } from '@/lib/supabase';
import { learningIdentity,koreanToday } from '@/lib/learning';
import AdminTabs from '../admin/AdminTabs';
import ActionForm from './ActionForm';
import CurriculumCalendar from './CurriculumCalendar';
import { ensureRecurringSchedule } from '@/lib/recurring-schedule';
import { syncLearningClasses } from '@/lib/sync-learning-classes';
import {saveAttendance} from './actions';
import { trainerLogout } from '../trainer/actions';
import ClassManagement from '../admin/coaching/ClassManagement';
import styles from '../admin/admin.module.css';
export const dynamic='force-dynamic';
export const viewport={themeColor:'#f8f5f4'};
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
 if(me.admin&&search.tab==='billing')redirect(`/admin/operations/receipts?month=${month}&tab=one`);
 const tab=me.admin&&['plans','classes','attendance'].includes(search.tab??'')?search.tab!: 'plans';
 const end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10);
 // 1:1 마지막 묶음을 4회로 채우려면 다음 달 수업까지 있어야 한다.
 const planEnd=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))+1,1)).toISOString().slice(0,10);
 await ensureRecurringSchedule(month+'-01',tab==='plans'?planEnd:end,me.admin?undefined:{teacher:me.teacher??''});
 const client=db();
 const [st,pl,at]=await Promise.all([
  readPages((a,b)=>client.from('coaching_students').select('id,name,lesson_plan,monthly_tuition,homeroom_teacher,assistant_teacher').neq('status','archived').order('name').order('id').range(a,b)),
  client.from('learning_plans').select('*').gte('lesson_date',month+'-01').lt('lesson_date',end),
  readPages((a,b)=>client.from('lesson_attendance').select('*').order('session_id').range(a,b))
 ]);
 if(st.error||pl.error||at.error)throw new Error('수업 운영 자료를 불러오지 못했습니다.');
 const sessions:Session[]=[];
 for(let offset=0;;offset+=1000){const r=await client.from('lesson_sessions').select('id,student_id,lesson_date,start_time,end_time,teacher_name').order('lesson_date').order('id').range(offset,offset+999);if(r.error)throw new Error('시간표를 불러오지 못했습니다.');sessions.push(...r.data);if(r.data.length<1000)break;}
 if(me.admin){await syncLearningClasses(month,sessions,st.data??[]);}
 const cl=await client.from('learning_classes').select('*').eq('month',month+'-01').order('name');
 if(cl.error)throw new Error('반 배정을 불러오지 못했습니다.');
 const allStudents=st.data??[],students=me.admin?allStudents:allStudents.filter(s=>s.homeroom_teacher===me.teacher||s.assistant_teacher===me.teacher||sessions.some(l=>l.student_id===s.id&&l.teacher_name===me.teacher));
 const names=new Map(students.map(s=>[s.id,s.name]));
 const monthSessions=sessions.filter(s=>s.lesson_date.startsWith(month)&&(me.admin||s.teacher_name===me.teacher));
 const attendance=new Map((at.data??[]).map(a=>[a.session_id,a]));
 const classes=(cl.data??[]).filter(c=>me.admin||monthSessions.some(s=>c.student_ids.includes(s.student_id)));
 const plans=pl.data??[];
 const planOf=new Map(allStudents.map(s=>[s.id,s.lesson_plan]));
 // 처리할 순서: 차감 결정 대기, 지난 수업 미입력, 나머지
 const attendanceRank=(l:Session)=>{const a=attendance.get(l.id);if(a)return a.deduct===null&&(a.status==='canceled'||a.status==='absent'&&Boolean(planOf.get(l.student_id)?.startsWith('one_')))?0:2;return l.lesson_date<today?1:2;};
 const missingCount=monthSessions.filter(l=>attendanceRank(l)===1).length;
 return <main className={styles.page}><header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>{me.admin?'커리큘럼·출결':'월간 커리큘럼'}</h1></div></header>
  {me.admin?<AdminTabs active="learning"/>:<nav className={styles.tabs} aria-label="트레이너 메뉴"><Link className={styles.tab} href="/trainer">내 수업으로</Link><form action={trainerLogout}><button className={styles.tab}>로그아웃</button></form></nav>}
  {me.admin&&<nav className={styles.subTabs} aria-label="커리큘럼 메뉴">{[['plans','월간 커리큘럼'],['attendance','출결'],['classes','반 배정']].map(([key,label])=><Link key={key} aria-current={tab===key?'page':undefined} className={`${styles.tab} ${tab===key?styles.tabOn:''}`} href={`/learning?tab=${key}&month=${month}`}>{label}</Link>)}</nav>}
  <form className={styles.toolbar}><input type="hidden" name="tab" value={tab}/><label>조회 월 <input className={styles.input} type="month" name="month" defaultValue={month}/></label><button className={styles.btn}>조회</button></form>
  {tab==='classes'&&me.admin&&<ClassManagement month={month} />}
  {tab==='plans'&&<CurriculumCalendar month={month} classes={classes} sessions={sessions} plans={plans} names={names} privateIds={new Set(allStudents.filter(s=>s.lesson_plan?.startsWith('one_')).map(s=>s.id))} editor={{admin:me.admin,teacher:me.teacher??null}} students={me.admin?allStudents.map(s=>({id:s.id,name:s.name})):[]}/>}
  {tab==='attendance'&&<section className={styles.block}><h2>{month} 출결{missingCount?` · 미입력 ${missingCount}건`:''}</h2><p>1:1 결석은 수강권 1회차가 차감됩니다. 2:1 결석은 결석 1회로 기록하며 월 수강료에 영향을 주지 않습니다. 취소의 차감 여부는 관리자가 결정합니다.</p>{monthSessions.sort((a,b)=>attendanceRank(a)-attendanceRank(b)||a.lesson_date.localeCompare(b.lesson_date)||a.start_time.localeCompare(b.start_time)).map(l=>{const a=attendance.get(l.id);return <details key={l.id} style={{padding:12,borderBottom:'1px solid #eadde5'}}><summary>{l.lesson_date} {l.start_time.slice(0,5)} · {names.get(l.student_id)} · {a?labels[a.status]:l.lesson_date<today?<strong className={styles.danger}>출결 미입력</strong>:'예정'} {attendanceRank(l)===0&&<strong className={styles.danger}>차감 결정 대기</strong>}</summary><ActionForm action={saveAttendance}><input type="hidden" name="sessionId" value={l.id}/><label>출결<select name="status" defaultValue={a?.status??'present'}>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>{me.admin&&<label>취소 차감 결정<select name="deduct" defaultValue={a?.deduct===null||!a?'':a.deduct?'yes':'no'}><option value="">결정 대기</option><option value="yes">차감</option><option value="no">미차감</option></select></label>}<label>사유·메모<input name="reason" defaultValue={a?.reason??''} maxLength={500} className={styles.input}/></label><label>보강할 원래 수업<select name="makeupFor" defaultValue={a?.makeup_for??''}><option value="">일반 수업</option>{sessions.filter(o=>o.student_id===l.student_id&&o.id!==l.id&&attendance.get(o.id)?.deduct===false).map(o=><option key={o.id} value={o.id}>{o.lesson_date} {o.start_time.slice(0,5)}</option>)}</select></label><button>출결 저장</button></ActionForm></details>})}</section>}
 </main>;
}
