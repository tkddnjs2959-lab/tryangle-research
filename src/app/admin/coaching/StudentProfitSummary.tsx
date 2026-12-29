import Link from 'next/link';
import type { StudentProfit } from '@/lib/student-profit';
import chart from '../revenue/revenue.module.css';

const money = (amount: number) => `${Math.round(amount).toLocaleString('ko-KR')}원`;

/** 학생 상세의 매출·공헌이익 요약. 서버가 대표에게만 자료를 내려보낸다. */
export default function StudentProfitSummary({ profit }: { profit: StudentProfit }) {
  return <section aria-label="매출과 공헌이익" style={{ marginBottom: 18 }}>
    <div className={chart.renewalCards}>
      <div><span>총 매출</span><strong>{money(profit.sales)}</strong><small>지금까지 받은 수강료 {profit.payments}번</small></div>
      <div><span>공헌이익</span><strong>{money(profit.profit)}</strong><small>{profit.taught ? `수업 금액의 ${Math.round(profit.profit / profit.taught * 100)}%` : '지난 수업이 없습니다'}</small></div>
      <div><span>진행한 수업 금액</span><strong>{money(profit.taught)}</strong><small>지난 수업 {profit.lessons}회 · 부가세 {money(profit.vat)} 포함</small></div>
      <div><span>선생님 급여 몫</span><strong>{money(profit.pay)}</strong><small>{profit.missingPay.length ? `${profit.missingPay.join(', ')} 급여 기록 없음` : '수업 타임으로 나눈 금액'}</small></div>
    </div>
    <p className={chart.hint}>공헌이익은 진행한 수업 금액에서 매출 부가세(11분의 1)와 선생님 급여 몫을 뺀 금액입니다. 대표만 볼 수 있습니다. <Link href="/admin/revenue/students">학생별 비교</Link></p>
  </section>;
}
