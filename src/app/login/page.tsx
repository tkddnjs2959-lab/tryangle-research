import Link from 'next/link';
import styles from '../admin/admin.module.css';

export const metadata={title:'로그인 선택 · JAUT 매체연기',robots:{index:false,follow:false}};
export default function LoginChoice(){
  return <main className={styles.loginPage}><div className={styles.loginBox}>
    <div className={styles.brand}>JAUT 매체연기</div>
    <h1 className={styles.loginTitle}>로그인</h1>
    <p className={styles.loginSubtitle}>이용할 계정을 선택해 주세요.</p>
    <div style={{display:'grid',gap:12,marginTop:24}}>
      <Link className={styles.btn} href="/student/login" style={{display:'block',textAlign:'center',padding:16}}>학생·원생 로그인</Link>
      <Link className={`${styles.btn} ${styles.ghost}`} href="/admin/login" style={{display:'block',textAlign:'center',padding:16}}>관리자·트레이너 로그인</Link>
    </div>
  </div></main>;
}
