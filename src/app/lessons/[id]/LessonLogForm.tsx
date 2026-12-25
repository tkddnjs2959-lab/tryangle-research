'use client';
import { useState } from 'react';
import ActionForm from '@/app/learning/ActionForm';
import { attendanceLabels, fitLabels } from '@/lib/lesson-format';
import { saveLessonLog } from '../actions';
import styles from '../../admin/admin.module.css';
import lessons from '../lessons.module.css';

type Entry = { sessionId: string; name: string; status: string | null; improve: string; next: string; script: string; fit: string; used: string[] };
type Option = { id: string; title: string };

function StudentFields({ entry, scripts }: { entry: Entry; scripts: Option[] }) {
  const [mark, setMark] = useState('present');
  const [script, setScript] = useState(entry.script);
  const key = (name: string) => `${name}_${entry.sessionId}`;
  const writable = entry.status ? ['present', 'late'].includes(entry.status) : mark === 'present';
  const fresh = scripts.filter(option => !entry.used.includes(option.id));
  const used = scripts.filter(option => entry.used.includes(option.id));
  return <fieldset>
    <legend>{entry.name}</legend>
    {entry.status ? <p className={lessons.hint}>출결: <b>{attendanceLabels[entry.status] ?? entry.status}</b></p>
      : <div className={lessons.marks} role="radiogroup" aria-label={`${entry.name} 출결`}>{[['present', '출석'], ['absent', '결석']].map(([value, label]) => <label key={value}><input type="radio" name={key('attendance')} value={value} checked={mark === value} onChange={() => setMark(value)} data-negative={value === 'absent' ? '' : undefined} />{label}</label>)}</div>}
    {writable ? <>
      <label>보완할 점<textarea name={key('improve')} rows={2} maxLength={1000} defaultValue={entry.improve} /></label>
      <label>다음에 할 것<textarea name={key('next')} rows={2} maxLength={1000} defaultValue={entry.next} /></label>
      <div className={lessons.pair}>
        <label>사용한 대본<select name={key('script')} value={script} onChange={event => setScript(event.target.value)}>
          <option value="">없음</option>
          <option value="new">새 대본 적기</option>
          {fresh.length > 0 && <optgroup label="처음 쓰는 대본">{fresh.map(option => <option key={option.id} value={option.id}>{option.title}</option>)}</optgroup>}
          {used.length > 0 && <optgroup label="이 학생이 써 본 대본">{used.map(option => <option key={option.id} value={option.id}>{option.title}</option>)}</optgroup>}
        </select></label>
        {script === 'new' && <label>새 대본 제목<input name={key('newScript')} maxLength={120} required /></label>}
        {script && <label>잘 맞았나요?<select name={key('fit')} defaultValue={entry.fit}><option value="">선택 안 함</option>{Object.entries(fitLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
      </div>
    </> : <p className={lessons.hint}>출석한 학생만 일지를 적습니다.</p>}
  </fieldset>;
}

export default function LessonLogForm({ sessionId, plan, did, entries, scripts }: { sessionId: string; plan: string; did: string; entries: Entry[]; scripts: Option[] }) {
  const [done, setDone] = useState(did);
  return <ActionForm action={saveLessonLog} className={lessons.form}>
    <input type="hidden" name="sessionId" value={sessionId} />
    <label>오늘 한 것{entries.length > 1 && ' (두 학생에게 함께 저장)'}<textarea name="did" rows={3} maxLength={1000} value={done} onChange={event => setDone(event.target.value)} placeholder="키보드의 마이크를 눌러 말로 적어도 됩니다." /></label>
    {plan && !done && <button type="button" className={styles.btn} onClick={() => setDone(plan)}>커리큘럼대로 했어요</button>}
    <div className={lessons.students}>{entries.map(entry => <StudentFields key={`${entry.sessionId}-${entry.status}-${entry.script}`} entry={entry} scripts={scripts} />)}</div>
    <button className={lessons.save}>{entries.some(entry => !entry.status) ? '출결과 일지 저장' : '일지 저장'}</button>
  </ActionForm>;
}
