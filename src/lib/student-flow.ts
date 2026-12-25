type Student = { id: string; name: string; status: string; lesson_plan: string | null; homeroom_teacher: string | null; first_start_date: string | null };
export type StatusChange = { id: string; student_id: string; previous_status: string | null; status: string; changed_on: string; reason: string; created_at: string };
export type FlowKind = 'joined' | 'returned' | 'leave' | 'withdrawn';
export type FlowEvent = { kind: FlowKind; studentId: string; name: string; plan: string | null; teacher: string | null; on: string; changeId: string | null; reason: string };

/**
 * 첫 수업일과 상태 변경 기록으로 학생마다 신규·복귀·휴학·퇴원 날짜를 만든다.
 * 같은 날 여러 번 바꾼 상태는 마지막 것만 본다. 잘못 눌러 바로 되돌린 변경은 세지 않는다.
 */
export function studentFlow({ students, changes, firstDates }: { students: Student[]; changes: StatusChange[]; firstDates: Map<string, string> }): FlowEvent[] {
  const byStudent = new Map<string, StatusChange[]>();
  for (const change of [...changes].sort((a, b) => a.changed_on.localeCompare(b.changed_on) || Date.parse(a.created_at) - Date.parse(b.created_at))) {
    const own = byStudent.get(change.student_id) ?? [];
    const sameDay = own.at(-1)?.changed_on === change.changed_on ? own.pop() : undefined;
    own.push(sameDay ? { ...change, previous_status: sameDay.previous_status } : change);
    byStudent.set(change.student_id, own);
  }
  return students.flatMap(student => {
    const start = student.first_start_date ?? firstDates.get(student.id);
    if (!start) return [];
    const own = byStudent.get(student.id) ?? [];
    const event = (kind: FlowKind, on: string, change?: StatusChange): FlowEvent =>
      ({ kind, studentId: student.id, name: student.name, plan: student.lesson_plan, teacher: student.homeroom_teacher, on, changeId: change?.id ?? null, reason: change?.reason ?? '' });
    const before = own.filter(change => change.changed_on < start).at(-1);
    // 이미 그만둔 학생을 뒤늦게 등록한 경우에도 다니다가 그만둔 것으로 본다.
    const first = own[0] && (own[0].previous_status ?? (['leave', 'withdrawn', 'done', 'archived'].includes(own[0].status) ? 'active' : own[0].status));
    let status = before?.status ?? first ?? student.status;
    const events: FlowEvent[] = [];
    // 기록이 생기기 전에 그만둔 학생도 다녔던 학생이므로 신규로는 센다.
    if (['active', 'leave', 'withdrawn', 'done', 'archived'].includes(status)) {
      if (status === 'active' || !before) events.push(event('joined', start));
    }
    for (const change of own.filter(item => item.changed_on >= start)) {
      if (change.status === status) continue;
      if (change.status === 'active') events.push(events.length ? event('returned', change.changed_on, change) : event('joined', start));
      else if (events.length && change.status === 'leave') events.push(event('leave', change.changed_on, change));
      else if (events.length && (status === 'active' || status === 'leave')) events.push(event('withdrawn', change.changed_on, change));
      status = change.status;
    }
    return events;
  }).sort((a, b) => a.on.localeCompare(b.on) || a.name.localeCompare(b.name, 'ko'));
}

/** 그 달 마지막 날(이번 달은 오늘)에 다니고 있던 학생 수. 휴학생은 뺀다. */
export function enrolledOn(events: FlowEvent[], date: string) {
  const last = new Map<string, FlowKind>();
  for (const event of events) if (event.on <= date) last.set(event.studentId, event.kind);
  return [...last.values()].filter(kind => kind === 'joined' || kind === 'returned').length;
}
