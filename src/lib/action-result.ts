/** 서버 동작이 실패하면 예외 대신 돌려주는 값. 운영 환경에서는 예외 문구가 가려져 화면에 보이지 않는다. */
export type ActionResult = { error: string } | void;

export const SAVE_FAILED = '저장하지 못했습니다. 입력값을 확인하고 다시 시도해 주세요.';

/** 화면에 보여줄 수 있는 한국어 안내만 통과시킨다. */
export function readableError(error: unknown) {
  return error instanceof Error && /[가-힣]/.test(error.message) ? error.message : SAVE_FAILED;
}

/** 실패 결과를 예외로 되돌린다. try/catch로 처리하는 호출부에서 쓴다. */
export function unwrap(result: ActionResult) {
  if (result?.error) throw new Error(result.error);
}
