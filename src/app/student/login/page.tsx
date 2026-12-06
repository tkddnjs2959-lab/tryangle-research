import Link from 'next/link';
import styles from '../../admin/admin.module.css';

export const metadata={title:'학생·원생 로그인 준비 중 · JAUT 매체연기',robots:{index:false,follow:false}};
export default function StudentLoginPending(){
  return <main className={styles.loginPage}><div className={styles.loginBox}>
    <div className={styles.brand}>JAUT 매체연기</div>
    <h1 className={styles.loginTitle}>학생·원생 로그인</h1>
    <p className={styles.loginSubtitle}>학생·원생 계정은 준비 중입니다. 로그인 기능이 열리면 이 페이지에서 이용할 수 있습니다.</p>
    <Link className={styles.btn} href="/login">로그인 선택으로 돌아가기</Link>
  </div></main>;
}
