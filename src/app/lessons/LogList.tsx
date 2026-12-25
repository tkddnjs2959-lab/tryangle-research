import { cardFields, type PastLog, type StudentCard } from '@/lib/lesson-log';
import { dayLabel, fitLabels } from '@/lib/lesson-format';
import lessons from './lessons.module.css';

export function CardFacts({ card }: { card?: StudentCard }) {
  const rows = cardFields.filter(([key]) => card?.[key]);
  if (!card || !rows.length) return <p className={lessons.hint}>아직 적은 학생 특징이 없습니다.</p>;
  return <dl className={lessons.facts}>{rows.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{card[key]}</dd></div>)}</dl>;
}

export function LogList({ logs, titles }: { logs: PastLog[]; titles: Map<string, string> }) {
  if (!logs.length) return <p className={lessons.hint}>지난 수업 일지가 없습니다.</p>;
  return <ul className={lessons.logs}>{logs.map(log => <li key={log.session_id}>
    <strong>{dayLabel(log.date)} {log.time} · {log.teacher}</strong>
    <dl className={lessons.facts}>
      {log.did && <div><dt>한 것</dt><dd>{log.did}</dd></div>}
      {log.improve && <div><dt>보완할 점</dt><dd>{log.improve}</dd></div>}
      {log.next_plan && <div><dt>다음에 할 것</dt><dd>{log.next_plan}</dd></div>}
      {log.script_id && <div><dt>대본</dt><dd>{titles.get(log.script_id) ?? '삭제된 대본'}{log.script_fit ? ` · ${fitLabels[log.script_fit]}` : ''}</dd></div>}
    </dl>
  </li>)}</ul>;
}
