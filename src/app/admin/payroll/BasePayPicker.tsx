'use client';
import { useState } from 'react';
import styles from '../admin.module.css';

const presets = [500000, 550000, 600000];
const won = (amount: number) => `${amount.toLocaleString('ko-KR')}원`;
const basisPattern = /^기본급: 주 1일 기준 월 ([\d,]+)원 × 주 (\d)일 = [\d,]+원$/m;

const readBasis = (note: string) => {
  const found = note.match(basisPattern);
  return found ? { rate: Number(found[1].replaceAll(',', '')), days: Number(found[2]) } : { rate: 0, days: 0 };
};
/** 산정 근거의 기본급 줄만 새로 쓰고, 직접 적은 내용은 그대로 둔다. */
const writeBasis = (note: string, line: string) => basisPattern.test(note) ? note.replace(basisPattern, line) : [line, note].filter(Boolean).join('\n');

/** 주 1일 기준 월 기본급과 주당 출근 일수를 골라 기본급과 산정 근거를 채운다. */
export default function BasePayPicker({ note, onPick }: { note: string; onPick: (amount: number, note: string) => void }) {
  const [{ rate, days }, setPicked] = useState(() => readBasis(note));
  const [custom, setCustom] = useState(() => rate > 0 && !presets.includes(rate));
  const pick = (next: { rate: number; days: number }) => {
    setPicked(next);
    if (!next.rate || !next.days) return;
    const amount = next.rate * next.days;
    onPick(amount, writeBasis(note, `기본급: 주 1일 기준 월 ${won(next.rate)} × 주 ${next.days}일 = ${won(amount)}`));
  };
  return <div className={styles.payPicker}>
    <div role="group" aria-label="주 1일 기준 월 기본급"><span>주 1일 출근 기준 월 기본급</span>
      <div>{presets.map(amount => <button key={amount} type="button" aria-pressed={!custom && rate === amount} onClick={() => { setCustom(false); pick({ rate: amount, days }); }}>{amount / 10000}만원</button>)}
        <button type="button" aria-pressed={custom} onClick={() => setCustom(true)}>직접 입력</button></div>
      {custom && <input className={styles.input} inputMode="numeric" aria-label="주 1일 기준 월 기본급 직접 입력 (원)" placeholder="예) 580,000" value={rate ? rate.toLocaleString('ko-KR') : ''} onChange={event => { const raw = event.target.value.replaceAll(',', ''); if (/^\d{0,8}$/.test(raw)) pick({ rate: Number(raw), days }); }} />}
    </div>
    <div role="group" aria-label="주당 출근 일수"><span>주당 출근 일수</span>
      <div>{[1, 2, 3, 4, 5, 6].map(count => <button key={count} type="button" aria-pressed={days === count} onClick={() => pick({ rate, days: count })}>주 {count}일</button>)}</div>
    </div>
    <p aria-live="polite">{rate && days ? <>{won(rate)} × 주 {days}일 = <strong>{won(rate * days)}</strong> · 아래 기본급에 넣었습니다. 금액은 직접 고칠 수 있습니다.</> : '금액과 일수를 고르면 기본급이 채워집니다.'}</p>
  </div>;
}
