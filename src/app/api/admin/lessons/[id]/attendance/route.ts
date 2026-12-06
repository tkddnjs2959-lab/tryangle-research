import { NextResponse } from 'next/server';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { uuid } from '@/lib/learning';
export const dynamic='force-dynamic';
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 if(!await currentAdminIdentity())return NextResponse.json({error:'로그인이 필요합니다.'},{status:401});
 const {id}=await params;if(!uuid(id))return NextResponse.json({error:'수업을 확인해 주세요.'},{status:400});
 const r=await db().from('lesson_attendance').select('status,deduct,reason').eq('session_id',id).maybeSingle();
 if(r.error)return NextResponse.json({error:'출결 조회 실패'},{status:500});
 return NextResponse.json({attendance:r.data},{headers:{'Cache-Control':'private, no-store'}});
}
