export type TuitionAnchor={cycle:string;date:string;priority?:number};
export function recurringTuitionDue(cycle:string|null|undefined, fallback:string|null|undefined, anchors:TuitionAnchor[]):string|null{
 if(!cycle)return fallback??null;
 const anchor=anchors.filter(a=>a.date&&a.cycle<=cycle).sort((a,b)=>b.cycle.localeCompare(a.cycle)||(b.priority??0)-(a.priority??0))[0];
 if(!anchor)return fallback??null;
 const [cy,cm]=cycle.split('-').map(Number),[ay,am]=anchor.cycle.split('-').map(Number);
 const [year,month,day]=anchor.date.split('-').map(Number);
 const target=new Date(Date.UTC(year,month-1+(cy-ay)*12+cm-am,1));
 const last=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();
 target.setUTCDate(Math.min(day,last));
 return target.toISOString().slice(0,10);
}

type Override={cycle_on:string;due_on:string};
type PairRequest={service_month:string;deferral_status:string|null;deferral_requested_due_on:string|null};
type PrivateRequest={due_on:string;status:string;requested_due_on:string};
export function pairAnchors(overrides:Override[],requests:PairRequest[]):TuitionAnchor[]{
 return [...overrides.map(r=>({cycle:r.cycle_on,date:r.due_on,priority:2})),...requests.filter(r=>r.deferral_status==='approved'&&r.deferral_requested_due_on).map(r=>({cycle:r.service_month,date:r.deferral_requested_due_on!,priority:1}))];
}
export function privateAnchors(overrides:Override[],requests:PrivateRequest[]):TuitionAnchor[]{
 return [...overrides.map(r=>({cycle:r.cycle_on,date:r.due_on,priority:2})),...requests.filter(r=>r.status==='approved').map(r=>({cycle:r.due_on,date:r.requested_due_on,priority:1}))];
}
