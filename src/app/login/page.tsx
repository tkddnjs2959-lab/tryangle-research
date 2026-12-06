import { redirect } from 'next/navigation';

export const metadata={title:'로그인 선택 · JAUT 매체연기',robots:{index:false,follow:false}};
export default function LoginChoice(){ redirect('/student/login'); }
