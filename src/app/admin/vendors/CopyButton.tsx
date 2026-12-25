'use client';
import { useState } from 'react';
import styles from '../admin.module.css';

export default function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('done');
    } catch {
      setState('failed');
    }
    setTimeout(() => setState('idle'), 2000);
  };
  return <button type="button" className={`${styles.btn} ${styles.ghost} ${styles.sm}`} onClick={copy} aria-live="polite">
    {state === 'done' ? '복사했습니다' : state === 'failed' ? '복사하지 못했습니다' : label}
  </button>;
}
