'use client';

import { useActionState } from 'react';
import { removeStudentPhoto, saveStudentPhoto } from './photo-actions';
import OptimizedStudentPhotoField from './OptimizedStudentPhotoField';
import styles from '../admin.module.css';

export default function StudentPhotoManager({ studentId, photoUrl, hasPhoto }: {
  studentId: string;
  photoUrl: string | null;
  hasPhoto: boolean;
}) {
  const [saveMessage, saveAction, saving] = useActionState(saveStudentPhoto, null);
  const [removeMessage, removeAction, removing] = useActionState(removeStudentPhoto, null);

  return <section className={styles.studentPhotoManager}>
    <h3>학생 사진</h3>
    <form action={saveAction}>
      <input type="hidden" name="studentId" value={studentId} />
      <OptimizedStudentPhotoField currentUrl={photoUrl} />
      <button className={styles.btn} type="submit" disabled={saving}>{saving ? '저장 중…' : hasPhoto ? '사진 교체 저장' : '사진 저장'}</button>
    </form>
    {saveMessage && <p role="status" className={styles.photoStatus}>{saveMessage}</p>}
    {hasPhoto && <form action={removeAction}>
      <input type="hidden" name="studentId" value={studentId} />
      <button className={styles.ghost} type="submit" disabled={removing}>{removing ? '삭제 중…' : '사진 삭제'}</button>
    </form>}
    {removeMessage && <p role="status" className={styles.photoStatus}>{removeMessage}</p>}
  </section>;
}
