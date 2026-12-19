export function tuitionUrgency(due:string|null,today:string){
 if(!due)return null;
 const days=Math.round((Date.parse(due)-Date.parse(today))/86400000);
 if(!Number.isFinite(days))return null;
 if(days<0)return {level:'overdue' as const,label:`${-days}일 지남`,background:'#fff0f0',color:'#991b1b',badge:'#fecaca'};
 if(days===0)return {level:'today' as const,label:'오늘 납부',background:'#ffedd5',color:'#9a3412',badge:'#fed7aa'};
 if(days<=3)return {level:'soon' as const,label:`D-${days}`,background:'#fff1df',color:'#9a3412',badge:'#ffddb0'};
 if(days<=7)return {level:'week' as const,label:`D-${days}`,background:'#fff8e8',color:'#854d0e',badge:'#fef08a'};
 return {level:'later' as const,label:`D-${days}`,background:'#fffdf5',color:'#6b583a',badge:'#f5ead5'};
}
