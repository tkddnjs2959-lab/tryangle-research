import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { loadStudentProfits } from '@/lib/student-profit-server';
import AdminTabs from '../../AdminTabs';
import styles from '../../admin.module.css';
import chart from '../revenue.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '학생별 매출 · 매체연기 어드민', robots: { index: false, follow: false } };

const money = (amount: number) => `${Math.round(amount).toLocaleString('ko-KR')}원`;
const planNames: Record<string, string> = { one_lead: '1:1 대표', one_team: '1:1 소속', pair_once: '2:1 주 1회', pair_twice: '2:1 주 2회' };
const statusNames: Record<string, string> = { waitlist: '대기생', unregistered: '미등록', prospective: '미등록', leave: '휴학생', withdrawn: '퇴원생', done: '퇴원생', archived: '퇴원생' };

export default async function StudentProfitPage({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const me = await currentAdminIdentity();
  if (!me) redirect('/admin/login');
  const profits = me.role === 'owner' ? await loadStudentProfits() : null;
  if (!profits) redirect('/admin/revenue');
  const sort = (await searchParams).sort === 'sales' ? 'sales' : 'profit';
  const rows = [...profits.values()].filter(row => row.sales || row.lessons).sort((a, b) => b[sort] - a[sort] || a.name.localeCompare(b.name, 'ko'));
  const sum = (list: typeof rows, key: 'sales' | 'taught' | 'vat' | 'pay' | 'profit') => list.reduce((total, row) => total + row[key], 0);
  const max = Math.max(1, ...rows.map(row => Math.max(row.sales, row.profit)));
  const plans = Object.keys(planNames).map(plan => ({ plan, list: rows.filter(row => row.plan === plan) })).filter(group => group.list.length);
  const missingPay = [...new Set(rows.flatMap(row => row.missingPay))].sort();
  const taught = sum(rows, 'taught');

  return <main className={styles.page}>
    <header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>학생별 매출과 공헌이익</h1></div></header>
    <AdminTabs active="revenue"/>
    <p><Link href="/admin/revenue">손익 보고로 돌아가기</Link></p>
    <section className={styles.block} aria-label="전체 합계">
      <p className={chart.hint}>첫 등록부터 오늘까지의 누적 금액이고, 대표만 볼 수 있습니다. 총 매출은 실제로 받은 수강료입니다. 공헌이익은 진행한 수업 금액에서 매출 부가세(11분의 1)와 그 수업의 선생님 급여 몫을 뺀 금액입니다.</p>
      <div className={chart.renewalCards}>
        <div><span>총 매출</span><strong>{money(sum(rows, 'sales'))}</strong><small>학생 {rows.length}명</small></div>
        <div><span>진행한 수업 금액</span><strong>{money(taught)}</strong><small>부가세 {money(sum(rows, 'vat'))} 포함 · 남은 수업 제외</small></div>
        <div><span>선생님 급여 몫</span><strong>{money(sum(rows, 'pay'))}</strong><small>진행한 수업에 든 급여</small></div>
        <div><span>공헌이익</span><strong>{money(sum(rows, 'profit'))}</strong><small>{taught ? `수업 금액의 ${Math.round(sum(rows, 'profit') / taught * 100)}%` : '지난 수업이 없습니다'}</small></div>
      </div>
      {missingPay.length > 0 && <p className={styles.warn}>{missingPay.join(', ')} 급여 기록이 없어 공헌이익이 실제보다 크게 보입니다. <Link href={`/admin/payroll?month=${missingPay[0]}`}>급여 입력</Link></p>}
      <h2>상품별 학생 1명 평균</h2>
      {plans.map(({ plan, list }) => <p key={plan} className={chart.renewalRow}><strong>{planNames[plan]}</strong><span>{list.length}명 · 매출 {money(sum(list, 'sales') / list.length)} · 공헌이익 {money(sum(list, 'profit') / list.length)}</span></p>)}
    </section>
    <section className={styles.block} aria-labelledby="students">
      <h2 id="students" className={styles.blockTitle}>학생별 비교</h2>
      <nav className={styles.tabs} aria-label="정렬">{([['profit', '공헌이익순'], ['sales', '총 매출순']] as const).map(([key, label]) =>
        <Link key={key} href={`/admin/revenue/students?sort=${key}`} className={`${styles.tab} ${sort === key ? styles.tabOn : ''}`} aria-current={sort === key ? 'page' : undefined}>{label}</Link>)}</nav>
      {rows.length ? <ol className={chart.profitList}>{rows.map(row => <li key={row.studentId}>
        <header><Link href={`/admin/coaching?q=${encodeURIComponent(row.name)}`}>{row.name}</Link><small>{planNames[row.plan ?? ''] ?? '상품 미정'}{statusNames[row.status] && ` · ${statusNames[row.status]}`}</small></header>
        <div className={chart.pnlBar}><span>총 매출</span><i style={{ width: `${row.sales / max * 100}%` }}/><b>{money(row.sales)}</b></div>
        <div className={`${chart.pnlBar} ${chart.profitBar}`}><span>공헌이익</span><i style={{ width: `${Math.max(0, row.profit) / max * 100}%` }}/><b className={row.profit < 0 ? styles.danger : undefined}>{money(row.profit)}</b></div>
        <small>지난 수업 {row.lessons}회 {money(row.taught)}{row.vat > 0 && ` − 부가세 ${money(row.vat)}`}{row.pay > 0 && ` − 급여 ${money(row.pay)}`}</small>
        {row.taught > row.sales + 1 && <p className={styles.warn}>받은 수강료보다 진행한 수업이 많습니다. 수납 기록을 확인해 주세요.</p>}
      </li>)}</ol> : <p>수납이나 수업 기록이 있는 학생이 없습니다.</p>}
      <p className={chart.hint}>급여는 그 달 선생님이 맡은 타임 수로 똑같이 나누고, 2:1 타임은 함께 들은 학생 수로 다시 나눕니다. 급여를 받지 않는 대표 수업은 급여가 0원이라 공헌이익이 높게 나옵니다. 임차료·광고비 같은 공통 비용은 빼지 않았습니다.</p>
    </section>
  </main>;
}
