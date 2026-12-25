'use client';
import { useState, type ReactNode } from 'react';
import ActionForm from '@/app/learning/ActionForm';
import type { ActionResult } from '@/lib/action-result';
import lessons from '@/app/lessons/lessons.module.css';

export type Choice = { id: string; title: string; detail: string };

/** 여러 수업을 골라 한 번에 처리하는 목록. */
export default function SelectForm({ action, choices, initiallyAll, submit, children }: { action: (form: FormData) => Promise<ActionResult>; choices: Choice[]; initiallyAll: boolean; submit: string; children?: ReactNode }) {
  const [picked, setPicked] = useState(new Set(initiallyAll ? choices.map(choice => choice.id) : []));
  const count = choices.filter(choice => picked.has(choice.id)).length;
  const toggle = (id: string) => setPicked(previous => { const next = new Set(previous); if (!next.delete(id)) next.add(id); return next; });
  return <ActionForm action={action} className={lessons.form}>
    <div>
      <label className={lessons.check} style={{ display: 'flex' }}><input type="checkbox" checked={count === choices.length} onChange={() => setPicked(new Set(count === choices.length ? [] : choices.map(choice => choice.id)))} /><b>모두 선택</b></label>
      {choices.map(choice => <label key={choice.id} className={lessons.check} style={{ display: 'flex' }}><input type="checkbox" name="session" value={choice.id} checked={picked.has(choice.id)} onChange={() => toggle(choice.id)} /><span>{choice.title} <small>{choice.detail}</small></span></label>)}
    </div>
    {children}
    <button className={lessons.save} disabled={!count}>{count}{submit}</button>
  </ActionForm>;
}
