export const vendorCategories = {
  rent: '공간·임차료',
  marketing: '광고·마케팅',
  production: '촬영·제작',
  utilities: '관리·공과금',
  supplies: '소모품',
  other: '기타',
} as const;
export type VendorCategory = keyof typeof vendorCategories;

export type Vendor = {
  id: string;
  name: string;
  category: VendorCategory;
  contact_name: string;
  phone: string;
  email: string;
  address: string;
  business_number: string;
  bank_name: string;
  account_number: string;
  account_holder: string;
  memo: string;
  active: boolean;
};

export const formatBusinessNumber = (digits: string) => digits.replace(/^(\d{3})(\d{2})(\d{5})$/, '$1-$2-$3');
