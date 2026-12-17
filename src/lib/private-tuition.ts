export function privateCycle(first:string|null, latestStart:string|undefined) {
  if(!first)return null;
  const [year,month,day]=first.split('-').map(Number);
  const [latestYear,latestMonth]=(latestStart??first).split('-').map(Number);
  const cycle=latestStart?Math.max(1,(latestYear-year)*12+latestMonth-month+1):0;
  const target=new Date(Date.UTC(year,month-1+cycle,1));
  const lastDay=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();
  target.setUTCDate(Math.min(day,lastDay)-1);
  return target.toISOString().slice(0,10);
}

export function nextPrivateDue(first:string|null,latestStart:string|undefined){
 const cycle=privateCycle(first,latestStart);
 if(!cycle)return null;
 const date=new Date(cycle+'T00:00:00Z');date.setUTCDate(date.getUTCDate()+1);
 return date.toISOString().slice(0,10);
}
