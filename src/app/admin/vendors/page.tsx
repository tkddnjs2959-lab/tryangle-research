import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { readAll } from '@/lib/read-all';
import { db } from '@/lib/supabase';
import { formatBusinessNumber, vendorCategories, type Vendor } from '@/lib/vendors';
import AdminTabs from '../AdminTabs';
import AddVendorPanel from './AddVendorPanel';
import CopyButton from './CopyButton';
import DeleteVendor from './DeleteVendor';
import VendorForm from './VendorForm';
import styles from '../admin.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '업체 정보 · 매체연기 어드민', robots: { index: false, follow: false } };

export default async function VendorsPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; status?: string }> }) {
  const me = await currentAdminIdentity();
  if (!me) redirect('/admin/login');
  if (!['owner', 'admin'].includes(me.role)) redirect('/admin');
  const params = await searchParams;
  const query = String(params.q ?? '').trim().slice(0, 80);
  const category = Object.hasOwn(vendorCategories, params.category ?? '') ? params.category! : 'all';
  const status = ['ended', 'all'].includes(params.status ?? '') ? params.status! : 'active';

  const result = await readAll<Vendor>((from, to) => db().from('vendors').select('*').order('name').order('id').range(from, to));
  if (result.error) throw new Error('업체 정보를 조회하지 못했습니다.');
  const vendors = result.data;
  const search = query.toLowerCase();
  const digits = /^[\d\s-]+$/.test(query) ? query.replace(/\D/g, '') : '';
  const matches = (vendor: Vendor) => !query
    || [vendor.name, vendor.contact_name, vendor.account_holder, vendor.memo].some(text => text.toLowerCase().includes(search))
    || (digits !== '' && [vendor.phone, vendor.business_number, vendor.account_number].some(text => text.replace(/\D/g, '').includes(digits)));
  const filtered = vendors.filter(vendor => (status === 'all' || vendor.active === (status === 'active')) && (category === 'all' || vendor.category === category) && matches(vendor));
  const isFiltered = query !== '' || category !== 'all' || status !== 'active';

  return <main className={styles.page}>
    <header className={styles.topbar}><div><div className={styles.brand}>JAUT 매체연기</div><h1 className={styles.h1}>업체 정보</h1></div></header>
    <AdminTabs active="vendors" />
    <AddVendorPanel initiallyOpen={!vendors.length}>
      <p className={styles.blockHint}>업체 이름만 있어도 저장됩니다. 나머지는 나중에 채워도 됩니다.</p>
      <VendorForm />
    </AddVendorPanel>
    <section className={styles.block}>
      <h2 className={styles.blockTitle}>업체 목록 · {filtered.length}곳</h2>
      <form className={styles.receiptFilters}>
        <label>검색<input name="q" defaultValue={query} placeholder="이름, 담당자, 연락처" /></label>
        <label>분류<select name="category" defaultValue={category}><option value="all">전체</option>{Object.entries(vendorCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>거래 상태<select name="status" defaultValue={status}><option value="active">거래 중</option><option value="ended">거래 종료</option><option value="all">전체</option></select></label>
        <button className={styles.btn}>조회</button>
        {isFiltered && <Link href="/admin/vendors" className={styles.searchClear}>조건 지우기</Link>}
      </form>
      {!filtered.length && <p className={styles.empty}>{vendors.length ? '조건에 맞는 업체가 없습니다.' : '등록된 업체가 없습니다. 위에서 첫 업체를 추가해 주세요.'}</p>}
      <div className={styles.vendorList}>{filtered.map(vendor => {
        const account = [vendor.bank_name, vendor.account_number, vendor.account_holder].filter(Boolean).join(' ');
        return <article key={vendor.id}>
          <div className={styles.vendorHead}><h3>{vendor.name}</h3><span className={styles.tag}>{vendorCategories[vendor.category]}</span>{!vendor.active && <span className={styles.closedTag}>거래 종료</span>}</div>
          <dl>
            {vendor.contact_name && <div><dt>담당자</dt><dd>{vendor.contact_name}</dd></div>}
            {vendor.phone && <div><dt>연락처</dt><dd><a href={`tel:${vendor.phone.replace(/[^\d+]/g, '')}`}>{vendor.phone}</a></dd></div>}
            {vendor.email && <div><dt>이메일</dt><dd><a href={`mailto:${vendor.email}`}>{vendor.email}</a></dd></div>}
            {vendor.address && <div><dt>주소</dt><dd>{vendor.address}</dd></div>}
            {vendor.business_number && <div><dt>사업자등록번호</dt><dd>{formatBusinessNumber(vendor.business_number)}</dd></div>}
            {account && <div><dt>입금 계좌</dt><dd>{account} {vendor.account_number && <CopyButton text={account} label="계좌 복사" />}</dd></div>}
            {vendor.memo && <div><dt>메모</dt><dd className={styles.vendorMemo}>{vendor.memo}</dd></div>}
          </dl>
          <details><summary>수정·삭제</summary><VendorForm vendor={vendor} /><DeleteVendor id={vendor.id} name={vendor.name} /></details>
        </article>;
      })}</div>
    </section>
  </main>;
}
