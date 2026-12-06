import Link from 'next/link';
import { redirect } from 'next/navigation';
import { studentIdentity } from '@/lib/student-auth';
import { studentLogin } from '../actions';
import styles from '../../admin/admin.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'학생 로그인 · JAUT 매체연기',robots:{index:false,follow:false}};
export default async function StudentLogin({searchParams}:{searchParams:Promise<{error?:string;changed?:string}>}){
 if(await studentIdentity())redirect('/student');
 const params=await searchParams;
 return <main className={styles.loginPage}><div style={{position:'absolute',top:20,right:20}}><Link className={styles.ghost} href="/admin/login">관리자·트레이너 로그인</Link></div><div className={styles.loginBox}>
   <div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.loginTitle}>학생 로그인</h1>
   {params.error&&<p role="alert" className={styles.error}>아이디와 비밀번호를 확인해 주세요. 계정이 잠겼다면 관리자에게 초기화를 요청해 주세요.</p>}
   {params.changed&&<p role="status">비밀번호가 변경되었습니다. 다시 로그인해 주세요.</p>}
   <form action={studentLogin} className={styles.passwordLoginForm}><label htmlFor="student-login-id">아이디</label><input id="student-login-id" name="loginId" autoComplete="username" required maxLength={40}/><label htmlFor="student-password">비밀번호</label><input id="student-password" name="password" type="password" autoComplete="current-password" required maxLength={128}/><button className={styles.btn}>로그인</button></form>
 </div></main>;
}
