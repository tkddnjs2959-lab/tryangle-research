'use server';
import { friendly } from '@/lib/friendly-action';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/supabase';
import { syncLearningClasses } from '@/lib/sync-learning-classes';
import { requireLearning, requireLesson, validDate, uuid, koreanToday } from '@/lib/learning';
const value=(f:FormData,k:string,max=2000)=>{const s=String(f.get(k)??'').trim();if(s.length>max)throw new Error('입력 길이를 확인해 주세요.');return s;};
const refresh=()=>{revalidatePath('/learning');revalidatePath('/trainer');revalidatePath('/admin/operations/receipts');};
export const saveClass = friendly(async (f: FormData) => {
 const me=await requireLearning();if(!me.admin)throw new Error('관리자만 반을 배정할 수 있습니다.');
 const id=value(f,'id',36),name=value(f,'name',80),month=value(f,'month',7),ids=[...new Set(f.getAll('students').map(String))];
 if(id&&!uuid(id))throw new Error('반을 확인해 주세요.');
 if(!name||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)||ids.length<1||ids.length>2||!ids.every(uuid))throw new Error('반 이름, 월, 학생 1~2명을 선택해 주세요.');
 const students=await db().from('coaching_students').select('id,lesson_plan').in('id',ids);
 if(students.error||students.data?.length!==ids.length)throw new Error('학생을 확인해 주세요.');
 if(ids.length>1&&students.data.some(s=>!['pair_once','pair_twice'].includes(s.lesson_plan)))throw new Error('2인 반에는 2:1 수강생만 배정할 수 있습니다.');
 const existing=await db().from('learning_classes').select('id,student_ids').eq('month',month+'-01');
 if(existing.error)throw new Error('반 배정을 조회하지 못했습니다.');
 if(existing.data.some(c=>c.id!==id&&c.student_ids.some((id:string)=>ids.includes(id))))throw new Error('해당 월에 이미 반이 배정된 학생이 있습니다.');
 const payload={name,month:month+'-01',student_ids:ids,notice:value(f,'notice')};
 const saved=id?await db().from('learning_classes').update(payload).eq('id',id).select('id').single():await db().from('learning_classes').insert(payload);
 if(saved.error)throw new Error('반을 저장하지 못했습니다.');refresh();
});
/** 한 반의 바뀐 칸을 한 번에 저장한다. */
export const savePlans = friendly(async (f: FormData) => {
 const me=await requireLearning();
 const classId=value(f,'classId',36),ids=[...f.keys()].filter(key=>key.startsWith('content_')).map(key=>key.slice(8));
 if(!uuid(classId)||!ids.length||ids.length>62||!ids.every(uuid))throw new Error('저장할 수업을 확인해 주세요.');
 const [c,lessons]=await Promise.all([
  db().from('learning_classes').select('student_ids,month').eq('id',classId).single(),
  db().from('lesson_sessions').select('id,student_id,lesson_date,start_time,teacher_name').in('id',ids),
 ]);
 if(c.error||lessons.error||lessons.data.length!==ids.length||lessons.data.some(l=>!c.data.student_ids.includes(l.student_id))||c.data.student_ids.length>1&&lessons.data.some(l=>l.lesson_date.slice(0,7)!==c.data.month.slice(0,7)))throw new Error('시간표가 바뀌었습니다. 새로고침한 뒤 다시 저장해 주세요.');
 if(!me.admin&&lessons.data.some(l=>l.teacher_name!==me.teacher))throw new Error('담당 수업만 수정할 수 있습니다.');
 // 1:1은 4회 묶음이 달을 넘길 수 있어, 다른 달 수업은 그 달의 반에 저장한다.
 const classOf=new Map([[c.data.month.slice(0,7),classId]]);
 for(const month of new Set(lessons.data.map(l=>l.lesson_date.slice(0,7)))){
  if(classOf.has(month))continue;
  const student=c.data.student_ids[0],find=()=>db().from('learning_classes').select('id,student_ids').eq('month',month+'-01').contains('student_ids',[student]).limit(1);
  let other=await find();
  if(!other.error&&!other.data.length){
   const info=await db().from('coaching_students').select('id,lesson_plan').eq('id',student).single();
   if(info.error)throw new Error('학생을 확인해 주세요.');
   await syncLearningClasses(month,lessons.data,[info.data]);other=await find();
  }
  if(other.error||other.data[0]?.student_ids.length!==1)throw new Error(`${Number(month.slice(5))}월 반 배정이 달라 저장하지 못했습니다. ${Number(month.slice(5))}월 커리큘럼에서 적어 주세요.`);
  classOf.set(month,other.data[0].id);
 }
 const now=new Date().toISOString();
 const result=await db().from('learning_plans').upsert(lessons.data.map(l=>({class_id:classOf.get(l.lesson_date.slice(0,7))!,lesson_date:l.lesson_date,start_time:l.start_time,teacher_name:l.teacher_name,topic:'',content:value(f,`content_${l.id}`).replace(/\r\n/g,'\n'),preparation:'',updated_at:now})),{onConflict:'class_id,lesson_date,start_time,teacher_name'});
 if(result.error)throw new Error('커리큘럼을 저장하지 못했습니다.');refresh();
});
export const saveAttendance = friendly(async (f: FormData) => {
 const {me,lesson}=await requireLesson(value(f,'sessionId',36));
 const status=value(f,'status',20),reason=value(f,'reason',500);
 if(!['present','late','absent','canceled','closure'].includes(status))throw new Error('출결 상태를 선택해 주세요.');
 if(status==='closure'&&!reason)throw new Error('휴강 사유를 입력해 주세요.');
 if(['present','late','absent'].includes(status)&&lesson.lesson_date>koreanToday())throw new Error('미래 수업의 출결은 확정할 수 없습니다.');
 const student=await db().from('coaching_students').select('lesson_plan').eq('id',lesson.student_id).single();
 if(student.error||!student.data)throw new Error('학생의 수강 상품을 확인하지 못했습니다.');
 const privateLesson=['one_lead','one_team'].includes(student.data.lesson_plan??'');
 const pairLesson=['pair_once','pair_twice'].includes(student.data.lesson_plan??'');
 if(status==='absent'&&!privateLesson&&!pairLesson)throw new Error('수강 상품을 먼저 설정해 주세요.');
 const decision=value(f,'deduct',10);
 let deduct=['present','late'].includes(status)?true:status==='closure'?false:status==='absent'?privateLesson:me.admin&&decision!==''?decision==='yes':null;
 if(me.admin&&status==='canceled'&&deduct!==null&&!reason)throw new Error('차감 결정 사유를 입력해 주세요.');
 const old=await db().from('lesson_attendance').select('status,deduct,reason').eq('session_id',lesson.id).maybeSingle();
 if(old.error)throw new Error('기존 출결을 확인하지 못했습니다.');
 if(me.admin&&decision===''&&old.data?.status===status&&status==='canceled')deduct=old.data.deduct;
 if(!me.admin&&old.data?.status==='canceled'&&old.data.deduct!==null)throw new Error('관리자가 차감을 결정한 출결은 관리자에게 정정을 요청해 주세요.');
 const makeup=value(f,'makeupFor',36);
 if(makeup){
  if(!uuid(makeup)||makeup===lesson.id)throw new Error('원래 수업을 확인해 주세요.');
  const original=await db().from('lesson_sessions').select('student_id').eq('id',makeup).single();
  const attendance=await db().from('lesson_attendance').select('deduct').eq('session_id',makeup).single();
  if(original.error||original.data.student_id!==lesson.student_id||attendance.error||attendance.data.deduct!==false)throw new Error('같은 학생의 미차감으로 확정된 수업만 보강에 연결할 수 있습니다.');
 }
 const savedReason=reason||(['absent','canceled','closure'].includes(status)&&old.data?.status===status?old.data.reason:'');
 const r=await db().from('lesson_attendance').upsert({session_id:lesson.id,status,deduct,reason:savedReason,makeup_for:makeup||null,updated_by:(me.admin?'admin:':'trainer:')+me.id,updated_at:new Date().toISOString()});
 if(r.error)throw new Error('출결을 저장하지 못했습니다. 보강 연결을 확인해 주세요.');refresh();
});
export const savePackage = friendly(async (f: FormData) => {
 const me=await requireLearning();if(!me.admin)throw new Error('관리자만 결제를 등록할 수 있습니다.');
 const student=value(f,'studentId',36),start=value(f,'startsOn',10),paid=value(f,'paidOn',10),amount=Number(value(f,'amount',12));
 if(!uuid(student)||!validDate(start)||!validDate(paid)||paid>koreanToday()||!Number.isInteger(amount)||amount<0)throw new Error('결제일·시작일·금액을 확인해 주세요.');
 const s=await db().from('coaching_students').select('lesson_plan').eq('id',student).single();
 if(s.error||!['one_lead','one_team'].includes(s.data.lesson_plan))throw new Error('4회 수강권은 1:1 수강생만 등록할 수 있습니다.');
 const r=await db().from('lesson_packages').insert({student_id:student,starts_on:start,paid_on:paid,amount});
 if(r.error)throw new Error('결제를 저장하지 못했습니다. 동일 시작일의 중복 결제를 확인해 주세요.');refresh();
});
