import Link from 'next/link';
import { redirect } from 'next/navigation';
import { studentIdentity } from '@/lib/student-auth';
import { db } from '@/lib/supabase';
import { ensureRecurringSchedule } from '@/lib/recurring-schedule';
import { studentLogout } from './actions';
import PasswordForm from './PasswordForm';
import styles from '../admin/admin.module.css';
export const dynamic='force-dynamic';
export const metadata={title:'학생 공간 · JAUT 매체연기',robots:{index:false,follow:false}};
const labels:Record<string,string>={present:'출석',late:'지각',absent:'결석',canceled:'취소',closure:'학원 휴강'};
export default async function StudentPage({searchParams}:{searchParams:Promise<{tab?:string;month?:string}>}){
 const me=await studentIdentity();if(!me)redirect('/student/login');
 const params=await searchParams;
 const tab=['notices','schedule','attendance','curriculum','feedback','profile'].includes(params.tab??'')?params.tab:'notices';
 const month=/^20\d\d-(0[1-9]|1[0-2])$/.test(params.month??'')?params.month!:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit'}).format(new Date());
 const first=`${month}-01`,next=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10);
 const client=db();
 if(me.mustChangePassword)return <main className={styles.loginPage}><div className={styles.loginBox}><h1>첫 로그인 비밀번호 변경</h1><p>초기 비밀번호를 새 비밀번호로 변경한 뒤 이용할 수 있습니다.</p><PasswordForm/><form action={studentLogout}><button className={styles.ghost}>로그아웃</button></form></div></main>;
 await ensureRecurringSchedule(first,next,{studentId:me.id});
 const [sessions,classes,announcements,feedback]=await Promise.all([
  client.from('lesson_sessions').select('id,lesson_date,start_time,end_time,teacher_name').eq('student_id',me.id).gte('lesson_date',first).lt('lesson_date',next).order('lesson_date').order('start_time').limit(200),
  client.from('learning_classes').select('id,name,notice').eq('month',first).contains('student_ids',[me.id]).limit(50),
  client.from('portal_announcements').select('id,title,body,audience,class_id,student_id,created_at').eq('published',true).in('audience',['all','students','class','student']).order('created_at',{ascending:false}).limit(100),
  client.from('lesson_feedback').select('id,session_id,body,author_name,created_at').eq('student_id',me.id).eq('published',true).order('created_at',{ascending:false}).limit(100),
 ]);
 if(sessions.error||classes.error||announcements.error||feedback.error)throw new Error('학생 자료를 불러오지 못했습니다.');
 const ids=(sessions.data??[]).map(s=>s.id);
 const attendance=ids.length?await client.from('lesson_attendance').select('session_id,status').in('session_id',ids):{data:[],error:null};
 if(attendance.error)throw new Error('출결을 불러오지 못했습니다.');
 const byId=new Map((attendance.data??[]).map(a=>[a.session_id,a.status]));
 const classIds=new Set((classes.data??[]).map(c=>c.id));
 const notices=(announcements.data??[]).filter(a=>a.audience==='all'||a.audience==='students'||a.audience==='student'&&a.student_id===me.id||a.audience==='class'&&a.class_id&&classIds.has(a.class_id));
 const plans=tab==='curriculum'&&classIds.size?await client.from('learning_plans').select('class_id,lesson_date,start_time,teacher_name,topic,content,preparation').in('class_id',[...classIds]).gte('lesson_date',first).lt('lesson_date',next).order('lesson_date'):null;
 if(plans?.error)throw new Error('커리큘럼을 불러오지 못했습니다.');
 const recorded=(attendance.data??[]).filter(a=>a.status!=='closure').length,attended=(attendance.data??[]).filter(a=>a.status==='present'||a.status==='late').length,absent=(attendance.data??[]).filter(a=>a.status==='absent').length;
 return <main className={styles.page}><header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>{me.name} 학생 공간</h1></div><form action={studentLogout}><button className={styles.btn}>로그아웃</button></form></header>
 <nav className={styles.tabs}>{[['notices','공지사항'],['schedule','내 시간표'],['attendance','출결'],['curriculum','커리큘럼'],['feedback','피드백'],['profile','내 정보']].map(([key,label])=><Link key={key} href={`/student?tab=${key}&month=${month}`} className={`${styles.tab} ${tab===key?styles.tabOn:''}`}>{label}</Link>)}</nav>
 {['schedule','attendance','curriculum'].includes(tab??'')&&<form><input type="hidden" name="tab" value={tab}/><label>조회 월 <input type="month" name="month" defaultValue={month}/></label><button className={styles.btn}>조회</button></form>}
 {tab==='notices'&&<section className={styles.block}><h2>공지사항</h2>{notices.length?notices.map(a=><article key={a.id} style={{borderBottom:'1px solid #eadde5',padding:14}}><strong>{a.title}</strong><small> · {a.created_at.slice(0,10)}</small><p style={{whiteSpace:'pre-wrap'}}>{a.body}</p></article>):<p>게시된 공지가 없습니다.</p>}</section>}
 {tab==='schedule'&&<section className={styles.block}><h2>{month} 내 시간표</h2>{sessions.data?.length?sessions.data.map(s=><p key={s.id}>{s.lesson_date} {s.start_time.slice(0,5)}–{s.end_time.slice(0,5)} · {s.teacher_name}</p>):<p>배정된 수업이 없습니다.</p>}</section>}
 {tab==='attendance'&&<section className={styles.block}><h2>출결</h2><p>출석률: {recorded?`${Math.round(attended/recorded*100)}%`:'집계 전'} · 출석 {attended}회 · 결석 {absent}회 / 기록 {recorded}회</p>{sessions.data?.map(s=><p key={s.id}>{s.lesson_date} {s.start_time.slice(0,5)} · {labels[byId.get(s.id)??'']??'미기록'}</p>)}</section>}
 {tab==='curriculum'&&<section className={styles.block}><h2>{month} 커리큘럼</h2>{classes.data?.map(c=><div key={c.id}><h3>{c.name}</h3>{c.notice&&<p>반 안내: {c.notice}</p>}{(plans?.data??[]).filter(p=>p.class_id===c.id).map(p=><article key={`${p.lesson_date}-${p.start_time}-${p.teacher_name}`} style={{borderBottom:'1px solid #eadde5',padding:12}}><strong>{p.lesson_date} · {p.topic||'미작성'}</strong><p style={{whiteSpace:'pre-wrap'}}>{p.content}</p>{p.preparation&&<small>준비물·과제: {p.preparation}</small>}</article>)}</div>)}{!classes.data?.length&&<p>이번 달 배정된 반이 없습니다.</p>}</section>}
 {tab==='feedback'&&<section className={styles.block}><h2>피드백</h2>{feedback.data?.length?feedback.data.map(f=><article key={f.id} style={{borderBottom:'1px solid #eadde5',padding:14}}><strong>{f.created_at.slice(0,10)} · {f.author_name}</strong><p style={{whiteSpace:'pre-wrap'}}>{f.body}</p></article>):<p>공개된 피드백이 없습니다.</p>}</section>}
 {tab==='profile'&&<section className={styles.block}><h2>내 정보</h2><p>이름: {me.name}</p><p>아이디: {me.loginId}</p><h3>비밀번호 변경</h3><PasswordForm/></section>}
 </main>;
}
