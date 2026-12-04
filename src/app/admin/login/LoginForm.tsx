'use client';

import { useActionState } from 'react';
import { login } from '../actions';
import styles from '../admin.module.css';

export default function LoginForm({ googleEnabled = false }: { googleEnabled?: boolean }) {
  const [message, action, pending] = useActionState(login, null);
  return (
    <div className={styles.loginForm}>
      <form action={action} className={styles.passwordLoginForm}>
        <label htmlFor="adminId">아이디</label>
        <input id="adminId" name="adminId" type="text" autoComplete="username" required maxLength={120} />
        <label htmlFor="adminPassword">비밀번호</label>
        <input id="adminPassword" name="password" type="password" autoComplete="current-password" required maxLength={1024} />
        <button className={`${styles.btn} ${styles.passwordLoginButton}`} disabled={pending} type="submit">
          {pending ? '로그인 중…' : '로그인'}
        </button>
        {message && <p className={styles.error} role="alert">{message}</p>}
      </form>
      {googleEnabled && (
        <>
          <div className={styles.loginDivider}>또는</div>
          <a className={`${styles.btn} ${styles.googleBtn}`} href="/api/admin/google/start?mode=login">
            Google 계정으로 로그인
          </a>
        </>
      )}
    </div>
  );
}
