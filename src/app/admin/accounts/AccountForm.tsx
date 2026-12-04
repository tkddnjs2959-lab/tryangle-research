'use client';

import { useActionState } from 'react';
import { addTeacherLogin } from '../actions';
import styles from '../admin.module.css';

export default function AccountForm() {
  const [message, action, pending] = useActionState(addTeacherLogin, null);
  return (
    <form action={action} className={styles.teacherAccountForm}>
      <label>선생님 이름<input name="displayLabel" required minLength={2} maxLength={60} /></label>
      <label>로그인 아이디<input name="adminId" required minLength={4} maxLength={40} autoComplete="off" /></label>
      <label>초기 비밀번호<input name="password" type="password" required minLength={12} autoComplete="new-password" /></label>
      <label>권한<select name="role" defaultValue="admin"><option value="admin">관리자</option><option value="viewer">조회 전용</option></select></label>
      <button className={styles.btn} type="submit" disabled={pending}>{pending ? '생성 중…' : '계정 생성'}</button>
      {message && <p className={styles.error} role="status">{message}</p>}
    </form>
  );
}
