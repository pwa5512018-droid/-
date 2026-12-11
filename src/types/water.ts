export type WaterStatus =
  | 'การใช้น้ำสูงผิดปกติ ขั้นที่ 1'
  | 'การใช้น้ำสูงผิดปกติ ขั้นที่ 2'
  | 'น้ำสูงขั้นที่3ประปาตรวจสอบ'
  | 'ตรวจสอบแจ้ง ผชน.';

export const WATER_STATUSES: WaterStatus[] = [
  'การใช้น้ำสูงผิดปกติ ขั้นที่ 1',
  'การใช้น้ำสูงผิดปกติ ขั้นที่ 2',
  'น้ำสูงขั้นที่3ประปาตรวจสอบ',
  'ตรวจสอบแจ้ง ผชน.',
];

export interface WaterRecord {
  id: string;
  customerNo: string; // เลขที่ผู้ใช้น้ำ
  fullName: string; // ชื่อ-สกุล
  address: string; // ที่อยู่
  meterNo: string; // หมายเลขมาตร
  meterBrand: string; // ยี่ห้อมาตร
  meterSize: string; // ขนาดมาตร
  prevReading: number; // เลขอ่านครั้งก่อน
  currReading: number; // เลขอ่านครั้งนี้
  units: number; // หน่วยน้ำ
  status: WaterStatus | string; // หมายเหตุ / สถานะ
  reportDate: string; // วันที่รายงาน (e.g. 1/8/2569)
  billStatus: string; // สถานะส่งบิล
  longitude: number | null;
  latitude: number | null;
  // Derived fields for fast filtering
  day?: number;
  month?: number;
  yearBE?: number;
  subdistrict?: string;
  district?: string;
}

export interface SiteConfig {
  siteTitle: string;
  siteSubtitle: string;
  splashTitle: string;
  splashDescription: string;
  splashImageUrl: string;
  emblemImageUrl: string;
  primaryColor: string;
  accentColor: string;
  defaultTheme: 'light' | 'dark';
  showChartsSection: boolean;
  showTablesSection: boolean;
  sheetId: string;
  sheetTabName: string;
  publishedCsvUrl: string;
  appsScriptUrl: string;
  autoSyncSeconds: number;
  lastSyncAt: string | null;
}

export interface FilterState {
  search: string;
  status: string; // 'ALL' or WaterStatus
  yearBE: string; // 'ALL' or '2569'
  month: string; // 'ALL' or '1'..'12'
  day: string; // 'ALL' or '1'..'31'
  subdistrict: string; // 'ALL' or subdistrict name
  meterBrand: string; // 'ALL' or brand
}

export interface StatusMeta {
  label: WaterStatus;
  shortLabel: string;
  hex: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  priority: number;
}

export const STATUS_META: Record<WaterStatus, StatusMeta> = {
  'การใช้น้ำสูงผิดปกติ ขั้นที่ 1': {
    label: 'การใช้น้ำสูงผิดปกติ ขั้นที่ 1',
    shortLabel: 'ขั้นที่ 1',
    hex: '#0EA5E9',
    bgClass: 'bg-sky-50 dark:bg-sky-950/60',
    textClass: 'text-sky-700 dark:text-sky-300',
    borderClass: 'border-sky-200 dark:border-sky-800',
    priority: 1,
  },
  'การใช้น้ำสูงผิดปกติ ขั้นที่ 2': {
    label: 'การใช้น้ำสูงผิดปกติ ขั้นที่ 2',
    shortLabel: 'ขั้นที่ 2',
    hex: '#F59E0B',
    bgClass: 'bg-amber-50 dark:bg-amber-950/60',
    textClass: 'text-amber-700 dark:text-amber-300',
    borderClass: 'border-amber-200 dark:border-amber-800',
    priority: 2,
  },
  'น้ำสูงขั้นที่3ประปาตรวจสอบ': {
    label: 'น้ำสูงขั้นที่3ประปาตรวจสอบ',
    shortLabel: 'ขั้นที่ 3 ตรวจสอบ',
    hex: '#EF4444',
    bgClass: 'bg-rose-50 dark:bg-rose-950/60',
    textClass: 'text-rose-700 dark:text-rose-300',
    borderClass: 'border-rose-200 dark:border-rose-800',
    priority: 3,
  },
  'ตรวจสอบแจ้ง ผชน.': {
    label: 'ตรวจสอบแจ้ง ผชน.',
    shortLabel: 'แจ้ง ผชน.',
    hex: '#10B981',
    bgClass: 'bg-emerald-50 dark:bg-emerald-950/60',
    textClass: 'text-emerald-700 dark:text-emerald-300',
    borderClass: 'border-emerald-200 dark:border-emerald-800',
    priority: 4,
  },
};

export const THAI_MONTHS = [
  { value: 1, label: 'มกราคม', short: 'ม.ค.' },
  { value: 2, label: 'กุมภาพันธ์', short: 'ก.พ.' },
  { value: 3, label: 'มีนาคม', short: 'มี.ค.' },
  { value: 4, label: 'เมษายน', short: 'เม.ย.' },
  { value: 5, label: 'พฤษภาคม', short: 'พ.ค.' },
  { value: 6, label: 'มิถุนายน', short: 'มิ.ย.' },
  { value: 7, label: 'กรกฎาคม', short: 'ก.ค.' },
  { value: 8, label: 'สิงหาคม', short: 'ส.ค.' },
  { value: 9, label: 'กันยายน', short: 'ก.ย.' },
  { value: 10, label: 'ตุลาคม', short: 'ต.ค.' },
  { value: 11, label: 'พฤศจิกายน', short: 'พ.ย.' },
  { value: 12, label: 'ธันวาคม', short: 'ธ.ค.' },
];
