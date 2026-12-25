type PayrollAmounts = { base_amount: number; lesson_amount: number; allowance_amount: number; bonus_amount: number };

/** 공제 전 지급액. 사업 비용은 실지급액이 아니라 이 금액으로 본다. */
export const payrollGross = (row: PayrollAmounts) =>
  Number(row.base_amount) + Number(row.lesson_amount) + Number(row.allowance_amount) + Number(row.bonus_amount);
