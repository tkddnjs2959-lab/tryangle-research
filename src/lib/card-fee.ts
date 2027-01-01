/**
 * 카드수수료. 대부분 카드 단말기로 결제하므로 결제 수단을 나누지 않고 월 매출 전체에 매긴다.
 * 0.4%는 영세 가맹점(연매출 3억원 이하) 신용카드 수수료율이다. 부가세가 포함된 결제 금액에 매기므로 부가세를 빼기 전 매출을 넣는다.
 */
const CARD_FEE_RATE = 0.004;

/** 반올림하지 않으므로 화면에서 반올림한다. */
export function cardFee(sales: number) {
  return sales * CARD_FEE_RATE;
}
