import ActionForm from '@/app/learning/ActionForm';
import { requestPrivateDeferral, decidePrivateDeferral } from '@/app/learning/private-deferrals';
import styles from '@/app/admin/admin.module.css';
export type PrivateDeferral={id:string;student_id:string;due_on:string;requested_due_on:string;reason:string;status:string};
export default function PrivateDeferralForm({studentId,dueOn,record,canApprove=false}:{studentId:string;dueOn:string|null;record?:PrivateDeferral;canApprove?:boolean}){
 if(!dueOn)return <p>첫 수업일을 등록하면 연기할 수 있습니다.</p>;
 return <div style={{margin:'10px 0'}}>
   {record&&<p>{record.status==='approved'?'연기 승인':record.status==='pending'?'승인 대기':'반려'} · {record.requested_due_on} · {record.reason}</p>}
   {record?.status==='pending'&&canApprove&&<ActionForm action={decidePrivateDeferral} style={{display:'flex',gap:8}}><input type="hidden" name="id" value={record.id}/><button name="decision" value="approved">승인</button><button name="decision" value="rejected">반려</button></ActionForm>}
   {(!record||record.status==='rejected'||(canApprove&&record.status==='approved'))&&<details open={canApprove||undefined}><summary>납부 연기 요청</summary><ActionForm action={requestPrivateDeferral} style={{display:'grid',gap:8,maxWidth:420}}>
     <input type="hidden" name="studentId" value={studentId}/><input type="hidden" name="dueOn" value={dueOn}/>
     <label>연기 희망일<input className={styles.input} name="requestedDueOn" type="date" defaultValue={record?.requested_due_on??""} required/></label>
     <label>연기 사유<textarea className={styles.input} name="reason" defaultValue={record?.reason??""} maxLength={500} required rows={3}/></label>
     <button className={styles.btn}>{canApprove?'연기 승인 저장':'승인 요청'}</button>
   </ActionForm></details>}
 </div>;
}
