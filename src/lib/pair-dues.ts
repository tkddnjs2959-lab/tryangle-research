import { monthlyDueForMonth } from './monthly-tuition';
import { recurringTuitionDue, type TuitionAnchor } from './tuition-recurring';

type Registration = { service_month: string; paid_date: string | null };

export const addMonths = (month: string, count: number) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + count, 1)).toISOString().slice(0, 7);

/**
 * 2:1 월 수강료 중 아직 납부 전인 달과 납부 예정일.
 * 월말 전후로 놓치지 않도록 지난달·이번 달·다음 달을 함께 본다.
 * 지난달은 실제로 수업이 있었거나 수납 기록이 만들어진 경우에만 포함한다.
 */
export function openPairDues({ first, today, registrations, anchors, attendedMonths }: {
  first: string | null | undefined;
  today: string;
  registrations: Registration[];
  anchors: TuitionAnchor[];
  attendedMonths: Set<string>;
}) {
  const current = today.slice(0, 7);
  return [-1, 0, 1].flatMap(offset => {
    const month = addMonths(current, offset);
    const registration = registrations.find(row => row.service_month.startsWith(month));
    if (registration?.paid_date) return [];
    if (first && month < first.slice(0, 7)) return [];
    if (offset < 0 && !registration && !attendedMonths.has(month)) return [];
    const due = recurringTuitionDue(`${month}-01`, monthlyDueForMonth(first, month), anchors);
    return due ? [{ month, due }] : [];
  });
}
