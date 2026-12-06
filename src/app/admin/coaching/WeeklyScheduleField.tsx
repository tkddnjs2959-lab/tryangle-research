'use client';
import { useState } from 'react';
import type { WeeklySlot } from '@/lib/recurring-schedule';
import styles from '../admin.module.css';
const weekdays=['일','월','화','수','목','금','토'];
export default function WeeklyScheduleField({initial=[]}:{initial?:WeeklySlot[]}){
 const [slots,setSlots]=useState<WeeklySlot[]>(initial);
 const change=(index:number,field:keyof WeeklySlot,value:string)=>setSlots(previous=>previous.map((slot,i)=>i===index?{...slot,[field]:field==='day'?Number(value):value}:slot));
 return <fieldset style={{gridColumn:'1 / -1',border:'1px solid #eadde5',borderRadius:10,padding:12}}><legend>매주 고정 수업 요일·시간</legend><p style={{fontSize:12,margin:'4px 0 12px'}}>여기에 입력한 시간은 매주 시간표에 자동 배정됩니다. 특정 주 변경은 시간표에서 이동하세요.</p><input type="hidden" name="weeklySchedule" value={JSON.stringify(slots)}/>
 {slots.map((slot,index)=><div key={index} style={{display:'flex',flexWrap:'wrap',gap:8,alignItems:'end',marginBottom:8}}><label>요일<select className={styles.input} value={slot.day} onChange={e=>change(index,'day',e.target.value)}>{weekdays.map((name,day)=><option value={day} key={day}>{name}</option>)}</select></label><label>시작<input className={styles.input} type="time" value={slot.start} onChange={e=>change(index,'start',e.target.value)}/></label><label>종료<input className={styles.input} type="time" value={slot.end} onChange={e=>change(index,'end',e.target.value)}/></label><label>담당<select className={styles.input} value={slot.teacher} onChange={e=>change(index,'teacher',e.target.value)}><option>이주아 T</option><option>김유리 T</option></select></label><button type="button" className={styles.ghost} onClick={()=>setSlots(previous=>previous.filter((_,i)=>i!==index))}>제거</button></div>)}
 {slots.length<2&&<button type="button" className={styles.ghost} onClick={()=>setSlots(previous=>[...previous,{day:1,start:'14:00',end:'15:00',teacher:'이주아 T'}])}>고정 수업 추가</button>}</fieldset>;
}
