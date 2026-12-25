'use client';
import ActionForm from '@/app/learning/ActionForm';
import { deleteConsultation } from './actions';
import styles from '../admin.module.css';
export default function DeleteConsultation({id,label=''}:{id:string;label?:string}){
 return <ActionForm action={deleteConsultation}><input type="hidden" name="id" value={id}/><button type="submit" className={styles.ghost} style={{color:'#b42318',justifySelf:'end'}} onClick={e=>{if(!window.confirm(`${label?label+' ':''}상담 기록과 연결된 다음 상담 일정도 삭제할까요? 삭제하면 되돌릴 수 없습니다.`))e.preventDefault();}}>상담 삭제</button></ActionForm>;
}
