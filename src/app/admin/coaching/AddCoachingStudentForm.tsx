'use client';

import { startTransition, useActionState, useRef, useState, type FormEvent } from 'react';
import { addCoachingStudent } from '../actions';
import styles from '../admin.module.css';
import TuitionInput from './TuitionInput';
import OptimizedStudentPhotoField from './OptimizedStudentPhotoField';
import WeeklyScheduleField from './WeeklyScheduleField';

export default function AddCoachingStudentForm() {
  const ref = useRef<HTMLFormElement>(null);
  const [photoFieldKey, setPhotoFieldKey] = useState(0);
  const [savedName, setSavedName] = useState('');
  const [error, action, pending] = useActionState(
    async (prev: string | null, form: FormData) => {
      const res = await addCoachingStudent(prev, form);
      if (!res) {
        ref.current?.reset();
        setSavedName(String(form.get('name') ?? '').trim());
        setPhotoFieldKey(key => key + 1);
      }
      return res;
    },
    null
  );

  // form action에만 맡기면 저장에 실패해도 React가 입력칸을 비운다. 직접 보내서 입력한 내용을 남긴다.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setSavedName('');
    startTransition(() => action(form));
  };

  return (
    <details className={`${styles.block} ${styles.entryPanel}`}>
      <summary>새 학생 등록 <span>이름·수강 상품·시간을 입력해 학생을 추가합니다.</span></summary>
      <p className={styles.blockHint}>연락처는 선택 입력입니다.</p>
      <form ref={ref} action={action} onSubmit={submit} className={styles.addForm}>
        <input className={styles.input} name="name" placeholder="이름" required />
        <input className={styles.input} name="birthYear" placeholder="출생년도" inputMode="numeric" />
        <input className={styles.input} name="contact" placeholder="연락처 (선택)" />
        <input className={styles.input} name="email" type="email" placeholder="이메일 (선택)" maxLength={254} />
        <input className={styles.input} name="residence" placeholder="사는 곳 (예: 서울 성동구)" maxLength={120} />
        <input className={styles.input} name="university" placeholder="대학교 (선택)" maxLength={120} />
        <select className={styles.input} name="actingLevel" defaultValue=""><option value="">연기 레벨 미설정</option>{['상','중상','중','중하','하'].map(level=><option key={level} value={level}>{level}</option>)}</select>
        <select className={styles.input} name="gender" defaultValue="female">
          <option value="female">여</option>
          <option value="male">남</option>
        </select>
        <select className={styles.input} name="lessonPlan" defaultValue=""><option value="">수강 상품 선택</option><option value="one_lead">1:1 대표</option><option value="one_team">1:1 소속</option><option value="pair_once">2:1 주 1회</option><option value="pair_twice">2:1 주 2회</option></select>
        <TuitionInput key={`tuition-${photoFieldKey}`} />
        <OptimizedStudentPhotoField key={`photo-${photoFieldKey}`} />
        <label>첫 시작일 (선택)<input className={styles.input} type="date" name="firstStartDate" /></label>
        <select className={styles.input} name="status" defaultValue="active"><option value="active">수강생</option><option value="waitlist">대기생</option><option value="unregistered">미등록</option><option value="leave">휴학생</option><option value="withdrawn">퇴원생</option></select>
        <select className={styles.input} name="homeroomTeacher" defaultValue=""><option value="">담임 미배정</option><option>이주아 T</option><option>김유리 T</option></select>
        <select className={styles.input} name="assistantTeacher" defaultValue=""><option value="">부담임 미배정</option><option>이주아 T</option><option>김유리 T</option></select>
        <WeeklyScheduleField key={`schedule-${photoFieldKey}`}/>
        <button className={styles.btn} type="submit" disabled={pending}>
          {pending ? '등록 중…' : '등록'}
        </button>
      </form>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {savedName && !pending && <p role="status" className={styles.blockHint}>{savedName} 학생을 등록했습니다.</p>}
    </details>
  );
}
