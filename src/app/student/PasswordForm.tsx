'use client';
import { useActionState } from 'react';
import { studentChangePassword } from './actions';
import styles from '../admin/admin.module.css';
export default function PasswordForm(){const [error,action,pending]=useActionState(studentChangePassword,null);return <form action={action} className={styles.passwordLoginForm}><label>현재 비밀번호<input name="currentPassword" type="password" autoComplete="current-password" required/></label><label>새 비밀번호<input name="newPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label><label>새 비밀번호 확인<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label>{error&&<p role="alert" className={styles.error}>{error}</p>}<button className={styles.btn} disabled={pending}>비밀번호 변경</button></form>}
