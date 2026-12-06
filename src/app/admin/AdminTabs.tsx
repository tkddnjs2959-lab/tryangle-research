'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './admin.module.css';
import { logout } from './actions';

const tabs = [
  ['dashboard', '/admin/dashboard', '운영 현황'],
  ['notices', '/notices', '공지사항'],
  ['learning', '/learning', '커리큘럼'],
  ['schedule', '/admin/operations/schedule', '수업 시간표'],
  ['coaching', '/admin/coaching', '학생·등록'],
  ['calendar', '/admin/calendar', '상담·시작일 달력'],
  ['accounts', '/admin/accounts', '선생님 관리'],
  ['receipts', '/admin/operations/receipts', '월 수납'],
  ['costs', '/admin/operations/costs', '비용·수익성'],
  ['closing', '/admin/operations/closing', '월 마감'],
  ['consultations', '/admin/inquiries', '상담문의'],
] as const;

export default function AdminTabs({ active }: { active: typeof tabs[number][0] | 'class' }) {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  useEffect(() => setPendingHref(null), [pathname]);

  return <nav className={styles.tabs} aria-label="관리 업무" style={{ flexWrap: 'wrap' }}>
    {tabs.map(([id, href, label]) => <Link key={id} href={href}
      aria-current={id === active ? 'page' : undefined}
      aria-busy={pendingHref === href || undefined}
      onClick={() => { if (pathname !== href) setPendingHref(href); }}
      className={`${styles.tab} ${id === active ? styles.tabOn : ''} ${pendingHref === href ? styles.tabPending : ''}`}>{label}</Link>)}<form action={logout}><button className={styles.tab} type="submit">로그아웃</button></form>
  </nav>;
}

