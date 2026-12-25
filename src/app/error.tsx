'use client';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const button = { minHeight: 44, padding: '0 20px', border: '1px solid #211b20', borderRadius: 10, font: 'inherit', fontWeight: 700, cursor: 'pointer' } as const;
  return <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, background: '#f8f5f4', color: '#211b20' }}>
    <div role="alert" style={{ maxWidth: 420, textAlign: 'center' }}>
      <h1 style={{ margin: '0 0 10px', fontSize: 22 }}>화면을 불러오지 못했습니다</h1>
      <p style={{ margin: '0 0 20px', color: '#70646b' }}>방금 입력한 내용이 저장되지 않았을 수 있습니다. 다시 시도한 뒤 저장 여부를 확인해 주세요.</p>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
        <button type="button" onClick={reset} style={{ ...button, background: '#211b20', color: '#fff' }}>다시 시도</button>
        <button type="button" onClick={() => window.history.back()} style={{ ...button, background: '#fff', color: '#211b20' }}>이전 화면</button>
      </div>
    </div>
  </main>;
}
