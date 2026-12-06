import ActionForm from './ActionForm';
import {saveClass} from './actions';
export default function ClassDetails({id,name,month,ids,notice,students}:{id:string;name:string;month:string;ids:string[];notice:string;students:{id:string;name:string}[]}){
 return <details><summary>반 정보·학생 배정 수정</summary><ActionForm action={saveClass}><input type="hidden" name="id" value={id}/><input type="hidden" name="month" value={month}/><label>반 이름<input name="name" defaultValue={name} maxLength={80} required/></label><label>학생<select multiple name="students" defaultValue={ids} required size={5}>{students.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>공지<textarea name="notice" defaultValue={notice} maxLength={2000}/></label><button>반 정보 저장</button></ActionForm></details>;
}
