import ActionForm from '@/app/learning/ActionForm';
import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import AdminTabs from '../AdminTabs';
import { saveTrainerAccount } from './actions';
import styles from '../admin.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '선생님 계정 · 매체연기 어드민', robots: { index: false, follow: false } };
const field = { display: 'grid', gap: 5, minWidth: 180, flex: '1 1 180px' } as const;
const row = { display: 'flex', gap: 10, flexWrap: 'wrap' } as const;
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());

export default async function AccountsPage() {
  const identity = await currentAdminIdentity();
  if (!identity) redirect('/admin/login');
  if (!['owner', 'admin'].includes(identity.role)) redirect('/admin');
  const result = await db().from('trainer_accounts')
    .select('id,login_id,display_name,teacher_name,age,phone,address,email,registered_on,memo,active,created_at,locked_at,failed_logins')
    .order('registered_on', { ascending: false }).order('created_at', { ascending: false });
  if (result.error) throw new Error('선생님 정보를 조회하지 못했습니다.');
  const accounts = result.data ?? [];
  return <main className={styles.page}>
    <header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>선생님 계정</h1></div></header>
    <AdminTabs active="accounts" />
    <details className={`${styles.block} ${styles.entryPanel}`}>
      <summary>새 선생님 등록 <span>기본 정보와 로그인 계정을 함께 등록합니다.</span></summary>
      <p>기본 정보와 로그인 계정을 함께 등록합니다. 비밀번호는 12자 이상이며 저장 후 다시 볼 수 없습니다.</p>
      <ActionForm resetOnSuccess action={saveTrainerAccount} style={{ display: 'grid', gap: 14 }}>
        <div style={row}>
          <label style={field}>선생님 이름<input className={styles.input} name="displayName" required maxLength={80} /></label>
          <label style={field}>나이<input className={styles.input} name="age" type="number" min={1} max={120} /></label>
          <label style={field}>등록일<input className={styles.input} name="registeredOn" type="date" defaultValue={today()} required /></label>
        </div>
        <div style={row}>
          <label style={field}>전화번호<input className={styles.input} name="phone" type="tel" maxLength={30} /></label>
          <label style={field}>이메일<input className={styles.input} name="email" type="email" maxLength={254} /></label>
          <label style={{ ...field, flex: '2 1 320px' }}>주소<input className={styles.input} name="address" maxLength={300} /></label>
        </div>
        <label style={field}>메모<textarea className={styles.input} name="memo" maxLength={2000} rows={3} /></label>
        <div style={row}>
          <label style={field}>로그인 아이디<input className={styles.input} name="loginId" required minLength={4} maxLength={40} autoComplete="off" /></label>
          <label style={field}>초기 비밀번호<input className={styles.input} name="password" type="password" required minLength={12} maxLength={128} autoComplete="new-password" /></label>
          <label style={{ alignSelf: 'end' }}><input type="checkbox" name="active" defaultChecked /> 로그인 활성</label>
        </div>
        <div><button className={styles.btn} type="submit">선생님 등록</button></div>
      </ActionForm>
    </details>
    <section className={styles.block}>
      <h2>등록된 선생님 {accounts.length}명</h2>
      <p>관리자는 모든 선생님의 정보를 수정하고 비밀번호를 재설정할 수 있습니다. 비활성화하거나 비밀번호를 변경하면 기존 로그인이 종료됩니다.</p>
      {accounts.length === 0 && <p>등록된 선생님이 없습니다.</p>}
      {accounts.map(a => <details key={a.id} style={{ border: '1px solid #eadde5', borderRadius: 10, padding: 14, marginTop: 10 }}>
        {a.locked_at && <p role="alert">로그인 5회 실패로 잠겼습니다. 새 비밀번호를 설정하고 저장하면 잠금이 해제됩니다.</p>}
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{a.display_name} · {a.active ? '로그인 활성' : '로그인 비활성'} <small style={{ marginLeft: 8, fontWeight: 400 }}>{a.phone || a.email || ''}</small></summary>
        <ActionForm resetOnSuccess action={saveTrainerAccount} style={{ display: 'grid', gap: 14, paddingTop: 16 }}>
          <input type="hidden" name="id" value={a.id} />
          <div style={row}>
            <label style={field}>선생님 이름<input className={styles.input} name="displayName" defaultValue={a.display_name} required maxLength={80} /></label>
            <label style={field}>나이<input className={styles.input} name="age" type="number" min={1} max={120} defaultValue={a.age ?? ''} /></label>
            <label style={field}>등록일<input className={styles.input} name="registeredOn" type="date" defaultValue={a.registered_on ?? ''} required /></label>
          </div>
          <div style={row}>
            <label style={field}>전화번호<input className={styles.input} name="phone" type="tel" maxLength={30} defaultValue={a.phone ?? ''} /></label>
            <label style={field}>이메일<input className={styles.input} name="email" type="email" maxLength={254} defaultValue={a.email ?? ''} /></label>
            <label style={{ ...field, flex: '2 1 320px' }}>주소<input className={styles.input} name="address" maxLength={300} defaultValue={a.address ?? ''} /></label>
          </div>
          <label style={field}>메모<textarea className={styles.input} name="memo" maxLength={2000} rows={3} defaultValue={a.memo ?? ''} /></label>
          <div style={row}>
            <label style={field}>로그인 아이디<input className={styles.input} name="loginId" defaultValue={a.login_id} required minLength={4} maxLength={40} /></label>
            <label style={field}>새 비밀번호<input className={styles.input} name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" placeholder="변경할 때만 입력" /></label>
            <label style={{ alignSelf: 'end' }}><input type="checkbox" name="active" defaultChecked={a.active} /> 로그인 활성</label>
          </div>
          <div><button className={styles.btn} type="submit">변경 저장</button></div>
        </ActionForm>
      </details>)}
    </section>
  </main>;
}
