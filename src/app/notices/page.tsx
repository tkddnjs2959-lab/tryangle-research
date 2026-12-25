import ActionForm from '@/app/learning/ActionForm';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { trainerIdentity } from '@/lib/trainer-auth';
import { studentIdentity } from '@/lib/student-auth';
import { db } from '@/lib/supabase';
import { saveAnnouncement, updateAnnouncement, deleteAnnouncement } from './actions';
import AdminTabs from '../admin/AdminTabs';
import styles from '../admin/admin.module.css';
export const dynamic='force-dynamic';
export const viewport={themeColor:'#f8f5f4'};
export const metadata={title:'공지사항 · JAUT 매체연기',robots:{index:false,follow:false}};
export default async function Notices(){
 const admin=await currentAdminIdentity(),trainer=admin?null:await trainerIdentity(),student=admin||trainer?null:await studentIdentity();
 if(!admin&&!trainer&&!student)redirect('/student/login');
 if(student?.mustChangePassword)redirect('/student');
 const result=await db().from('portal_announcements').select('id,title,body,audience,class_id,student_id,created_at').eq('published',true).order('created_at',{ascending:false}).limit(200);
 if(result.error)throw new Error('공지사항을 불러오지 못했습니다.');
 let classIds:string[]=[];
 if(student){const classes=await db().from('learning_classes').select('id').contains('student_ids',[student.id]).limit(500);if(classes.error)throw new Error('반 정보를 불러오지 못했습니다.');classIds=(classes.data??[]).map(c=>c.id);}
 const targets=admin?await Promise.all([db().from('coaching_students').select('id,name').neq('status','archived').order('name').limit(5000),db().from('learning_classes').select('id,name,month').order('month',{ascending:false}).limit(500)]):null;
 if(targets?.some(t=>t.error))throw new Error('공지 대상을 불러오지 못했습니다.');
 const visible=(result.data??[]).filter(a=>admin?true:trainer?['all','staff'].includes(a.audience):a.audience==='all'||a.audience==='students'||a.audience==='student'&&a.student_id===student?.id||a.audience==='class'&&a.class_id&&classIds.includes(a.class_id));
 return <main className={styles.page}><header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>공지사항</h1></div>{!admin&&<Link className={styles.btn} href={trainer?'/trainer':'/student'}>돌아가기</Link>}</header>
 {admin&&<AdminTabs active="notices"/>}
 {admin&&<section className={styles.block}><h2>공지 작성</h2><ActionForm resetOnSuccess action={saveAnnouncement} className={`${styles.formGrid} ${styles.formNarrow}`}><label>제목<input className={styles.input} name="title" maxLength={160} required/></label><label>내용<textarea className={styles.input} name="body" maxLength={5000} rows={5} required/></label><label>공개 대상<select className={styles.input} name="audience"><option value="all">전체 계정</option><option value="students">학생 전체</option><option value="staff">관리자·트레이너</option><option value="class">특정 반</option><option value="student">특정 학생</option></select></label><label>특정 반 선택<select className={styles.input} name="classId"><option value="">선택 안 함</option>{(targets?.[1].data??[]).map(c=><option key={c.id} value={c.id}>{c.month.slice(0,7)} · {c.name}</option>)}</select></label><label>특정 학생 선택<select className={styles.input} name="studentId"><option value="">선택 안 함</option>{(targets?.[0].data??[]).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><button className={styles.btn}>공지 게시</button></ActionForm></section>}
 <section className={styles.block}><h2>게시된 공지</h2>{visible.length?visible.map(a=><article key={a.id} style={{padding:14,borderBottom:'1px solid #eadde5'}}><strong>{a.title}</strong><small> · {a.created_at.slice(0,10)}</small><p style={{whiteSpace:'pre-wrap'}}>{a.body}</p>{admin&&<details><summary>공지 수정·삭제</summary><ActionForm action={updateAnnouncement} className={`${styles.formGrid} ${styles.formNarrow}`}><input type="hidden" name="id" value={a.id}/><input className={styles.input} name="title" defaultValue={a.title} maxLength={160} required/><textarea className={styles.input} name="body" defaultValue={a.body} maxLength={5000} rows={4} required/><button className={styles.btn}>수정 저장</button></ActionForm><ActionForm action={deleteAnnouncement}><input type="hidden" name="id" value={a.id}/><button className={styles.ghost}>공지 삭제</button></ActionForm></details>}</article>):<p>게시된 공지가 없습니다.</p>}</section></main>;
}
