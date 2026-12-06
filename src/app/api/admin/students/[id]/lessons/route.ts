import { NextResponse } from 'next/server';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { uuid } from '@/lib/learning';
export const dynamic='force-dynamic';
const labels:Record<string,string>={present:'출석',late:'지각',absent:'결석',canceled:'취소',closure:'학원 휴강'};
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const me=await currentAdminIdentity();if(!me)return NextResponse.json({error:'로그인이 필요합니다.'},{status:401});
 const {id}=await params;if(!uuid(id))return NextResponse.json({error:'학생을 확인해 주세요.'},{status:400});
 const sessions=await db().from('lesson_sessions').select('id,lesson_date,start_time,teacher_name').eq('student_id',id).order('lesson_date',{ascending:false}).limit(500);
 if(sessions.error)return NextResponse.json({error:'수업 이력 조회 실패'},{status:500});
 const ids=(sessions.data??[]).map(s=>s.id);
 const attendance=ids.length?await db().from('lesson_attendance').select('session_id,status,deduct,reason').in('session_id',ids):{data:[],error:null};
 if(attendance.error)return NextResponse.json({error:'출결 조회 실패'},{status:500});
 const byId=new Map((attendance.data??[]).map(a=>[a.session_id,a]));
 return NextResponse.json({lessons:(sessions.data??[]).map((s,index)=>{const a=byId.get(s.id);return {id:s.id,date:s.lesson_date,time:s.start_time.slice(0,5),teacher:s.teacher_name,sequence:(sessions.data??[]).length-index,status:a?labels[a.status]??a.status:'미기록',reason:a?.reason??''};})},{headers:{'Cache-Control':'private, no-store'}});
}
