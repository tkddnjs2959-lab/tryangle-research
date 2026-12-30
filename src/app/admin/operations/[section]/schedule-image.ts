import { colors, dayName, plans, type Lesson } from './schedule-view';

/** 주간 시간표를 PNG 이미지로 내려받는다. */
export function downloadWeekImage(title: string, days: string[], hourLabels: string[], lessons: Lesson[]) {
  const canvas = document.createElement('canvas');
  const width = 2100;
  const left = 96;
  const column = (width - left) / 7;
  const itemsAt = (day: string, hour: string) => lessons.filter(lesson => lesson.date === day && lesson.start === hour);
  // 한 시간에 수업이 여러 개면 그 줄을 늘려 모두 그린다.
  const rowHeights = hourLabels.map(hour => Math.max(150, 10 + 72 * Math.max(...days.map(day => itemsAt(day, hour).length))));
  const top = 145;
  const rowTops = rowHeights.map((_, row) => top + rowHeights.slice(0, row).reduce((sum, height) => sum + height, 0));
  canvas.width = width;
  canvas.height = top + rowHeights.reduce((sum, height) => sum + height, 0) + 48;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('이미지를 만들지 못했습니다.');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#2d1727';
  context.font = 'bold 42px sans-serif';
  context.fillText(title + ' 주간 수업 시간표', 32, 58);
  context.font = '22px sans-serif';
  context.fillText(days[0] + ' ~ ' + days[6], 32, 98);
  context.strokeStyle = '#ddd2d9';
  context.lineWidth = 1;
  days.forEach((day, index) => {
    const x = left + index * column;
    context.fillStyle = '#fdf0f7';
    context.fillRect(x, top - 38, column, 38);
    context.fillStyle = '#342130';
    context.font = 'bold 17px sans-serif';
    context.fillText(day.slice(5) + ' (' + dayName(day) + ')', x + 10, top - 12);
    context.strokeRect(x, top - 38, column, 38);
    hourLabels.forEach((hour, row) => {
      const y = rowTops[row];
      context.strokeRect(x, y, column, rowHeights[row]);
      itemsAt(day, hour).forEach((lesson, itemIndex) => {
        const cardY = y + 5 + itemIndex * 72;
        context.fillStyle = lesson.teacher === '김유리 T' ? '#d3e3ff' : '#ffd6e6';
        context.fillRect(x + 5, cardY, column - 10, 68);
        context.strokeStyle = lesson.teacher === '김유리 T' ? '#bfdbfe' : '#f9cddd';
        context.strokeRect(x + 5, cardY, column - 10, 68);
        context.fillStyle = colors[lesson.teacher] ?? '#777';
        context.fillRect(x + 5, cardY, 6, 68);
        context.fillStyle = '#32202d';
        context.font = 'bold 16px sans-serif';
        lesson.names.forEach((name, index) => context.fillText(name, x + 18, cardY + 21 + index * 20, column - 34));
        context.font = '14px sans-serif';
        context.fillText((plans[lesson.plan ?? ''] ?? '1:1') + ' · ' + lesson.teacher, x + 18, cardY + 60, column-34);
      });
    });
  });
  hourLabels.forEach((hour, row) => {
    const y = rowTops[row];
    context.fillStyle = '#422a3a';
    context.font = 'bold 18px sans-serif';
    context.fillText(hour, 13, y + 30);
    context.strokeRect(0, y, left, rowHeights[row]);
  });
  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = '주간시간표_' + days[0] + '_' + days[6] + '.png';
  link.click();
}
