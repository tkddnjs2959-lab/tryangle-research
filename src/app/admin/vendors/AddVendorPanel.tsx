'use client';
import { useState, type ReactNode } from 'react';
import styles from '../admin.module.css';

/** 첫 업체를 저장해 목록이 생겨도 저장 안내가 보이도록 처음 열림 상태를 유지한다. */
export default function AddVendorPanel({ initiallyOpen, children }: { initiallyOpen: boolean; children: ReactNode }) {
  const [open] = useState(initiallyOpen);
  return <details className={styles.block} open={open}>
    <summary className={styles.vendorSummary}>새 업체 추가</summary>
    {children}
  </details>;
}
