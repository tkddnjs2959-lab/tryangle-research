'use client';
import { useState } from 'react';
import ActionForm from '@/app/learning/ActionForm';
import BasePayPicker from './BasePayPicker';
import { savePayroll } from './actions';
import styles from '../admin.module.css';
export type Payroll={id:string;trainer_id:string;teacher_name:string;payroll_month:string;paid_on:string|null;calculation_note:string;memo:string;base_amount:number;lesson_amount:number;allowance_amount:number;bonus_amount:number;income_tax:number;local_tax:number;insurance_amount:number;other_deduction:number};
export const fields=[['base_amount','기본급'],['lesson_amount','수업급'],['allowance_amount','수당'],['bonus_amount','상여'],['income_tax','소득세'],['local_tax','지방소득세'],['insurance_amount','보험 공제'],['other_deduction','기타 공제']] as const;
export default function PayrollForm({month,teachers,record}:{month:string;teachers:{id:string;display_name:string;active:boolean}[];record?:Payroll}){
 const [values,setValues]=useState<Record<string,string>>(Object.fromEntries(fields.map(([k])=>[k,Number(record?.[k]??0).toLocaleString('ko-KR')])));
 const [note,setNote]=useState(record?.calculation_note??'');
 const amount=(k:string)=>Number((values[k]??'').replace(/,/g,''))||0;
 const gross=fields.slice(0,4).reduce((sum,[k])=>sum+amount(k),0),deduct=fields.slice(4).reduce((sum,[k])=>sum+amount(k),0);
 return <ActionForm action={savePayroll}><input type="hidden" name="payroll_month" value={month}/>
 <label>선생님<select className={styles.input} name="trainer_id" defaultValue={record?.trainer_id??''} required>{record?<option value={record.trainer_id}>{record.teacher_name}</option>:<><option value="" disabled>선생님 선택</option>{teachers.map(t=><option key={t.id} value={t.id}>{t.display_name}{!t.active?' · 비활성':''}</option>)}</>}</select></label>
 <p>{month} 급여 · 같은 선생님의 동일 월 기록은 수정 저장됩니다.</p>
 <BasePayPicker note={note} onPick={(base,nextNote)=>{setValues(v=>({...v,base_amount:base.toLocaleString('ko-KR')}));setNote(nextNote);}}/>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))',gap:12}}>{fields.map(([key,label])=><label key={key} style={{display:'grid',gap:5}}>{label} (원)<input className={styles.input} name={key} inputMode="numeric" value={values[key]} onChange={e=>{const raw=e.target.value.replace(/,/g,'');if(/^\d*$/.test(raw)&&raw.length<=10)setValues(v=>({...v,[key]:raw?Number(raw).toLocaleString('ko-KR'):''}));}}/></label>)}</div>
 <p>지급 합계 <strong>{gross.toLocaleString('ko-KR')}원</strong> · 공제 <strong>{deduct.toLocaleString('ko-KR')}원</strong> · 실지급액 <strong>{(gross-deduct).toLocaleString('ko-KR')}원</strong></p>
 <label>급여 산정 근거<textarea className={styles.input} name="calculation_note" rows={3} maxLength={3000} value={note} onChange={e=>setNote(e.target.value)} placeholder="예) 기본급, 수업 횟수 × 단가, 수당·공제 산정 내역"/></label>
 <label>실제 지급일<input className={styles.input} name="paid_on" type="date" defaultValue={record?.paid_on??''}/></label>
 <label>관리자 메모<textarea className={styles.input} name="memo" rows={2} maxLength={2000} defaultValue={record?.memo??''}/></label>
 <button className={styles.btn}>급여 저장</button></ActionForm>;
}
