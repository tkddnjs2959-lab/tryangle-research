'use client';
import ActionForm from '@/app/learning/ActionForm';
import { deleteConsultation } from './actions';
export default function DeleteConsultation({id}:{id:string}){
 return <ActionForm action={deleteConsultation}><input type="hidden" name="id" value={id}/><button type="submit" style={{color:'#b42318'}} onClick={e=>{if(!window.confirm('상담 기록과 연결된 다음 상담 일정도 삭제할까요?'))e.preventDefault();}}>상담 삭제</button></ActionForm>;
}
