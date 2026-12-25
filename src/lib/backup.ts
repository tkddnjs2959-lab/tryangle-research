import 'server-only';
import { db } from './supabase';
import { readAll } from './read-all';
import type { Cell, Sheet } from './xlsx';

type Row = Record<string, unknown>;
/** [DB 열, 엑셀 제목]. 'student'는 학생 이름으로 바꿔 넣는다. */
type Table = { table: string; sheet: string; order: string[]; columns: [string, string][] };

/** 비밀번호·로그인 정보는 넣지 않는다. 새 업무 표를 만들면 여기에 추가한다. */
const tables: Table[] = [
  { table: 'coaching_students', sheet: '학생', order: ['name', 'id'], columns: [['name', '이름'], ['status', '상태'], ['lesson_plan', '수강 상품'], ['monthly_tuition', '수강료'], ['homeroom_teacher', '담임'], ['assistant_teacher', '부담임'], ['first_start_date', '첫 수업일'], ['contact', '연락처'], ['email', '이메일'], ['birth_year', '출생연도'], ['gender', '성별'], ['residence', '거주지'], ['school', '학교'], ['university', '대학'], ['level', '수준'], ['note', '메모'], ['preferred_slots', '희망 시간'], ['weekly_schedule', '고정 시간'], ['weekly_schedule_effective_on', '고정 시간 적용일'], ['created_at', '등록일시'], ['id', '학생 ID']] },
  { table: 'student_status_changes', sheet: '학생 상태 변경', order: ['changed_on', 'id'], columns: [['changed_on', '변경일'], ['student', '학생'], ['previous_status', '이전 상태'], ['status', '바뀐 상태'], ['reason', '사유'], ['student_id', '학생 ID'], ['id', '기록 ID']] },
  { table: 'lesson_sessions', sheet: '수업', order: ['lesson_date', 'start_time', 'id'], columns: [['lesson_date', '수업일'], ['start_time', '시작'], ['end_time', '종료'], ['student', '학생'], ['teacher_name', '선생님'], ['attendance', '출결'], ['deduct', '차감'], ['reason', '출결 사유'], ['tuition_amount', '수업 기준 금액'], ['tuition_session_count', '기준 횟수'], ['makeup_for', '보강 원래 수업 ID'], ['student_id', '학생 ID'], ['id', '수업 ID']] },
  { table: 'coaching_monthly_registrations', sheet: '2대1 수납', order: ['service_month', 'id'], columns: [['service_month', '수납 월'], ['student', '학생'], ['lesson_plan', '수강 상품'], ['teacher', '담임'], ['tuition', '금액'], ['paid_date', '납부일'], ['deferral_status', '연기 상태'], ['deferral_original_due_on', '원래 납부일'], ['deferral_requested_due_on', '연기 납부일'], ['deferral_reason', '연기 사유'], ['student_id', '학생 ID'], ['id', '수납 ID']] },
  { table: 'lesson_packages', sheet: '1대1 수납', order: ['paid_on', 'id'], columns: [['paid_on', '납부일'], ['starts_on', '수강권 시작일'], ['student', '학생'], ['amount', '금액'], ['student_id', '학생 ID'], ['id', '수강권 ID']] },
  { table: 'tuition_due_overrides', sheet: '납부일 변경', order: ['due_on', 'student_id', 'kind', 'cycle_on'], columns: [['student', '학생'], ['kind', '구분'], ['cycle_on', '기준일'], ['due_on', '변경 납부일'], ['updated_at', '변경일시'], ['student_id', '학생 ID']] },
  { table: 'private_tuition_deferrals', sheet: '1대1 납부 연기', order: ['due_on', 'id'], columns: [['student', '학생'], ['original_due_on', '원래 납부일'], ['due_on', '납부일'], ['requested_due_on', '연기 납부일'], ['reason', '사유'], ['status', '상태'], ['student_id', '학생 ID'], ['id', '연기 ID']] },
  { table: 'operating_expenses', sheet: '비용', order: ['expense_date', 'id'], columns: [['expense_date', '발생일'], ['category', '분류'], ['description', '내용'], ['amount', '금액'], ['id', '비용 ID']] },
  { table: 'marketing_spend_daily', sheet: '광고비', order: ['spend_date', 'id'], columns: [['spend_date', '집행일'], ['platform', '매체'], ['account_name', '계정'], ['campaign', '캠페인'], ['spend', '금액'], ['impressions', '노출'], ['clicks', '클릭'], ['note', '메모'], ['id', '광고비 ID']] },
  { table: 'trainer_payroll', sheet: '급여', order: ['payroll_month', 'id'], columns: [['payroll_month', '급여 월'], ['teacher_name', '선생님'], ['base_amount', '기본급'], ['lesson_amount', '수업급'], ['allowance_amount', '수당'], ['bonus_amount', '상여'], ['income_tax', '소득세'], ['local_tax', '지방소득세'], ['insurance_amount', '보험 공제'], ['other_deduction', '기타 공제'], ['paid_on', '지급일'], ['calculation_note', '산정 근거'], ['memo', '메모'], ['id', '급여 ID']] },
  { table: 'vendors', sheet: '업체', order: ['name', 'id'], columns: [['name', '업체 이름'], ['category', '분류'], ['active', '거래 중'], ['contact_name', '담당자'], ['phone', '연락처'], ['email', '이메일'], ['address', '주소'], ['business_number', '사업자등록번호'], ['bank_name', '은행'], ['account_number', '계좌번호'], ['account_holder', '예금주'], ['memo', '메모'], ['id', '업체 ID']] },
  { table: 'coaching_consultations', sheet: '학생 상담', order: ['consultation_date', 'id'], columns: [['consultation_date', '상담일'], ['consultation_time', '시간'], ['student', '학생'], ['teacher', '담당'], ['status', '상태'], ['note', '내용'], ['next_action', '후속 조치'], ['follow_up_date', '다음 상담일'], ['follow_up_time', '다음 상담 시간'], ['student_id', '학생 ID'], ['id', '상담 ID']] },
  { table: 'inquiries', sheet: '상담 문의', order: ['created_at', 'id'], columns: [['created_at', '접수일시'], ['name', '이름'], ['contact', '연락처'], ['message', '문의 내용'], ['status', '접수 상태'], ['admin_memo', '메모'], ['source', '유입'], ['medium', '매체'], ['campaign', '캠페인'], ['id', '문의 ID']] },
  { table: 'inquiry_workflow', sheet: '문의 진행', order: ['updated_at', 'inquiry_id'], columns: [['inquiry_id', '문의 ID'], ['stage', '단계'], ['assignee', '담당'], ['next_contact_on', '다음 연락일'], ['appointment_on', '상담 예약일'], ['note', '메모'], ['updated_at', '변경일시']] },
  { table: 'learning_classes', sheet: '반', order: ['month', 'id'], columns: [['month', '월'], ['name', '반 이름'], ['students', '학생'], ['notice', '안내'], ['id', '반 ID']] },
  { table: 'learning_plans', sheet: '커리큘럼', order: ['lesson_date', 'start_time', 'class_id', 'teacher_name'], columns: [['lesson_date', '수업일'], ['start_time', '시작'], ['teacher_name', '선생님'], ['topic', '주제'], ['content', '내용'], ['preparation', '준비'], ['class_id', '반 ID']] },
  { table: 'lesson_feedback', sheet: '수업 피드백', order: ['created_at', 'id'], columns: [['created_at', '작성일시'], ['student', '학생'], ['author_name', '작성자'], ['body', '내용'], ['published', '공개'], ['session_id', '수업 ID'], ['student_id', '학생 ID'], ['id', '피드백 ID']] },
  { table: 'lesson_logs', sheet: '수업 일지', order: ['created_at', 'session_id'], columns: [['created_at', '작성일시'], ['student', '학생'], ['author_name', '작성자'], ['did', '한 것'], ['improve', '보완할 점'], ['next_plan', '다음에 할 것'], ['script_fit', '대본 적합'], ['script_id', '대본 ID'], ['student_id', '학생 ID'], ['session_id', '수업 ID']] },
  { table: 'student_cards', sheet: '학생 카드', order: ['student_id'], columns: [['student', '학생'], ['goal', '목표'], ['image', '어울리는 이미지'], ['strengths', '강점'], ['improvements', '보완할 점'], ['avoid', '피할 소재'], ['updated_at', '변경일시'], ['student_id', '학생 ID']] },
  { table: 'scripts', sheet: '대본', order: ['title', 'id'], columns: [['title', '제목'], ['source', '출처'], ['mood', '분위기'], ['fits', '어울리는 학생'], ['link', '파일 주소'], ['memo', '메모'], ['archived', '안 씀'], ['id', '대본 ID']] },
  { table: 'lesson_makeups', sheet: '보강', order: ['updated_at', 'original_session_id'], columns: [['original_session_id', '원래 수업 ID'], ['makeup', '처리'], ['makeup_session_id', '보강 수업 ID'], ['updated_at', '변경일시']] },
  { table: 'portal_announcements', sheet: '공지', order: ['created_at', 'id'], columns: [['created_at', '작성일시'], ['title', '제목'], ['body', '내용'], ['audience', '대상'], ['published', '게시'], ['id', '공지 ID']] },
];

const labels: Record<string, Record<string, string>> = {
  lesson_plan: { one_lead: '1:1 대표', one_team: '1:1 소속', pair_once: '2:1 주 1회', pair_twice: '2:1 주 2회' },
  attendance: { present: '출석', late: '지각', absent: '결석', canceled: '취소', closure: '휴강' },
  category: { trainer: '트레이너 인건비', rent: '공간·임차료', marketing: '광고·마케팅', production: '촬영·제작', utilities: '관리·공과금', supplies: '소모품', other: '기타' },
  script_fit: { good: '잘 맞음', soso: '보통', bad: '안 맞음' },
  makeup: { planned: '보강 잡음', waived: '보강 안 함' },
  kind: { pair: '2:1', private: '1:1' },
};
const amounts = new Set(['amount', 'tuition', 'monthly_tuition', 'tuition_amount', 'spend']);
const korean = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' });

function toCell(column: string, value: unknown): Cell {
  if (value === null || value === undefined) return null;
  if (column.endsWith('_at')) return korean.format(new Date(String(value)));
  if (amounts.has(column) || column.endsWith('_amount')) return Number(value);
  if (typeof value === 'object') return JSON.stringify(value);
  if (typeof value === 'string') return labels[column]?.[value] ?? value;
  return value as Cell;
}

/** 운영 자료 전체를 시트로 만든다. 하나라도 읽지 못하면 불완전한 파일 대신 오류를 낸다. */
export async function loadBackupSheets(createdBy: string): Promise<{ sheets: Sheet[]; rowCount: number }> {
  const read = async (table: string, order: string[]) => {
    const result = await readAll<Row>((from, to) => order
      .reduce((query, column) => query.order(column), db().from(table).select('*'))
      .range(from, to));
    if (result.error) throw new Error(`${table} 자료를 읽지 못했습니다.`);
    return result.data;
  };
  const [attendance, ...data] = await Promise.all([read('lesson_attendance', ['session_id']), ...tables.map(item => read(item.table, item.order))]);
  const names = new Map(data[0].map(row => [row.id, row.name]));
  const attendanceById = new Map(attendance.map(row => [row.session_id, row]));

  const sheets = tables.map((item, index): Sheet => ({
    name: item.sheet,
    header: item.columns.map(([, title]) => title),
    rows: data[index].map(source => {
      const record = item.table === 'lesson_sessions' ? attendanceById.get(source.id) : undefined;
      const row: Row = {
        ...source,
        student: names.get(source.student_id),
        students: Array.isArray(source.student_ids) ? source.student_ids.map(id => names.get(id) ?? id).join(', ') : undefined,
        ...(item.table === 'lesson_makeups' ? { makeup: source.status } : {}),
        ...(item.table === 'lesson_sessions' ? { attendance: record?.status, deduct: record?.deduct, reason: record?.reason, makeup_for: record?.makeup_for } : {}),
      };
      return item.columns.map(([column]) => toCell(column, row[column]));
    }),
  }));
  const rowCount = sheets.reduce((sum, sheet) => sum + sheet.rows.length, 0);
  return {
    rowCount,
    sheets: [{
      name: '안내',
      header: ['항목', '내용'],
      rows: [
        ['만든 시각', `${korean.format(new Date())} (한국 시간)`],
        ['만든 계정', createdBy],
        ['주의', '학생 연락처, 급여, 업체 계좌가 들어 있습니다. 다른 사람에게 보내지 말고 안전한 곳에 보관해 주세요.'],
        ['빠진 자료', '학생 사진, 로그인 정보, 상담 녹취 원문, 홈페이지 방문 기록은 들어 있지 않습니다.'],
        ...sheets.map(sheet => [`${sheet.name} 시트`, `${sheet.rows.length}건`]),
      ],
    }, ...sheets],
  };
}

/** 마지막으로 내려받은 날. 기록이 없으면 null, 조회에 실패하면 undefined. */
export async function lastBackupAt(): Promise<string | null | undefined> {
  const result = await db().from('admin_audit_log').select('created_at').eq('action', 'data_export').order('created_at', { ascending: false }).limit(1).maybeSingle();
  return result.error ? undefined : (result.data?.created_at as string | undefined) ?? null;
}
