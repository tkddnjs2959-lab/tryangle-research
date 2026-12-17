'use client';
import ActionForm from '@/app/learning/ActionForm';
import { editPayment, deletePayment } from './payment-actions';
import styles from '../../admin.module.css';
export default function PaymentEditor({id,kind,paidOn,startsOn,amount}:{id:string;kind:'pair'|'private';paidOn:string;startsOn?:string;amount:number|null}){
 const fields=<><input type="hidden" name="id" value={id}/><input type="hidden" name="kind" value={kind}/></>;
 return <details><summary style={{cursor:'pointer'}}>수정·삭제</summary>
  <ActionForm action={editPayment}>{fields}
   {kind==='private'&&<label>수강권 시작일<input className={styles.input} type="date" name="startsOn" defaultValue={startsOn} required/></label>}
   <label>실제 납부일<input className={styles.input} type="date" name="paidOn" defaultValue={paidOn} required/></label>
   <label>금액<input className={styles.input} type="number" name="amount" min="0" step="1" defaultValue={amount??''} required/></label>
   <button className={styles.btn}>수정 저장</button>
  </ActionForm>
  <ActionForm action={deletePayment}>{fields}<button style={{color:'#b42318'}} onClick={e=>{if(!window.confirm('이 결제 기록을 삭제할까요?'))e.preventDefault();}}>결제 기록 삭제</button></ActionForm>
 </details>;
}
