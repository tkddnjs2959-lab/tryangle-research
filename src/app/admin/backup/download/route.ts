import { NextResponse } from 'next/server';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';
import { loadBackupSheets } from '@/lib/backup';
import { koreanToday } from '@/lib/learning';
import { buildXlsx } from '@/lib/xlsx';

export const dynamic = 'force-dynamic';

// 개인정보 전체가 나가므로 다른 사이트의 링크로는 시작되지 않게 POST만 받는다.
export async function POST(request: Request) {
  const identity = await currentAdminIdentity();
  if (!identity) return new NextResponse('로그인이 필요합니다.', { status: 401 });
  if (identity.role !== 'owner') return new NextResponse('대표 계정만 내려받을 수 있습니다.', { status: 403 });
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return new NextResponse('관리자 화면에서 내려받아 주세요.', { status: 403 });

  let file: Buffer;
  let rowCount: number;
  try {
    const backup = await loadBackupSheets(identity.displayLabel);
    file = buildXlsx(backup.sheets);
    rowCount = backup.rowCount;
  } catch (error) {
    console.error('[backup]', error);
    return new NextResponse('자료를 모두 읽지 못해 파일을 만들지 않았습니다. 잠시 후 다시 시도해 주세요.', { status: 500 });
  }
  await audit({ action: 'data_export', targetType: 'backup', summary: `운영 자료 ${rowCount}건을 엑셀로 내려받았습니다.`, detail: { rowCount } });
  return new NextResponse(new Uint8Array(file), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="tryangle-backup-${koreanToday()}.xlsx"; filename*=UTF-8''${encodeURIComponent(`트라이앵글_자료백업_${koreanToday()}.xlsx`)}`,
      'Cache-Control': 'no-store',
    },
  });
}
