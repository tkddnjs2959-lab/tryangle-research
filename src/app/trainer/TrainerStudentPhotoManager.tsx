'use client';

import { useActionState } from 'react';
import OptimizedStudentPhotoField from '../admin/coaching/OptimizedStudentPhotoField';
import { saveTrainerStudentPhoto } from './photo-actions';
import styles from '../admin/admin.module.css';

export default function TrainerStudentPhotoManager({ studentId, photoUrl }: { studentId: string; photoUrl: string | null }) {
  const [message, action, saving] = useActionState(saveTrainerStudentPhoto, null);
  return <section className={styles.studentPhotoManager}>
    <h3>학생 사진</h3>
    <form action={action}>
      <input type="hidden" name="studentId" value={studentId} />
      <OptimizedStudentPhotoField currentUrl={photoUrl} />
      <button className={styles.btn} type="submit" disabled={saving}>{saving ? '저장 중…' : photoUrl ? '사진 교체 저장' : '사진 저장'}</button>
    </form>
    {message && <p role="status" className={styles.photoStatus}>{message}</p>}
  </section>;
}
