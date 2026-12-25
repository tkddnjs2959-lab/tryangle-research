'use client';
import { useEffect, useState } from 'react';

/**
 * Next 15.5에 들어 있는 React는 화면 자료가 크면 이동이나 저장 뒤 새로고침을 끝내지 못하고
 * '저장 중…'에 멈추는 때가 있다. 상태가 한 번 바뀌면 멈춘 작업을 다시 이어서 하므로 0.5초마다 깨운다.
 * Next 16.5.3에서는 재현되지 않는다. 버전을 올리면 이 파일을 지운다.
 */
export default function FinishTransitions() {
  const [, wake] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => wake(count => count + 1), 500);
    return () => window.clearInterval(timer);
  }, []);
  return null;
}
