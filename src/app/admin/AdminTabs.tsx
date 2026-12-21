'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './admin.module.css';
import { logout } from './actions';

const groups = [
  { id: 'overview', label: '운영·재무', items: [
    { id: 'dashboard', href: '/admin/dashboard', label: '운영 현황' },
    { id: 'receipts', href: '/admin/operations/receipts', label: '월 수납' },
    { id: 'revenue', href: '/admin/revenue', label: '매출 분석' },
    { id: 'costs', href: '/admin/operations/costs', label: '비용·수익성' },
    { id: 'closing', href: '/admin/operations/closing', label: '월 마감' },
    { id: 'payroll', href: '/admin/payroll', label: '급여 관리' },
  ] },
  { id: 'lessons', label: '수업 운영', items: [
    { id: 'schedule', href: '/admin/operations/schedule', label: '수업 시간표' },
    { id: 'learning', href: '/learning', label: '커리큘럼' },
  ] },
  { id: 'people', label: '학생·선생님', items: [
    { id: 'coaching', href: '/admin/coaching', label: '학생·등록' },
    { id: 'accounts', href: '/admin/accounts', label: '선생님 관리' },
  ] },
  { id: 'communication', label: '상담·공지', items: [
    { id: 'calendar', href: '/admin/calendar', label: '상담·시작일 달력' },
    { id: 'consultations', href: '/admin/inquiries', label: '상담문의' },
    { id: 'notices', href: '/notices', label: '공지사항' },
  ] },
] as const;

type ActiveTab = 'payroll' | 'revenue' | 'dashboard' | 'receipts' | 'costs' | 'closing' | 'schedule' | 'learning' | 'coaching' | 'accounts' | 'calendar' | 'consultations' | 'notices' | 'class';

export default function AdminTabs({ active }: { active: ActiveTab }) {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  useEffect(() => setPendingHref(null), [pathname]);
  const current = groups.find(group => group.items.some(item => item.id === active)) ?? groups[2];
  const navLink = (href: string) => ({
    'aria-busy': pendingHref === href || undefined,
    onClick: () => { if (pathname !== href) setPendingHref(href); },
  });

  return <div className={styles.adminNav}>
    <div className={styles.adminNavTop}>
      <nav className={styles.adminNavPrimary} aria-label="관리자 상위 메뉴">
        {groups.map(group => <Link key={group.id} href={group.items[0].href}
          aria-current={group.id === current.id ? 'location' : undefined}
          className={`${styles.adminNavGroup} ${group.id === current.id ? styles.adminNavGroupOn : ''} ${pendingHref === group.items[0].href ? styles.tabPending : ''}`}
          {...navLink(group.items[0].href)}>{group.label}</Link>)}
      </nav>
      <form action={logout}><button className={styles.adminNavLogout} type="submit">로그아웃</button></form>
    </div>
    <nav className={styles.adminNavSecondary} aria-label={`${current.label} 하위 메뉴`}>
      {current.items.map(item => <Link key={item.id} href={item.href}
        aria-current={item.id === active ? 'page' : undefined}
        className={`${styles.adminNavItem} ${item.id === active ? styles.adminNavItemOn : ''} ${pendingHref === item.href ? styles.tabPending : ''}`}
        {...navLink(item.href)}>{item.label}</Link>)}
    </nav>
  </div>;
}
