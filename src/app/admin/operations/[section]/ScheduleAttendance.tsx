'use client';
import { useEffect,useState } from 'react';
import { useRouter } from 'next/navigation';
import ActionForm from '@/app/learning/ActionForm';
import { saveAttendance } from '@/app/learning/actions';
type Data={status:string;deduct:boolean|null;reason:string};
export default function ScheduleAttendance({sessionId,name}:{sessionId:string;name:string}){
 const [open,setOpen]=useState(false),[data,setData]=useState<Data|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState('');const router=useRouter();
 useEffect(()=>{if(!open)return;let active=true;setLoading(true);setError('');fetch(`/api/admin/lessons/${sessionId}/attendance`,{cache:'no-store',credentials:'same-origin'}).then(async r=>{const d=await r.json().catch(()=>null);if(!r.ok)throw new Error(d?.error??`출결을 불러오지 못했습니다. (${r.status})`);return d;}).then(d=>{if(active){setData(d.attendance);setError('');}}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[open,sessionId]);
 return <><button type="button" onClick={()=>setOpen(true)}>{name} · 출결</button>{open&&<div role="presentation" onClick={()=>setOpen(false)} style={{position:'fixed',inset:0,zIndex:110,background:'rgba(0,0,0,.65)',display:'grid',placeItems:'center',padding:12}}><section role="dialog" aria-modal="true" aria-label={`${name} 출결`} onClick={e=>e.stopPropagation()} style={{background:'white',color:'#241521',padding:24,borderRadius:12,width:'min(420px,100%)'}}><h2>{name} 출결</h2>{loading?<p>불러오는 중…</p>:error?<p role="alert">{error}</p>:<ActionForm key={JSON.stringify(data)} action={async f=>{await saveAttendance(f);setOpen(false);router.refresh();}}><input type="hidden" name="sessionId" value={sessionId}/><label>상태 <select name="status" defaultValue={data?.status==='absent'?'absent':'present'}><option value="present">출석</option><option value="absent">결석</option></select></label><label>결석 사유 <input name="reason" placeholder="결석 사유를 입력해 주세요" defaultValue={data?.reason??''} maxLength={500}/></label><button>출결 저장</button></ActionForm>}<button type="button" onClick={()=>setOpen(false)}>닫기</button></section></div>}</>;
}
