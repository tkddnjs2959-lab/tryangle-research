/**
 * 매출 부가세. 수강료는 부가세가 포함된 금액이고 일반과세자라고 보아 매출의 11분의 1로 계산한다.
 * 비용에 들어 있는 매입 부가세 공제는 반영하지 않는다.
 *
 * 부가세를 내지 않게 되면 마지막으로 내는 달을 'YYYY-MM'으로 적는다.
 * 그 다음 달부터만 0원이 되고 지난달 영업이익은 그대로 남는다.
 */
const LAST_VAT_MONTH: string | null = null;

export function salesVat(month: string, sales: number) {
  return LAST_VAT_MONTH && month > LAST_VAT_MONTH ? 0 : Math.round(sales / 11);
}
