'use client';
import { useState,useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { readableError, unwrap } from '@/lib/action-result';
import { saveAttendance } from './actions';
import { saveTrainerScheduleAttendance } from '../trainer/actions';

export default function QuickAbsenceButton({sessionId,lessonPlan,trainer=false}:{sessionId:string;lessonPlan:string|null;trainer?:boolean}){
 const [pending,start]=useTransition(),[error,setError]=useState('');
 const router=useRouter();
 return <span style={{display:'inline-flex',alignItems:'center',gap:5,flexWrap:'wrap'}}><button type="button" disabled={pending} onClick={()=>{
  if(!window.confirm(lessonPlan?.startsWith('one_')?'결석으로 기록하고 1회차를 차감할까요?':'결석 1회로 기록할까요?'))return;
  setError('');start(async()=>{try{const form=new FormData();form.set('sessionId',sessionId);form.set('status','absent');unwrap(await (trainer?saveTrainerScheduleAttendance:saveAttendance)(form));router.refresh();}catch(e){setError(readableError(e));}});
 }} style={{padding:'3px 8px',border:'1px solid #e5a4a4',borderRadius:6,background:'#fff2f2',color:'#9b2525',cursor:'pointer',fontSize:12,fontWeight:700}}>{pending?'저장 중…':'결석'}</button>{error&&<small role="alert" style={{color:'#9b2525'}}>{error}</small>}</span>;
}
