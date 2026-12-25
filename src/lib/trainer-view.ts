type Lesson = {
  id: string;
  student_id: string;
  lesson_date: string;
  start_time: string;
  end_time: string;
  teacher_name: string;
  coaching_students: { name: string; lesson_plan: string | null } | null;
};

/**
 * 소속 선생님 시간표용. 담당 학생이나 본인 수업이 아니면 시간과 선생님만 남기고,
 * 같은 시간의 2:1 수업은 한 칸으로 합친다.
 */
export function maskOtherLessons<T extends Lesson>(lessons: T[], ownedIds: Set<string>, teacherName: string, closedIds: Set<string>): Lesson[] {
  const seen = new Set<string>();
  return lessons.flatMap((lesson): Lesson[] => {
    if (lesson.teacher_name === teacherName || ownedIds.has(lesson.student_id)) return [lesson];
    const slot = [lesson.lesson_date, lesson.start_time, lesson.end_time, lesson.teacher_name, closedIds.has(lesson.id)].join('|');
    if (seen.has(slot)) return [];
    seen.add(slot);
    return [{
      id: lesson.id,
      student_id: '',
      lesson_date: lesson.lesson_date,
      start_time: lesson.start_time,
      end_time: lesson.end_time,
      teacher_name: lesson.teacher_name,
      coaching_students: { name: '다른 수업', lesson_plan: null },
    }];
  });
}
