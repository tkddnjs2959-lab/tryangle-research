import ActionForm from './ActionForm';
import {saveClass} from './actions';
export default function ClassDetails({id,name,month,ids,notice,students}:{id:string;name:string;month:string;ids:string[];notice:string;students:{id:string;name:string}[]}){
 return <details><summary>학생 추가·제외 및 반 정보 수정</summary><ActionForm action={saveClass}><input type="hidden" name="id" value={id}/><input type="hidden" name="month" value={month}/><label>반 이름<input name="name" defaultValue={name} maxLength={80} required/></label><fieldset><legend>학생 추가·제외</legend>{students.map(s=><label key={s.id} style={{display:'inline-flex',margin:7,gap:4}}><input type="checkbox" name="students" value={s.id} defaultChecked={ids.includes(s.id)}/>{s.name}</label>)}</fieldset><label>공지<textarea name="notice" defaultValue={notice} maxLength={2000}/></label><button>반 정보 저장</button></ActionForm></details>;
}
