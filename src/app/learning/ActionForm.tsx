'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
export default function ActionForm({action,children}:{action:(f:FormData)=>Promise<void>;children:React.ReactNode}){
 const [message,setMessage]=useState('');const [pending,start]=useTransition();const router=useRouter();
 return <form action={f=>start(async()=>{try{await action(f);setMessage('저장했습니다.');router.refresh();}catch(e){setMessage(e instanceof Error?e.message:'저장하지 못했습니다.');}})}><fieldset disabled={pending} style={{border:0,padding:0,display:'grid',gap:10,minWidth:0}}>{children}</fieldset><p role="status">{pending?'저장 중…':message}</p></form>;
}
