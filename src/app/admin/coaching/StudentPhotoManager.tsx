'use client';

import { useActionState, useState } from 'react';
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
  const [editing, setEditing] = useState(false);

  return <section style={{display:'flex',flexWrap:'wrap',justifyContent:'center',gap:8,margin:'0 0 20px'}}>
    <button className={styles.ghost} type="button" onClick={() => setEditing(!editing)}>{editing ? '취소' : hasPhoto ? '사진 수정' : '사진 등록'}</button>
    {hasPhoto && <form action={removeAction}>
      <input type="hidden" name="studentId" value={studentId} />
      <button className={styles.ghost} type="submit" disabled={removing}>{removing ? '삭제 중…' : '사진 삭제'}</button>
    </form>}
    {editing && <form action={saveAction} style={{flexBasis:'100%',display:'grid',justifyItems:'center',gap:8}}>
      <input type="hidden" name="studentId" value={studentId} />
      <OptimizedStudentPhotoField currentUrl={photoUrl} />
      <button className={styles.btn} type="submit" disabled={saving}>{saving ? '저장 중…' : '사진 저장'}</button>
    </form>}
    {saveMessage && <p role="status" className={styles.photoStatus}>{saveMessage}</p>}
    {removeMessage && <p role="status" className={styles.photoStatus}>{removeMessage}</p>}
  </section>;
}
