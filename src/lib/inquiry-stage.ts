const digits = (value: string | null | undefined) => (value ?? '').replace(/\D/g, '').replace(/^82/, '0');

/** 수강 이력이 있는 학생의 연락처. 대기·미등록 학생은 아직 등록 전이므로 넣지 않는다. */
export function registeredContacts(students: { contact: string | null; status: string }[]) {
  return new Set(students
    .filter(student => ['active', 'leave', 'withdrawn', 'done'].includes(student.status))
    .map(student => digits(student.contact))
    .filter(contact => contact.length >= 9));
}

/** 직접 정한 단계가 먼저다. 정한 단계가 없고 연락처가 수강생과 같으면 등록으로 본다. */
export function inquiryStage(stage: string | null | undefined, contact: string | null | undefined, registered: Set<string>) {
  if (stage && stage !== 'new') return { stage, automatic: false };
  return registered.has(digits(contact)) ? { stage: 'registered', automatic: true } : { stage: 'new', automatic: false };
}
