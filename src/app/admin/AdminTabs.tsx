'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './admin.module.css';
import { logout } from './actions';

const groups = [
  { id: 'home', label: '홈', items: [
    { id: 'dashboard', href: '/admin/dashboard', label: '홈' },
  ] },
  { id: 'lessons', label: '시간표', items: [
    { id: 'schedule', href: '/admin/operations/schedule', label: '수업 시간표' },
    { id: 'learning', href: '/learning', label: '커리큘럼·출결' },
    { id: 'makeups', href: '/admin/makeups', label: '휴강·보강' },
    { id: 'seats', href: '/admin/seats', label: '2:1 빈자리' },
  ] },
  { id: 'people', label: '학생', items: [
    { id: 'coaching', href: '/admin/coaching', label: '학생 목록' },
    { id: 'scripts', href: '/lessons/scripts', label: '대본 보관함' },
    { id: 'consultations', href: '/admin/inquiries', label: '상담 문의' },
    { id: 'calendar', href: '/admin/calendar', label: '상담 달력' },
  ] },
  { id: 'receipts', label: '수납', items: [
    { id: 'receipts', href: '/admin/operations/receipts', label: '수납' },
  ] },
  { id: 'finance', label: '경영', items: [
    { id: 'revenue', href: '/admin/revenue', label: '손익 보고' },
    { id: 'costs', href: '/admin/operations/costs', label: '비용' },
    { id: 'payroll', href: '/admin/payroll', label: '급여' },
    { id: 'vendors', href: '/admin/vendors', label: '업체 정보' },
  ] },
  { id: 'settings', label: '설정', items: [
    { id: 'accounts', href: '/admin/accounts', label: '선생님 계정' },
    { id: 'notices', href: '/notices', label: '공지사항' },
    { id: 'backup', href: '/admin/backup', label: '자료 백업' },
  ] },
] as const;

type ActiveTab = 'makeups' | 'seats' | 'scripts' | 'vendors' | 'payroll' | 'revenue' | 'dashboard' | 'receipts' | 'costs' | 'closing' | 'schedule' | 'learning' | 'coaching' | 'accounts' | 'calendar' | 'consultations' | 'notices' | 'backup' | 'class';

export default function AdminTabs({ active: tab }: { active: ActiveTab }) {
  // 월 마감 상세는 손익 보고에서, 기수 화면은 학생 메뉴에서 들어간다.
  const active = tab === 'closing' ? 'revenue' : tab === 'class' ? 'coaching' : tab;
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  useEffect(() => { setPendingHref(null); setMore(false); }, [pathname]);
  const current = groups.find(group => group.items.some(item => item.id === active)) ?? groups[0];
  const navLink = (href: string) => ({
    'aria-busy': pendingHref === href || undefined,
    onClick: () => { if (pathname !== href) setPendingHref(href); },
  });

  // 폰에서는 자주 쓰는 메뉴를 화면 아래에 두고 나머지는 더보기로 모은다.
  const direct = groups.filter(group => !['finance', 'settings'].includes(group.id));
  const rest = groups.filter(group => ['finance', 'settings'].includes(group.id));

  return <><div className={`${styles.adminNav} ${current.items.length > 1 ? '' : styles.adminNavSolo}`}>
    <div className={styles.adminNavTop}>
      <nav className={styles.adminNavPrimary} aria-label="관리자 상위 메뉴">
        {groups.map(group => <Link key={group.id} href={group.items[0].href}
          aria-current={group.id === current.id ? 'location' : undefined}
          className={`${styles.adminNavGroup} ${group.id === current.id ? styles.adminNavGroupOn : ''} ${pendingHref === group.items[0].href ? styles.tabPending : ''}`}
          {...navLink(group.items[0].href)}>{group.label}</Link>)}
      </nav>
      <form action={logout}><button className={styles.adminNavLogout} type="submit">로그아웃</button></form>
    </div>
    {current.items.length > 1 && <nav className={styles.adminNavSecondary} aria-label={`${current.label} 하위 메뉴`}>
      {current.items.map(item => <Link key={item.id} href={item.href}
        aria-current={item.id === active ? 'page' : undefined}
        className={`${styles.adminNavItem} ${item.id === active ? styles.adminNavItemOn : ''} ${pendingHref === item.href ? styles.tabPending : ''}`}
        {...navLink(item.href)}>{item.label}</Link>)}
    </nav>}
  </div>
  {more && <button type="button" className={styles.bottomBackdrop} aria-label="메뉴 닫기" onClick={() => setMore(false)}/>}
  <nav className={styles.bottomNav} aria-label="폰 메뉴" onKeyDown={event => { if (event.key === 'Escape') setMore(false); }}>
    {more && <div id="more-menu" className={styles.bottomMore}>
      {rest.map(group => <div key={group.id}><strong>{group.label}</strong>{group.items.map(item => <Link key={item.id} href={item.href} aria-current={item.id === active ? 'page' : undefined} {...navLink(item.href)}>{item.label}</Link>)}</div>)}
      <form action={logout}><button type="submit">로그아웃</button></form>
    </div>}
    {direct.map(group => <Link key={group.id} href={group.items[0].href} aria-current={group.id === current.id ? 'location' : undefined} className={pendingHref === group.items[0].href ? styles.tabPending : undefined} {...navLink(group.items[0].href)}>{group.label}</Link>)}
    <button type="button" aria-expanded={more} aria-controls="more-menu" aria-current={rest.some(group => group.id === current.id) ? 'location' : undefined} onClick={() => setMore(previous => !previous)}>더보기</button>
  </nav></>;
}
