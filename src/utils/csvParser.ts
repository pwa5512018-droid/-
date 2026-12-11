import { WaterRecord, WATER_STATUSES, WaterStatus } from '../types/water';

export function parseThaiDate(dateStr: string): {
  day: number;
  month: number;
  yearBE: number;
  sortKey: number;
} {
  const cleaned = (dateStr || '').trim();
  const parts = cleaned.split(/[\/\-]/);
  if (parts.length >= 3) {
    const day = parseInt(parts[0], 10) || 1;
    const month = parseInt(parts[1], 10) || 1;
    let yearBE = parseInt(parts[2], 10) || 2569;
    if (yearBE < 2400) {
      yearBE += 543;
    }
    return {
      day,
      month,
      yearBE,
      sortKey: yearBE * 10000 + month * 100 + day,
    };
  }
  return { day: 1, month: 1, yearBE: 2569, sortKey: 25690101 };
}

export function extractThaiArea(address: string): {
  subdistrict: string;
  district: string;
} {
  const text = (address || '').trim();
  const subMatch = text.match(/ต\.([^\sอจ\d]+(?:\s[^\sอจ\d]+)?)/);
  const distMatch = text.match(/อ\.([^\sจ\d]+)/);
  const subdistrict = subMatch ? `ต.${subMatch[1].trim()}` : 'ไม่ระบุตำบล';
  const district = distMatch ? `อ.${distMatch[1].trim()}` : 'ไม่ระบุอำเภอ';
  return { subdistrict, district };
}

export function normalizeStatus(raw: string): WaterStatus | string {
  const trimmed = (raw || '').trim();
  const exact = WATER_STATUSES.find((s) => s === trimmed);
  if (exact) return exact;
  if (trimmed.includes('ขั้นที่ 1') || trimmed.includes('ขั้นที่1')) {
    return 'การใช้น้ำสูงผิดปกติ ขั้นที่ 1';
  }
  if (trimmed.includes('ขั้นที่ 2') || trimmed.includes('ขั้นที่2')) {
    return 'การใช้น้ำสูงผิดปกติ ขั้นที่ 2';
  }
  if (trimmed.includes('ขั้นที่ 3') || trimmed.includes('ขั้นที่3') || trimmed.includes('ประปาตรวจสอบ')) {
    return 'น้ำสูงขั้นที่3ประปาตรวจสอบ';
  }
  if (trimmed.includes('ผชน')) {
    return 'ตรวจสอบแจ้ง ผชน.';
  }
  return trimmed || 'การใช้น้ำสูงผิดปกติ ขั้นที่ 1';
}

export function enrichRecord(raw: Omit<WaterRecord, 'day' | 'month' | 'yearBE' | 'subdistrict' | 'district'>): WaterRecord {
  const parsed = parseThaiDate(raw.reportDate);
  const area = extractThaiArea(raw.address);
  return {
    ...raw,
    status: normalizeStatus(raw.status),
    day: parsed.day,
    month: parsed.month,
    yearBE: parsed.yearBE,
    subdistrict: area.subdistrict,
    district: area.district,
  };
}

export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function exportRecordsToCsv(records: WaterRecord[]): string {
  const headers = [
    'เลขที่ผู้ใช้น้ำ',
    'ชื่อ-สกุล',
    'ที่อยู่',
    'หมายเลขมาตร',
    'ยี่ห้อมาตร',
    'ขนาดมาตร',
    'เลขอ่านครั้งก่อน',
    'เลขอ่านครั้งนี้',
    'หน่วยน้ำ',
    'หมายเหตุ',
    'วันที่รายงาน',
    'สถานะส่งบิล',
    'Longitude',
    'Latitude',
  ];

  const escapeCell = (val: string | number | null | undefined) => {
    const str = val === null || val === undefined ? '#N/A' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = records.map((r) =>
    [
      r.customerNo,
      r.fullName,
      r.address,
      r.meterNo,
      r.meterBrand,
      r.meterSize,
      r.prevReading,
      r.currReading,
      r.units,
      r.status,
      r.reportDate,
      r.billStatus,
      r.longitude,
      r.latitude,
    ]
      .map(escapeCell)
      .join(',')
  );

  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}
