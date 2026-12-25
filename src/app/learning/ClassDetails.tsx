import ActionForm from './ActionForm';
import {saveClass} from './actions';
import styles from '../admin/admin.module.css';
import plan from './curriculum.module.css';
export default function ClassDetails({id,name,month,ids,notice,students}:{id:string;name:string;month:string;ids:string[];notice:string;students:{id:string;name:string}[]}){
 return <details className={plan.settings}><summary>반 이름·학생 수정</summary><ActionForm action={saveClass}><input type="hidden" name="id" value={id}/><input type="hidden" name="month" value={month}/><label className={styles.formField}>반 이름<input className={styles.input} name="name" defaultValue={name} maxLength={80} required/></label><fieldset className={styles.studentPicker}><legend>학생 추가·제외 (1~2명)</legend>{students.map(s=><label key={s.id}><input type="checkbox" name="students" value={s.id} defaultChecked={ids.includes(s.id)}/>{s.name}</label>)}</fieldset><label className={styles.formField}>공지<textarea className={styles.input} name="notice" defaultValue={notice} maxLength={2000} rows={3}/></label><button className={styles.btn}>반 정보 저장</button></ActionForm></details>;
}
