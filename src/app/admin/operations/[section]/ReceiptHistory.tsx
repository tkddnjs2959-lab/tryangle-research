import { db } from '@/lib/supabase';
import PaymentEditor from './PaymentEditor';
import styles from '../../admin.module.css';
export default async function ReceiptHistory({month,kind,canEdit=false}:{month:string;kind:'private'|'pair';canEdit?:boolean}){
 const start=month+'-01';
 const end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10);
 const result=kind==='private'
   ?await db().from('lesson_packages').select('id,student_id,starts_on,paid_on,amount,coaching_students(name)').gte('paid_on',start).lt('paid_on',end).order('paid_on',{ascending:false}).limit(10000)
   :await db().from('coaching_monthly_registrations').select('id,student_id,service_month,paid_date,tuition,coaching_students(name)').gte('paid_date',start).lt('paid_date',end).order('paid_date',{ascending:false}).limit(10000);
 if(result.error)throw new Error('과거 수납 기록을 불러오지 못했습니다.');
 const rows=(result.data??[]) as unknown as {id:string;starts_on?:string;paid_on?:string;amount?:number;service_month?:string;paid_date?:string;tuition?:number|null;coaching_students:{name:string}|null}[];
 const total=rows.reduce((sum,r)=>sum+Number(r.amount??r.tuition??0),0);
 return <section className={styles.block}><h2>실제 입금 기록 · {month}</h2><p>실제 납부일 기준 {rows.length}건 · {total.toLocaleString('ko-KR')}원</p>
 {!rows.length?<p>해당 월 입금 기록이 없습니다.</p>:<div className={styles.receiptTableWrap}><table className={`${styles.table} ${styles.stackTable}`}><thead><tr><th>학생</th><th>실제 납부일</th><th>{kind==='private'?'수강권 시작일':'수업 월'}</th><th>금액</th>{canEdit&&<th>관리</th>}</tr></thead><tbody>
 {rows.map(r=><tr key={r.id}><td data-label="학생">{r.coaching_students?.name??'학생'}</td><td data-label="실제 납부일">{r.paid_on??r.paid_date}</td><td data-label={kind==='private'?'수강권 시작일':'수업 월'}>{r.starts_on??r.service_month?.slice(0,7)}</td><td data-label="금액">{r.amount==null&&r.tuition==null?'미기록':Number(r.amount??r.tuition).toLocaleString('ko-KR')+'원'}</td>{canEdit&&<td data-label="관리"><PaymentEditor id={r.id} kind={kind} paidOn={r.paid_on??r.paid_date??''} startsOn={r.starts_on} amount={r.amount??r.tuition??null}/></td>}</tr>)}
 </tbody></table></div>}</section>;
}
