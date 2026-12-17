import 'server-only';
import { db } from '@/lib/supabase';

// The service month keeps the original start day, including after short months.
export function monthlyDueForMonth(first:string|null|undefined,month:string):string|null {
 if(!first||!/^20\d{2}-\d{2}-\d{2}$/.test(first)||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)||month<first.slice(0,7))return null;
 const [year,m]=month.split('-').map(Number);
 const day=Number(first.slice(8));
 const last=new Date(Date.UTC(year,m,0)).getUTCDate();
 const date=new Date(Date.UTC(year,m-1,Math.min(day,last)-1));
 return date.toISOString().slice(0,10);
}
export async function monthlyStartForStudent(student:{id:string;first_start_date:string|null}):Promise<string|null>{
 if(student.first_start_date)return student.first_start_date;
 const result=await db().from('coaching_first_lesson_dates').select('first_lesson_date').eq('student_id',student.id).maybeSingle();
 if(result.error)throw new Error('첫 수업일을 조회하지 못했습니다.');
 return result.data?.first_lesson_date??null;
}
