import ActionForm from '@/app/learning/ActionForm';
import { db } from '@/lib/supabase';
import { copyOperatingExpenses, saveOperatingExpense, removeOperatingExpense } from './expense-actions';
import styles from '../../admin.module.css';
const categories:Record<string,string>={trainer:'트레이너 인건비',rent:'공간·임차료',marketing:'광고·마케팅',utilities:'관리·공과금',supplies:'소모품',other:'기타'};
type Expense={id:string;expense_date:string;category:string;description:string;amount:number};
type Marketing={spend_date:string;platform:string;spend:number};
export default async function CostLedger({month,expenses,marketing,revenue,payroll}:{month:string;expenses:Expense[];marketing:Marketing[];revenue:number;payroll:number|null}) {
  const year=month.slice(0,4);
  const previousMonth=new Date(Date.UTC(Number(year),Number(month.slice(5))-2,1)).toISOString().slice(0,7);
  const [annual,ads,previous]=await Promise.all([
    db().from('operating_expenses').select('expense_date,category,amount').gte('expense_date',year+'-01-01').lt('expense_date',String(Number(year)+1)+'-01-01').limit(10000),
    db().from('marketing_spend_daily').select('spend_date,spend').gte('spend_date',year+'-01-01').lt('spend_date',String(Number(year)+1)+'-01-01').limit(10000),
    db().from('operating_expenses').select('id,expense_date,category,description,amount').gte('expense_date',previousMonth+'-01').lt('expense_date',month+'-01').order('expense_date').order('id').limit(1000),
  ]);
  if (annual.error || ads.error || previous.error) throw new Error('연간 비용을 조회하지 못했습니다.');
  const monthly=Array.from({length:12},(_,i)=>{
    const key=year+'-'+String(i+1).padStart(2,'0');
    return {month:key,operating:(annual.data??[]).filter(x=>x.expense_date.startsWith(key)).reduce((v,x)=>v+Number(x.amount),0),ads:(ads.data??[]).filter(x=>x.spend_date.startsWith(key)).reduce((v,x)=>v+Number(x.spend),0)};
  });
  // 같은 분류·내용이 이번 달에 있으면 이미 입력한 것으로 본다. 같은 항목이 여러 번이면 횟수만큼만 뺀다.
  const entered=expenses.map(x=>x.category+'|'+x.description);
  const copyable=(previous.data??[]).filter(x=>{const at=entered.indexOf(x.category+'|'+x.description);if(at<0)return true;entered.splice(at,1);return false;});
  const newTotal=expenses.reduce((v,x)=>v+Number(x.amount),0);
  const oldAds=marketing.reduce((v,x)=>v+Number(x.spend),0);
  const trainerCost=expenses.filter(x=>x.category==='trainer').reduce((v,x)=>v+Number(x.amount),0);
  const total=newTotal+oldAds+(payroll??0);
  const byCategory=Object.entries(categories).map(([key,label])=>({key,label,total:expenses.filter(x=>x.category===key).reduce((v,x)=>v+Number(x.amount),0)})).filter(x=>x.total);
  return <section className={styles.block}><h2 className={styles.blockTitle}>{Number(month.slice(5))}월 비용</h2>
    <div className={styles.metrics}><div>비용 합계<strong>{Math.round(total).toLocaleString('ko-KR')}원</strong></div><div>운영비·광고<strong>{Math.round(newTotal+oldAds).toLocaleString('ko-KR')}원</strong></div>{payroll!==null&&<div>급여(공제 전)<strong>{Math.round(payroll).toLocaleString('ko-KR')}원</strong></div>}<div>수업 배정 매출 − 비용<strong>{Math.round(revenue-total).toLocaleString('ko-KR')}원</strong></div></div>
    {payroll===null&&<p>급여는 열람 권한이 없어 합계에서 제외했습니다.</p>}
    {payroll!==null&&payroll>0&&trainerCost>0&&<p className={styles.warn}>급여 탭 {Math.round(payroll).toLocaleString('ko-KR')}원과 비용의 ‘트레이너 인건비’ {Math.round(trainerCost).toLocaleString('ko-KR')}원이 함께 더해졌습니다. 같은 금액이라면 비용 쪽을 삭제해 주세요.</p>}
    <p>비용이 발생한 날짜를 기준으로 입력합니다. 결제일과 현금 지급일은 이 표에 혼합하지 않습니다. 기존 광고 집행 기록은 별도 합산되므로 같은 금액을 다시 입력하지 마세요.</p>
    <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{byCategory.map(x=><span key={x.key} style={{padding:'6px 9px',background:'#fff0f7',borderRadius:7}}>{x.label} {Math.round(x.total).toLocaleString('ko-KR')}원</span>)}</div>
    <h3>{year}년 월별 운영비·광고 (급여 제외)</h3><div style={{overflowX:'auto'}}><table className={`${styles.table} ${styles.monthCosts}`}><thead><tr>{monthly.map(x=><th key={x.month}>{Number(x.month.slice(5))}월</th>)}</tr></thead><tbody><tr>{monthly.map(x=><td key={x.month} data-month={`${Number(x.month.slice(5))}월`} style={{background:x.month===month?'#fff0f7':undefined}}>{Math.round(x.operating+x.ads).toLocaleString('ko-KR')}원</td>)}</tr></tbody></table></div>
    {copyable.length>0&&<details className={styles.copyExpenses} open={!expenses.length}><summary>{Number(previousMonth.slice(5))}월 비용 불러오기 · {copyable.length}건</summary>
      <p>매달 나가는 비용만 선택하고 금액을 확인해 주세요. 임차료와 관리·공과금은 미리 선택해 두었습니다. 날짜는 {Number(month.slice(5))}월의 같은 날로 들어갑니다.</p>
      <ActionForm action={copyOperatingExpenses}><input type="hidden" name="month" value={month}/>
        <ul>{copyable.map(x=><li key={x.id}><label><input type="checkbox" name="source" value={x.id} defaultChecked={['rent','utilities'].includes(x.category)}/><span><b>{x.description}</b><small>{categories[x.category]??x.category} · {Number(x.expense_date.slice(5,7))}/{Number(x.expense_date.slice(8))}</small></span></label><input className={styles.input} name={'amount-'+x.id} type="number" min="0" max="1000000000" step="1" defaultValue={Number(x.amount)} aria-label={`${x.description} 금액`}/></li>)}</ul>
        <button className={styles.btn}>선택한 비용을 {Number(month.slice(5))}월에 추가</button>
      </ActionForm></details>}
    <h3>비용 입력</h3><ActionForm resetOnSuccess action={saveOperatingExpense} className={styles.formGrid}>
      <label>발생일<input className={styles.input} type="date" name="date" defaultValue={month+'-01'} required/></label>
      <label>분류<select className={styles.input} name="category">{Object.entries(categories).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label>내용<input className={styles.input} name="description" maxLength={200} required placeholder="비용 내용"/></label>
      <label>금액 (원)<input className={styles.input} name="amount" type="number" min="0" max="1000000000" step="1" required/></label><button className={styles.btn}>비용 추가</button>
    </ActionForm>
    <h3>입력 내역</h3><div style={{overflowX:'auto'}}><table className={styles.table}><thead><tr><th>발생일</th><th>분류</th><th>내용</th><th>금액</th><th>관리</th></tr></thead><tbody>{expenses.map(x=><tr key={x.id}><td colSpan={5}>
      <ActionForm action={saveOperatingExpense} style={{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap'}}>
        <input type="hidden" name="id" value={x.id}/>
        <input className={styles.input} name="date" type="date" defaultValue={x.expense_date} required aria-label="발생일"/>
        <select className={styles.input} name="category" defaultValue={x.category} aria-label="분류">{Object.entries(categories).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
        <input className={styles.input} name="description" defaultValue={x.description} maxLength={200} required aria-label="내용"/>
        <input className={styles.input} name="amount" type="number" min="0" max="1000000000" step="1" defaultValue={x.amount} required aria-label="금액"/>
        <button className={styles.btn}>수정</button>
      </ActionForm><ActionForm action={removeOperatingExpense} style={{display:'inline-block',marginTop:4}}><input type="hidden" name="id" value={x.id}/><button type="submit">삭제</button></ActionForm>
    </td></tr>)}</tbody></table></div>
    {!expenses.length&&<p>입력된 운영 비용이 없습니다.</p>}
  </section>;
}
