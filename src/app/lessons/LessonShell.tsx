import type { ComponentProps, ReactNode } from 'react';
import Link from 'next/link';
import AdminTabs from '../admin/AdminTabs';
import styles from '../admin/admin.module.css';

/** 관리자와 선생님이 함께 쓰는 수업 화면의 틀. */
export default function LessonShell({ admin, title, active, children }: { admin: boolean; title: string; active: ComponentProps<typeof AdminTabs>['active']; children: ReactNode }) {
  return <main className={styles.page}>
    <header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>{title}</h1></div></header>
    {admin ? <AdminTabs active={active} /> : <nav className={styles.tabs} aria-label="선생님 메뉴"><Link className={styles.tab} href="/trainer">내 수업으로</Link><Link className={styles.tab} href="/lessons/scripts">대본 보관함</Link></nav>}
    {children}
  </main>;
}
