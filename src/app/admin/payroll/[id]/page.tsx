import { redirect,notFound } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { uuid } from '@/lib/learning';
import PrintButton from '../PrintButton';
import sheet from './statement.module.css';
const fields=[['base_amount','기본급'],['lesson_amount','수업급'],['allowance_amount','수당'],['bonus_amount','상여'],['income_tax','소득세'],['local_tax','지방소득세'],['insurance_amount','보험 공제'],['other_deduction','기타 공제']] as const;
export const dynamic='force-dynamic';
export const metadata={title:'급여명세서',robots:{index:false,follow:false}};
export default async function Statement({params}:{params:Promise<{id:string}>}){
 const me=await currentAdminIdentity();if(!me)redirect('/admin/login');if(!['owner','admin'].includes(me.role))notFound();
 const {id}=await params;if(!uuid(id))notFound();
 const result=await db().from('trainer_payroll').select('*').eq('id',id).maybeSingle();if(result.error)throw new Error('명세서를 조회하지 못했습니다.');if(!result.data)notFound();const r=result.data;
 const gross=fields.slice(0,4).reduce((s,[k])=>s+Number(r[k]),0),deduct=fields.slice(4).reduce((s,[k])=>s+Number(r[k]),0);
 return <main className={sheet.statement}><div className={sheet.toolbar}><PrintButton/></div><h1>{r.payroll_month.slice(0,7)} 급여명세서</h1><p>JAUT 매체연기 · {r.teacher_name}</p><p>지급일 {r.paid_on??'미지급'}</p><table><thead><tr><th>항목</th><th>금액 (원)</th></tr></thead><tbody>{fields.map(([k,label])=><tr key={k}><td>{label}</td><td>{Number(r[k]).toLocaleString('ko-KR')}</td></tr>)}<tr><th>지급 합계</th><td>{gross.toLocaleString('ko-KR')}</td></tr><tr><th>공제 합계</th><td>{deduct.toLocaleString('ko-KR')}</td></tr><tr><th>실지급액</th><th>{(gross-deduct).toLocaleString('ko-KR')}</th></tr></tbody></table><h2>산정 근거</h2><p style={{whiteSpace:'pre-wrap'}}>{r.calculation_note||'미입력'}</p></main>;
}
