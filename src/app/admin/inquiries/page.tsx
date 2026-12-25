import ActionForm from '@/app/learning/ActionForm';
import AdminTabs from '../AdminTabs';
import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { getHomepageVisitStats, listInquiries } from '@/lib/admin-data';
import { db } from '@/lib/supabase';
import { inquiryStage, registeredContacts } from '@/lib/inquiry-stage';
import { saveInquiryWorkflow } from './workflow-actions';
import styles from '../admin.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '상담 문의 · 매체연기 어드민', robots: { index: false, follow: false } };

export default async function Page({searchParams}:{searchParams:Promise<{stage?:string;q?:string}>}) {
  if (!(await currentAdminIdentity())) redirect('/admin/login');
  const search=await searchParams;
  const [inquiries, visitStats, workflowResult, studentsResult] = await Promise.all([listInquiries(), getHomepageVisitStats(), db().from('inquiry_workflow').select('*'), db().from('coaching_students').select('contact,status').limit(1000)]);
  if (workflowResult.error || studentsResult.error) throw new Error('상담 진행 정보를 불러오지 못했습니다.');
  const workflows = new Map((workflowResult.data ?? []).map(row => [row.inquiry_id, row]));
  const registered = registeredContacts(studentsResult.data ?? []);
  const stages = new Map(inquiries.map(q => [q.id, inquiryStage(workflows.get(q.id)?.stage, q.contact, registered)]));
  const stageOf = (id: string) => stages.get(id)?.stage ?? 'new';
  const stageLabels: Record<string,string> = {new:'신규',contact_due:'연락 예정',appointment:'상담 예약',consulted:'상담 완료',registered:'등록',closed:'종료'};
  const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Seoul'}).format(new Date());
  const due = inquiries.filter(q => {const w=workflows.get(q.id);return w?.next_contact_on && w.next_contact_on<=today && !['registered','closed'].includes(w.stage);});
  const selectedStage=search.stage==='due'||Object.hasOwn(stageLabels,search.stage??'')?search.stage:'all';
  const query=(search.q??'').trim().toLocaleLowerCase('ko-KR').slice(0,100);
  const visible=inquiries.filter(q=>(selectedStage==='all'||(selectedStage==='due'?due.some(x=>x.id===q.id):stageOf(q.id)===selectedStage))&&(!query||`${q.name} ${q.contact}`.toLocaleLowerCase('ko-KR').includes(query)));

  return <main className={styles.page}>
    <header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>상담 문의</h1></div></header>
    <AdminTabs active="consultations" />
    <section className={styles.block}>
      <h2 className={styles.blockTitle}>홈페이지 방문정보</h2>
      <div className={styles.visitMetrics}>
        <span><small>오늘</small><b>{visitStats.today.toLocaleString('ko-KR')}</b></span>
        <span><small>어제</small><b>{visitStats.yesterday.toLocaleString('ko-KR')}</b></span>
        <span><small>최근 7일</small><b>{visitStats.last7Days.toLocaleString('ko-KR')}</b></span>
      </div>
    </section>
    <section className={styles.block}>
      <h2 className={styles.blockTitle}>상담 신청 내역 <em className={styles.countBadge}>{inquiries.length}</em></h2>
      <p>오늘까지 연락할 상담 {due.length}건 · 신규 {inquiries.filter(q => stageOf(q.id)==='new').length}건</p>
      <p className={styles.blockHint}>단계를 정하지 않은 문의라도 연락처가 수강생과 같으면 ‘등록’으로 표시합니다. 단계를 저장하면 저장한 단계가 우선합니다.</p>
      <div className={styles.metrics}>{Object.entries(stageLabels).map(([key,label]) => <div key={key}>{label}<strong>{inquiries.filter(q => stageOf(q.id)===key).length}건</strong></div>)}</div>
      <form className={styles.receiptFilters} method="get"><label>이름·연락처<input type="search" name="q" defaultValue={search.q??''} maxLength={100}/></label><label>진행 단계<select name="stage" defaultValue={selectedStage}><option value="all">전체</option><option value="due">연락 기한 도래</option>{Object.entries(stageLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><button className={styles.btn}>조회</button><span>{visible.length}건 표시</span></form>
      {inquiries.length === 0 ? <p className={styles.empty}>신청 내역이 없습니다.</p> :
        <ul className={styles.inqList}>{[...visible].sort((a,b)=>Number(Boolean(due.find(x=>x.id===b.id)))-Number(Boolean(due.find(x=>x.id===a.id)))).map(q => {
          const w=workflows.get(q.id);
          return <li key={q.id} className={styles.inq}><details>
            <summary className={styles.inqHead}>
              <strong>{q.name}</strong>
              <span className={styles.inqContact}>{q.contact}</span>
              <span className={styles.statusTag}>{stageLabels[stageOf(q.id)]}{stages.get(q.id)?.automatic?' (자동)':''}</span>
              {w?.next_contact_on && <span>다음 연락 {w.next_contact_on}</span>}
              <span className={styles.dim}>{new Date(q.createdAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</span>
            </summary>
            {q.message && <p className={styles.inqMsg}>{q.message}</p>}
            <ActionForm action={saveInquiryWorkflow} className={styles.receiptFilters}>
              <input type="hidden" name="inquiryId" value={q.id}/>
              <label>진행 단계<select name="stage" defaultValue={stageOf(q.id)}>{Object.entries(stageLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
              <label>담당자<input name="assignee" defaultValue={w?.assignee ?? ''} maxLength={100}/></label>
              <label>다음 연락일<input name="nextContactOn" type="date" defaultValue={w?.next_contact_on ?? ''}/></label>
              <label>상담 예약일<input name="appointmentOn" type="date" defaultValue={w?.appointment_on ?? ''}/></label>
              <label>상담 메모<textarea name="note" defaultValue={w?.note ?? ''} maxLength={2000}/></label>
              <button className={styles.btn}>저장</button>
            </ActionForm>
          </details></li>;
        })}</ul>}
    </section>
  </main>;
}
