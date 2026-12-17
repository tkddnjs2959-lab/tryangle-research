import ActionForm from '@/app/learning/ActionForm';
import { setTuitionDue, resetTuitionDue } from './payment-actions';
import styles from '../../admin.module.css';
export default function DueDateEditor({studentId,kind,cycleOn,dueOn,overridden,canEdit}:{studentId:string;kind:'pair'|'private';cycleOn:string|null;dueOn:string|null;overridden:boolean;canEdit:boolean}){
 if(!canEdit||!cycleOn)return <strong>{dueOn??'첫 수업일 미등록'}</strong>;
 const fields=<><input type="hidden" name="studentId" value={studentId}/><input type="hidden" name="kind" value={kind}/><input type="hidden" name="cycleOn" value={cycleOn}/></>;
 return <details><summary style={{cursor:'pointer',fontWeight:700}}>{dueOn??'예정일 설정'} · 변경</summary>
  <p>{kind==='private'?'이 4회 수강권의 다음 납부일에 적용됩니다.':'저장한 날짜는 이후 매월 납부 기준일로 적용됩니다.'}</p>
  <ActionForm action={setTuitionDue}>{fields}<label>납부 예정일<input className={styles.input} type="date" name="dueOn" defaultValue={dueOn??''} required/></label><button className={styles.btn}>날짜 저장</button></ActionForm>
  {overridden&&<ActionForm action={resetTuitionDue}>{fields}<button>수동 변경 취소</button></ActionForm>}
 </details>;
}
