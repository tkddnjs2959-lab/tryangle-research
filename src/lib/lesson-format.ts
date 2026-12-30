export const planLabels: Record<string, string> = { one_lead: '1:1 대표', one_team: '1:1 소속', pair_once: '2:1 주 1회', pair_twice: '2:1 주 2회' };
export const attendanceLabels: Record<string, string> = { present: '출석', late: '지각', absent: '결석', canceled: '취소', closure: '학원 휴강' };
export const fitLabels: Record<string, string> = { good: '잘 맞음', soso: '보통', bad: '안 맞음' };
export const teachers = ['이주아 T', '김유리 T'];
export const isPair = (plan: string | null | undefined) => Boolean(plan?.startsWith('pair_'));

/** 같은 시간에 같은 선생님에게 잡힌 회차를 수업으로 나눈다. 2:1은 먼저 시작한 학생부터 두 명씩, 1:1은 한 명씩이다. */
export function splitLessons<T>(rows: T[], studentOf: (row: T) => { id: string; plan: string | null | undefined; since: string | null | undefined }): T[][] {
  const sorted = rows.map(row => ({ row, ...studentOf(row) })).sort((a, b) => (a.since ?? '9999').localeCompare(b.since ?? '9999') || a.id.localeCompare(b.id));
  const pairs = sorted.filter(item => isPair(item.plan)).map(item => item.row);
  const lessons = sorted.filter(item => !isPair(item.plan)).map(item => [item.row]);
  for (let i = 0; i < pairs.length; i += 2) lessons.push(pairs.slice(i, i + 2));
  return lessons;
}

export const weekdayNames = '일월화수목금토';
export const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
export const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
export const dayLabel = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}(${weekdayNames[weekdayOf(date)]})`;
/** 커리큘럼 첫 줄에 '휴강', '휴강(신정)', '신정 휴강'처럼 적은 칸인지. '휴강 보강'은 수업이라 뺀다. */
export const isClosureText = (content: string) => /^휴강(?!\s*보강)|휴강\)?$/.test(content.trim().split('\n')[0].trim());

/** 1:1은 결제 한 번이 4회다. 수업을 4회씩 묶고 1~4회차를 붙인다. used는 이 목록 앞에서 이미 진행한 횟수이고, 휴강은 세지 않는다. */
export function fourLessonSets<T>(lessons: T[], used: number, isClosed: (lesson: T) => boolean) {
  const sets: { lesson: T; round: string }[][] = [];
  let count = used, current = -1;
  for (const lesson of lessons) {
    const closed = isClosed(lesson), index = Math.floor((closed ? Math.max(count - 1, used) : count) / 4);
    if (index !== current) { sets.push([]); current = index; }
    sets[sets.length - 1].push({ lesson, round: closed ? '휴강' : `${count++ % 4 + 1}회차` });
  }
  return sets;
}
