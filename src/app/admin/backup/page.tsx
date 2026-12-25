import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { lastBackupAt } from '@/lib/backup';
import { koreanToday } from '@/lib/learning';
import AdminTabs from '../AdminTabs';
import DownloadButton from './DownloadButton';
import styles from '../admin.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '자료 백업 · 매체연기 어드민', robots: { index: false, follow: false } };

export default async function Page() {
  const identity = await currentAdminIdentity();
  if (!identity) redirect('/admin/login');
  const last = await lastBackupAt();
  const lastText = last === undefined ? '확인하지 못했습니다' : last ? new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long', timeStyle: 'short' }).format(new Date(last)) : '아직 없습니다';
  return <main className={styles.page}>
    <header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>자료 백업</h1></div></header>
    <AdminTabs active="backup" />
    <section className={styles.block}>
      <h2 className={styles.blockTitle}>전체 자료 내려받기</h2>
      <p>학생, 수업과 출결, 수납, 비용, 급여, 업체, 상담, 커리큘럼을 엑셀 파일 하나로 저장합니다. 자동 백업이 없으므로 한 달에 한 번은 내려받아 보관해 주세요.</p>
      <p>마지막으로 내려받은 때: <strong>{lastText}</strong></p>
      {identity.role === 'owner' ? <DownloadButton fileName={`트라이앵글_자료백업_${koreanToday()}.xlsx`} /> : <p>대표 계정만 내려받을 수 있습니다.</p>}
      <p className={styles.blockHint}>파일에는 학생 연락처, 급여, 업체 계좌가 들어 있습니다. 메신저로 보내지 말고 개인 보관함에 저장해 주세요. 학생 사진과 상담 녹취 원문은 포함되지 않습니다.</p>
    </section>
  </main>;
}
