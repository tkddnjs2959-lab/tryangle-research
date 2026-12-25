'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from '../admin.module.css';

export default function DownloadButton({ fileName }: { fileName: string }) {
  const [state, setState] = useState<{ busy: boolean; ok?: boolean; text: string }>({ busy: false, text: '' });
  const router = useRouter();
  const download = async () => {
    setState({ busy: true, text: '파일을 만드는 중…' });
    try {
      const response = await fetch('/admin/backup/download', { method: 'POST' });
      if (!response.ok) {
        setState({ busy: false, ok: false, text: await response.text() });
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setState({ busy: false, ok: true, text: '내려받았습니다. 파일을 안전한 곳에 보관해 주세요.' });
      router.refresh();
    } catch {
      setState({ busy: false, ok: false, text: '내려받지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.' });
    }
  };
  return <div style={{ marginBottom: 14 }}>
    <button type="button" className={styles.btn} disabled={state.busy} onClick={download}>전체 자료 엑셀로 내려받기</button>
    {state.text && <p role={state.ok === false ? 'alert' : 'status'} style={{ fontWeight: 700, color: state.ok === false ? '#b42318' : '#23633a' }}>{state.text}</p>}
  </div>;
}
