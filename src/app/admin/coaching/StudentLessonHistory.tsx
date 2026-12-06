'use client';
import { useEffect, useState } from 'react';
type Lesson={id:string;date:string;time:string;teacher:string;status:string;deduct:boolean|null;reason:string};
export default function StudentLessonHistory({studentId}:{studentId:string}){
 const [rows,setRows]=useState<Lesson[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;fetch(`/api/admin/students/${studentId}/lessons`,{cache:'no-store'}).then(async r=>{if(!r.ok)throw new Error('수업 이력을 불러오지 못했습니다.');return r.json();}).then(data=>{if(active)setRows(data.lessons);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[studentId]);
 return <section style={{marginTop:20,borderTop:'1px solid #f0e3eb',paddingTop:14}}><h3>수업·출결 이력</h3>{loading&&<p>불러오는 중…</p>}{error&&<p role="alert">{error}</p>}{!loading&&!error&&rows.length===0&&<p>배정된 수업이 없습니다.</p>}{rows.map(l=><article key={l.id} style={{padding:'8px 0',borderBottom:'1px solid #eee'}}><strong>{l.date} {l.time} · {l.teacher}</strong><span> · {l.status} {l.deduct===null?'':l.deduct?'· 1회 차감':'· 미차감'}</span>{l.reason&&<p>{l.reason}</p>}</article>)}</section>;
}
