import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isLoggedIn } from '@/lib/admin-auth';
import { trainerIdentity } from '@/lib/trainer-auth';
import { trainerLogin } from '@/app/trainer/actions';
import { isGoogleAdminLoginEnabled } from '@/lib/admin-google-auth';
import styles from '../admin.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '관리자·트레이너 로그인 · JAUT 매체연기', robots: { index: false, follow: false } };

const GOOGLE_ERRORS: Record<string, string> = {
  config: 'Google 로그인 설정이 아직 완료되지 않았습니다.',
  invalid: 'Google 로그인 요청이 만료되었거나 올바르지 않습니다.',
  forbidden: 'Google 계정 연결 권한을 확인할 수 없습니다.',
  not_allowed: '허용 목록에 등록되지 않은 Google 계정입니다.',
  failed: 'Google 계정 확인에 실패했습니다. 다시 시도해주세요.',
};

export default async function Page({ searchParams }: { searchParams: Promise<{ google_error?: string; trainer_error?: string }> }) {
  if (await isLoggedIn()) redirect('/admin');
  if (await trainerIdentity()) redirect('/trainer');
  const sp = await searchParams;

  return (
    <main className={styles.loginPage}>
      <div className={styles.loginBox}>
        <div className={styles.brand}>JAUT 매체연기</div>
        <h1 className={styles.loginTitle}>관리자·트레이너 로그인</h1>
        <p className={styles.loginSubtitle}>계정 종류에 맞는 방법으로 로그인해 주세요.</p>
        <section style={{margin:'24px 0',padding:'18px 0',borderBottom:'1px solid #e6d9db'}}>
          <h2 style={{fontSize:17}}>관리자</h2>
          {sp.google_error && <p className={styles.error} role="alert">{GOOGLE_ERRORS[sp.google_error] || GOOGLE_ERRORS.failed}</p>}
          {isGoogleAdminLoginEnabled()
            ? <a className={`${styles.btn} ${styles.googleBtn}`} href="/api/admin/google/start?mode=login">Google 계정으로 로그인</a>
            : <p>관리자 Google 로그인을 사용할 수 없습니다.</p>}
        </section>
        <section>
          <h2 style={{fontSize:17}}>트레이너</h2>
          {sp.trainer_error && <p className={styles.error} role="alert">아이디·비밀번호를 확인해 주세요. 5회 실패로 잠겼다면 관리자에게 비밀번호 재설정을 요청해 주세요.</p>}
          <form action={trainerLogin} className={styles.passwordLoginForm}>
            <label htmlFor="trainerId">아이디</label><input id="trainerId" name="loginId" autoComplete="username" required maxLength={40}/>
            <label htmlFor="trainerPassword">비밀번호</label><input id="trainerPassword" name="password" type="password" autoComplete="current-password" required maxLength={128}/>
            <button className={styles.btn}>트레이너 로그인</button>
          </form>
        </section>
        <p style={{marginTop:24}}><Link href="/student/login">학생 로그인으로 돌아가기</Link></p>
      </div>
    </main>
  );
}
