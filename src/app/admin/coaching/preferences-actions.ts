'use server';
import { friendly } from '@/lib/friendly-action';
import { revalidatePath } from 'next/cache';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { validWeeklySchedule } from '@/lib/recurring-schedule';

export const saveStudentPreferences = friendly(async (form: FormData) => {
  if (!(await currentAdminIdentity())) throw new Error('로그인이 필요합니다.');
  const id = String(form.get('id') ?? '');
  const name = String(form.get('name') ?? '').trim();
  const contact = String(form.get('contact') ?? '').trim();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  if (email.length > 254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new Error('이메일 주소를 확인해 주세요.');
  const residence = String(form.get('residence') ?? '').trim();
  const note = String(form.get('note') ?? '').trim();
  const plan = String(form.get('lessonPlan') ?? '');
  const teacher = String(form.get('homeroomTeacher') ?? '');
  const assistantTeacher = String(form.get('assistantTeacher') ?? '');
  const tuitionRaw = String(form.get('monthlyTuition') ?? '').trim();
  const monthlyTuition = tuitionRaw ? Number(tuitionRaw.replaceAll(',', '')) : null;
  if (monthlyTuition !== null && (!Number.isSafeInteger(monthlyTuition) || monthlyTuition < 0 || monthlyTuition > 100000000)) throw new Error('수강 금액을 확인해 주세요.');
  const birth = String(form.get('birthYear') ?? '').trim();
  const birthYear = birth ? Number(birth) : null;
  const gender = String(form.get('gender') ?? '');
  const status = String(form.get('status') ?? 'active');
  if (assistantTeacher && teacher === assistantTeacher) throw new Error('담임과 부담임은 서로 다른 선생님을 선택해 주세요.');
  const university = String(form.get('university') ?? '').trim();
  const actingLevel = String(form.get('actingLevel') ?? '').trim();
  if (university.length > 120 || (actingLevel && !['상','중상','중','중하','하'].includes(actingLevel))) throw new Error('대학교와 연기 레벨을 확인해 주세요.');
  let weeklySchedule:unknown;
  try { weeklySchedule=JSON.parse(String(form.get('weeklySchedule')??'[]')); } catch { throw new Error('매주 수업 시간을 확인해 주세요.'); }
  const weeklyScheduleEffectiveOn=String(form.get('weeklyScheduleEffectiveOn')??'');
  if(!/^20\d{2}-\d{2}-\d{2}$/.test(weeklyScheduleEffectiveOn)||Number.isNaN(Date.parse(weeklyScheduleEffectiveOn)))throw new Error('시간표 적용 시작일을 확인해 주세요.');
  if(!validWeeklySchedule(weeklySchedule)||(weeklySchedule.length>0&&!plan)||(plan==='one_lead'&&weeklySchedule.some(slot=>slot.teacher!=='이주아 T'))||(plan==='one_team'&&weeklySchedule.some(slot=>slot.teacher!=='김유리 T'))||(plan==='pair_once'&&weeklySchedule.length>1)||(plan.startsWith('pair_')&&(teacher||assistantTeacher)&&weeklySchedule.some(slot=>![teacher,assistantTeacher].includes(slot.teacher))))throw new Error('매주 수업 요일·시간·담당 선생님을 확인해 주세요.');
  if (assistantTeacher && !['이주아 T','김유리 T'].includes(assistantTeacher)) throw new Error('부담임을 확인해 주세요.');
  if (!['active','waitlist','unregistered','leave','withdrawn'].includes(status)) throw new Error('학생 상태를 확인해 주세요.');
  if (!/^[0-9a-f-]{36}$/i.test(id) || !name || name.length > 120 || contact.length > 120 || residence.length > 120 || note.length > 2000 || !['female','male'].includes(gender) || (birthYear !== null && (!Number.isInteger(birthYear) || birthYear < 1900 || birthYear > 2100)) || (plan && !['one_lead','one_team','pair_once','pair_twice'].includes(plan)) || (teacher && !['이주아 T','김유리 T'].includes(teacher))) throw new Error('학생 정보를 확인해 주세요.');
  const firstStartDate = String(form.get('firstStartDate') ?? '').trim();
  if (firstStartDate && !/^\d{4}-\d{2}-\d{2}$/.test(firstStartDate)) throw new Error('첫 시작일을 확인해 주세요.');
  const result = await db().from('coaching_students').update({
    name, contact: contact || null, email: email || null, residence: residence || null, note: note || null,
    birth_year: birthYear, gender, status, lesson_plan: plan || null,
    homeroom_teacher: teacher || null, assistant_teacher: assistantTeacher || null, first_start_date: firstStartDate || null, monthly_tuition: monthlyTuition,
    university: university || null, level: actingLevel || null,
    weekly_schedule: weeklySchedule, weekly_schedule_effective_on: weeklyScheduleEffectiveOn,
  }).eq('id', id).neq('status','archived').select('id').single();
  if (result.error) throw new Error('학생 정보를 저장하지 못했습니다.');
  revalidatePath('/admin/coaching');
  revalidatePath('/admin/calendar');
  revalidatePath('/admin/operations/schedule');
});
