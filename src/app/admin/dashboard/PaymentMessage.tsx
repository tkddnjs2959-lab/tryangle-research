'use client';
import { useEffect, useState } from 'react';
import dashboard from './dashboard.module.css';

const FOOTER_KEY = 'tryangle-payment-message-footer';
const readFooter = () => { try { return localStorage.getItem(FOOTER_KEY) ?? ''; } catch { return ''; } };

export function CopyPaymentMessage({ name, message }: { name: string; message: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [text, setText] = useState(message);
  const copy = async () => {
    // 덧붙일 말은 바로 전에 바뀌었을 수 있으므로 누를 때 읽는다.
    const footer = readFooter().trim();
    const text = footer ? `${message}\n\n${footer}` : message;
    setText(text);
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
      setTimeout(() => setState('idle'), 2500);
    } catch {
      setState('manual');
    }
  };
  return <>
    <button type="button" className={dashboard.copy} aria-label={`${name} 납부 안내 문구 복사`} onClick={copy}><span aria-live="polite">{state === 'copied' ? '복사됨' : '안내 복사'}</span></button>
    {state === 'manual' && <textarea className={dashboard.manualCopy} readOnly rows={5} value={text} aria-label={`${name} 납부 안내 문구`} onFocus={event => event.currentTarget.select()} />}
  </>;
}

/** 계좌번호처럼 모든 안내에 붙일 문구. 이 기기의 브라우저에만 저장한다. */
export function PaymentMessageFooter({ sample }: { sample: string }) {
  const [footer, setFooter] = useState('');
  useEffect(() => setFooter(readFooter()), []);
  const save = (value: string) => {
    setFooter(value);
    try { localStorage.setItem(FOOTER_KEY, value); } catch { /* 저장이 막힌 브라우저에서는 기본 문구만 쓴다. */ }
  };
  return <details className={dashboard.footer}>
    <summary>안내 문구 보기·덧붙이기</summary>
    <label>모든 안내 끝에 덧붙일 말 (예: 입금 계좌)<textarea rows={2} maxLength={300} value={footer} onChange={event => save(event.target.value)} /></label>
    <small>이 기기에만 저장됩니다.</small>
    <pre>{footer.trim() ? `${sample}\n\n${footer.trim()}` : sample}</pre>
  </details>;
}
