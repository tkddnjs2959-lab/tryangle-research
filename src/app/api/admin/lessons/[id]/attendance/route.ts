import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { learningIdentity, uuid } from '@/lib/learning';
export const dynamic='force-dynamic';
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const me=await learningIdentity();if(!me)return NextResponse.json({error:'로그인이 필요합니다.'},{status:401});
 const {id}=await params;if(!uuid(id))return NextResponse.json({error:'수업을 확인해 주세요.'},{status:400});
 const client=db();
 const lesson=await client.from('lesson_sessions').select('teacher_name').eq('id',id).maybeSingle();
 if(lesson.error)return NextResponse.json({error:'수업 조회 실패'},{status:500});
 if(!lesson.data)return NextResponse.json({error:'수업을 확인해 주세요.'},{status:404});
 if(!me.admin&&lesson.data.teacher_name!==me.teacher)return NextResponse.json({error:'담당 수업만 확인할 수 있습니다.'},{status:403});
 const r=await client.from('lesson_attendance').select('status,deduct,reason').eq('session_id',id).maybeSingle();
 if(r.error)return NextResponse.json({error:'출결 조회 실패'},{status:500});
 return NextResponse.json({attendance:r.data},{headers:{'Cache-Control':'private, no-store'}});
}
