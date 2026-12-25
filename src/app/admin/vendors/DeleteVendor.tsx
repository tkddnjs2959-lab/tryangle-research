'use client';
import ActionForm from '@/app/learning/ActionForm';
import ConfirmButton from '../ConfirmButton';
import { deleteVendor } from './actions';
import styles from '../admin.module.css';

export default function DeleteVendor({ id, name }: { id: string; name: string }) {
  return <ActionForm action={deleteVendor}>
    <input type="hidden" name="id" value={id} />
    <ConfirmButton className={styles.vendorDelete} message={`‘${name}’ 업체 정보를 삭제할까요? 삭제하면 되돌릴 수 없습니다.`}>업체 삭제</ConfirmButton>
  </ActionForm>;
}
