import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import AdminTabs from '../AdminTabs';
import PayrollForm,{ type Payroll } from './PayrollForm';
import styles from '../admin.module.css';
export const dynamic='force-dynamic';
export const metadata={title:'급여 관리 · 어드민',robots:{index:false,follow:false}};
export default async function PayrollPage({searchParams}:{searchParams:Promise<{month?:string;q?:string}>}){
 const me=await currentAdminIdentity();if(!me)redirect('/admin/login');if(!['owner','admin'].includes(me.role))redirect('/admin');
 const params=await searchParams,today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
 const month=/^20\d{2}-(0[1-9]|1[0-2])$/.test(params.month??'')?params.month!:today.slice(0,7),query=(params.q??'').trim().slice(0,80);
 const [teachers,payroll]=await Promise.all([db().from('trainer_accounts').select('id,display_name,active').order('display_name'),db().from('trainer_payroll').select('*').eq('payroll_month',month+'-01').order('teacher_name')]);
 if(teachers.error||payroll.error)throw new Error('급여 정보를 조회하지 못했습니다.');
 const rows=(payroll.data??[]) as Payroll[],filtered=rows.filter(r=>!query||r.teacher_name.includes(query));
 const gross=(r:Payroll)=>Number(r.base_amount)+Number(r.lesson_amount)+Number(r.allowance_amount)+Number(r.bonus_amount),deduct=(r:Payroll)=>Number(r.income_tax)+Number(r.local_tax)+Number(r.insurance_amount)+Number(r.other_deduction);
 return <main className={styles.page}><header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>급여 관리</h1></div></header><AdminTabs active="payroll"/>
 <section className={styles.block}><p>관리자 전용입니다. 급여와 공제 금액을 입력하면 실지급액을 계산합니다. 실제 송금은 별도로 진행합니다.</p><form className={styles.receiptFilters}><label>지급 월<input type="month" name="month" defaultValue={month} required/></label><label>선생님 검색<input name="q" defaultValue={query} placeholder="선생님 이름"/></label><button className={styles.btn}>조회</button></form>
 <div className={styles.metrics}><div>명세서<strong>{rows.length}건</strong></div><div>지급 합계<strong>{rows.reduce((s,r)=>s+gross(r),0).toLocaleString('ko-KR')}원</strong></div><div>공제 합계<strong>{rows.reduce((s,r)=>s+deduct(r),0).toLocaleString('ko-KR')}원</strong></div><div>실지급 합계<strong>{rows.reduce((s,r)=>s+gross(r)-deduct(r),0).toLocaleString('ko-KR')}원</strong></div></div></section>
 <details className={styles.block}><summary style={{cursor:'pointer',fontWeight:700}}>급여 데이터 입력</summary><PayrollForm month={month} teachers={teachers.data??[]}/></details>
 <section className={styles.block}><h2>{month} 선생님 급여</h2>{!filtered.length&&<p>급여 기록이 없습니다.</p>}{filtered.map(r=><details key={r.id} style={{padding:14,borderBottom:'1px solid #eadde5'}}><summary style={{cursor:'pointer'}}><strong>{r.teacher_name}</strong> · 실지급 {(gross(r)-deduct(r)).toLocaleString('ko-KR')}원 · {r.paid_on?'지급일 '+r.paid_on:'지급 대기'}</summary><p><Link href={`/admin/payroll/${r.id}`} target="_blank">급여명세서 보기·PDF 저장</Link></p><PayrollForm key={r.id+r.paid_on+String(r.base_amount)} month={month} teachers={teachers.data??[]} record={r}/></details>)}</section></main>;
}
