export const planLabels: Record<string, string> = { one_lead: '1:1 대표', one_team: '1:1 소속', pair_once: '2:1 주 1회', pair_twice: '2:1 주 2회' };
export const attendanceLabels: Record<string, string> = { present: '출석', late: '지각', absent: '결석', canceled: '취소', closure: '학원 휴강' };
export const fitLabels: Record<string, string> = { good: '잘 맞음', soso: '보통', bad: '안 맞음' };
export const teachers = ['이주아 T', '김유리 T'];
export const isPair = (plan: string | null | undefined) => Boolean(plan?.startsWith('pair_'));

export const weekdayNames = '일월화수목금토';
export const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
export const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
export const dayLabel = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}(${weekdayNames[weekdayOf(date)]})`;
