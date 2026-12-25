'use client';
import { useState, useTransition, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { readableError, unwrap, type ActionResult } from '@/lib/action-result';

type Props = {
  action: (form: FormData) => Promise<ActionResult>;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 새로 추가하는 폼은 저장 후 입력칸을 비운다. 실패하면 입력한 내용을 그대로 둔다. */
  resetOnSuccess?: boolean;
  /** 자료가 많은 화면은 router.refresh()가 끝나지 않는 때가 있어 전체를 새로 연다. */
  reloadOnSuccess?: boolean;
};

export default function ActionForm({ action, children, className, style, resetOnSuccess = false, reloadOnSuccess = false }: Props) {
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target, (event.nativeEvent as SubmitEvent).submitter);
    start(async () => {
      try {
        unwrap(await action(form));
        if (resetOnSuccess) target.reset();
        setResult({ ok: true, text: '저장했습니다.' });
        if (reloadOnSuccess) window.location.reload();
        else router.refresh();
      } catch (error) {
        setResult({ ok: false, text: readableError(error) });
      }
    });
  };
  const layout = className ? undefined : { display: 'grid', gap: 10 };
  return <form onSubmit={submit}>
    <fieldset disabled={pending} className={className} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, ...layout, ...style }}>{children}</fieldset>
    {(pending || result) && <p role={result && !result.ok && !pending ? 'alert' : 'status'} style={{ margin: '8px 0 0', fontWeight: 700, color: !pending && result && !result.ok ? '#b42318' : '#23633a' }}>{pending ? '저장 중…' : result?.text}</p>}
  </form>;
}
