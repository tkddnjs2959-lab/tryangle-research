import ActionForm from '@/app/learning/ActionForm';
import { formatBusinessNumber, vendorCategories, type Vendor } from '@/lib/vendors';
import { saveVendor } from './actions';
import styles from '../admin.module.css';

export default function VendorForm({ vendor }: { vendor?: Vendor }) {
  return <ActionForm action={saveVendor} resetOnSuccess={!vendor} className={styles.formGrid}>
    {vendor && <input type="hidden" name="id" value={vendor.id} />}
    <label>업체 이름 (필수)<input name="name" defaultValue={vendor?.name} maxLength={100} required /></label>
    <label>분류<select name="category" defaultValue={vendor?.category ?? 'rent'}>{Object.entries(vendorCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    <label>담당자<input name="contact_name" defaultValue={vendor?.contact_name} maxLength={50} placeholder="이름과 직함" /></label>
    <label>연락처<input name="phone" type="tel" defaultValue={vendor?.phone} maxLength={30} placeholder="010-0000-0000" /></label>
    <label>이메일<input name="email" type="email" defaultValue={vendor?.email} maxLength={200} /></label>
    <label>주소<input name="address" defaultValue={vendor?.address} maxLength={200} /></label>
    <label>사업자등록번호<input name="business_number" inputMode="numeric" defaultValue={vendor && formatBusinessNumber(vendor.business_number)} maxLength={14} placeholder="000-00-00000" /></label>
    <label>은행<input name="bank_name" defaultValue={vendor?.bank_name} maxLength={30} /></label>
    <label>계좌번호<input name="account_number" inputMode="numeric" defaultValue={vendor?.account_number} maxLength={40} /></label>
    <label>예금주<input name="account_holder" defaultValue={vendor?.account_holder} maxLength={50} /></label>
    {vendor && <label>거래 상태<select name="active" defaultValue={String(vendor.active)}><option value="true">거래 중</option><option value="false">거래 종료</option></select></label>}
    <label className={styles.fullField}>메모<textarea name="memo" rows={3} defaultValue={vendor?.memo} maxLength={2000} placeholder="계약 기간, 매달 결제일 등" /></label>
    <button className={styles.btn}>{vendor ? '수정 저장' : '업체 추가'}</button>
  </ActionForm>;
}
