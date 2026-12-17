'use client';
import { useState } from 'react';

export default function AttendanceStatusFields({initialStatus='present',initialReason=''}:{initialStatus?:string;initialReason?:string}){
 const [status,setStatus]=useState(initialStatus);
 const options=[['present','출석'],['absent','결석'],['closure','휴강']];
 if(initialStatus==='late')options.push(['late','지각']);
 if(initialStatus==='canceled')options.push(['canceled','취소']);
 return <div style={{display:'grid',gap:10}}>
   <fieldset style={{border:'1px solid #d9cbd3',borderRadius:8,padding:10}}>
     <legend>출결 상태</legend>
     <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{options.map(([value,label])=><label key={value} style={{padding:'8px 12px',borderRadius:7,border:'1px solid #ad879b',background:status===value?'#fce1ed':'white',cursor:'pointer'}}>
       <input type="radio" name="status" value={value} checked={status===value} onChange={()=>setStatus(value)}/> {label}
     </label>)}</div>
   </fieldset>
   <label>{status==='closure'?'휴강 사유':status==='absent'?'결석 사유':'사유·메모'}
     <textarea name="reason" defaultValue={initialReason} maxLength={500} required={status==='closure'} rows={3} placeholder={status==='closure'?'휴강 사유를 입력해 주세요':'사유를 입력해 주세요'} style={{display:'block',width:'100%'}}/>
   </label>
 </div>;
}
