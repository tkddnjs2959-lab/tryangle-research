'use client';
import { useEffect,useState } from 'react';
import { useRouter } from 'next/navigation';
import ActionForm from '@/app/learning/ActionForm';
import AttendanceStatusFields from '@/app/learning/AttendanceStatusFields';
import { unwrap } from '@/lib/action-result';
import { saveAttendance } from '@/app/learning/actions';
import QuickAbsenceButton from '@/app/learning/QuickAbsenceButton';

type Data={status:string;deduct:boolean|null;reason:string};
export default function ScheduleAttendance({sessionId,name,status,lessonPlan}:{sessionId:string;name:string;status?:string;lessonPlan:string|null}){
 const [open,setOpen]=useState(false);
 const [preferred,setPreferred]=useState<string|null>(null);
 const [data,setData]=useState<Data|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState('');
 const router=useRouter();
 function show(status:string|null){setPreferred(status);setOpen(true);}
 useEffect(()=>{
   if(!open)return;
   let active=true;setLoading(true);setError('');
   fetch('/api/admin/lessons/'+sessionId+'/attendance',{cache:'no-store',credentials:'same-origin'})
     .then(async r=>{const d=await r.json().catch(()=>null);if(!r.ok)throw new Error(d?.error??'출결을 불러오지 못했습니다.');return d;})
     .then(d=>{if(active)setData(d.attendance);})
     .catch(e=>{if(active)setError(e.message);})
     .finally(()=>{if(active)setLoading(false);});
   return()=>{active=false;};
 },[open,sessionId]);
 return <>
   <button type="button" onClick={()=>show(null)}>{name} · {status==='absent'?'결석':'출결'}</button>{' '}<QuickAbsenceButton sessionId={sessionId} lessonPlan={lessonPlan}/>
   {open&&<div role="presentation" onClick={()=>setOpen(false)} style={{position:'fixed',inset:0,zIndex:110,background:'rgba(0,0,0,.65)',display:'grid',placeItems:'center',padding:12}}>
     <section role="dialog" aria-modal="true" aria-label={name+' 출결'} onClick={e=>e.stopPropagation()} style={{background:'white',color:'#241521',padding:24,borderRadius:12,width:'min(420px,100%)'}}>
       <h2>{name} 출결</h2>
       {loading?<p>불러오는 중…</p>:error?<p role="alert">{error}</p>:
         <ActionForm key={JSON.stringify([data,preferred])} action={async f=>{unwrap(await saveAttendance(f));setOpen(false);router.refresh();}}>
           <input type="hidden" name="sessionId" value={sessionId}/>
           <AttendanceStatusFields initialStatus={preferred??data?.status??'present'} initialReason={data?.reason??''}/>
           <button>출결 저장</button>
         </ActionForm>}
       <button type="button" onClick={()=>setOpen(false)}>닫기</button>
     </section>
   </div>}
 </>;
}
