import 'server-only';
import { readableError, type ActionResult } from './action-result';

/** 저장 실패 사유가 화면에 그대로 보이도록 예외를 결과값으로 바꾼다. */
export function friendly(action: (form: FormData) => Promise<unknown>) {
  return async (form: FormData): Promise<ActionResult> => {
    try {
      await action(form);
    } catch (error) {
      // redirect()·notFound()는 Next가 처리해야 하므로 그대로 던진다.
      if (typeof (error as { digest?: unknown })?.digest === 'string') throw error;
      console.error('[admin-action]', error);
      return { error: readableError(error) };
    }
  };
}
