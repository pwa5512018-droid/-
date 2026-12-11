import { STATUS_META, THAI_MONTHS, WATER_STATUSES, WaterRecord, WaterStatus } from '../types/water';

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildProfessionalExcelHtml(records: WaterRecord[], subtitle = 'การประปาส่วนภูมิภาคสาขาขาณุวรลักษบุรี'): string {
  const totalCount = records.length;
  const totalUnits = records.reduce((acc, r) => acc + (r.units || 0), 0);
  const avgUnits = totalCount > 0 ? Math.round(totalUnits / totalCount) : 0;
  const displayStatuses = records.some((r) => r.status === 'ตรวจสอบแจ้ง ผชน.')
    ? WATER_STATUSES
    : WATER_STATUSES.slice(0, 3);

  // 1. Status Breakdown
  const statusRows = displayStatuses
    .map((st) => {
      const sub = records.filter((r) => r.status === st);
      const u = sub.reduce((a, b) => a + (b.units || 0), 0);
      const pct = totalCount > 0 ? ((sub.length / totalCount) * 100).toFixed(1) : '0.0';
      return `
      <tr>
        <td>${esc(st)}</td>
        <td style="text-align:right;">${sub.length}</td>
        <td style="text-align:right;">${pct}%</td>
        <td style="text-align:right;">${u}</td>
      </tr>`;
    })
    .join('');

  // 2. Monthly Breakdown
  const monthMap = new Map<string, { label: string; counts: Record<string, number>; total: number; units: number }>();
  records.forEach((r) => {
    const m = r.month || 1;
    const y = r.yearBE || 2569;
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (!monthMap.has(key)) {
      const mObj = THAI_MONTHS.find((item) => item.value === m);
      monthMap.set(key, {
        label: `${mObj?.label || m} ${y}`,
        counts: {},
        total: 0,
        units: 0,
      });
    }
    const entry = monthMap.get(key)!;
    entry.counts[r.status] = (entry.counts[r.status] || 0) + 1;
    entry.total += 1;
    entry.units += r.units || 0;
  });

  const monthlyRows = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, m]) => {
      const statusCols = displayStatuses
        .map((st) => `<td style="text-align:right;">${m.counts[st] || 0}</td>`)
        .join('');
      return `
      <tr>
        <td>${esc(m.label)}</td>
        ${statusCols}
        <td style="text-align:right;font-weight:bold;">${m.total}</td>
        <td style="text-align:right;font-weight:bold;">${m.units}</td>
      </tr>`;
    })
    .join('');

  // 3. Subdistrict Breakdown
  const subMap = new Map<string, { count: number; units: number }>();
  records.forEach((r) => {
    const name = r.subdistrict || 'ไม่ระบุตำบล';
    const cur = subMap.get(name) || { count: 0, units: 0 };
    cur.count += 1;
    cur.units += r.units || 0;
    subMap.set(name, cur);
  });
  const subdistrictRows = Array.from(subMap.entries())
    .sort(([, a], [, b]) => b.units - a.units)
    .map(
      ([name, s]) => `
      <tr>
        <td>${esc(name)}</td>
        <td style="text-align:right;">${s.count}</td>
        <td style="text-align:right;">${s.units}</td>
      </tr>`
    )
    .join('');

  // 4. Meter Brand & Size Summary
  const brandMap = new Map<string, { brand: string; size: string; count: number; units: number; maxUnits: number }>();
  records.forEach((r) => {
    const brand = r.meterBrand || 'ไม่ระบุ';
    const size = r.meterSize || '-';
    const k = `${brand}__${size}`;
    const cur = brandMap.get(k) || { brand, size, count: 0, units: 0, maxUnits: 0 };
    cur.count += 1;
    cur.units += r.units || 0;
    cur.maxUnits = Math.max(cur.maxUnits, r.units || 0);
    brandMap.set(k, cur);
  });
  const brandRows = Array.from(brandMap.values())
    .sort((a, b) => b.count - a.count)
    .map(
      (b) => `
      <tr>
        <td>${esc(b.brand)}</td>
        <td style="text-align:center;">${esc(b.size)}</td>
        <td style="text-align:right;">${b.count}</td>
        <td style="text-align:right;">${b.units}</td>
        <td style="text-align:right;">${b.maxUnits}</td>
      </tr>`
    )
    .join('');

  // 5. Full Detailed Table
  const detailRows = records
    .map(
      (r, idx) => `
      <tr style="background:${idx % 2 === 1 ? '#F8FBFF' : '#FFFFFF'};">
        <td style="text-align:center;">${idx + 1}</td>
        <td style="mso-number-format:'\\@';">${esc(r.customerNo)}</td>
        <td>${esc(r.fullName)}</td>
        <td>${esc(r.address)}</td>
        <td style="mso-number-format:'\\@';">${esc(r.meterNo)}</td>
        <td>${esc(r.meterBrand)}</td>
        <td style="text-align:center;">${esc(r.meterSize)}</td>
        <td style="text-align:right;">${r.prevReading}</td>
        <td style="text-align:right;">${r.currReading}</td>
        <td style="text-align:right;font-weight:bold;">${r.units}</td>
        <td>${esc(r.status)}</td>
        <td style="text-align:center;">${esc(r.reportDate)}</td>
        <td>${esc(r.billStatus)}</td>
        <td>${r.latitude ?? '#N/A'}</td>
        <td>${r.longitude ?? '#N/A'}</td>
      </tr>`
    )
    .join('');

  const exportedAt = new Date().toLocaleString('th-TH');

  return `
  <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
  <head>
    <meta charset="UTF-8" />
    <style>
      body { font-family: Tahoma, "Noto Sans Thai", sans-serif; font-size: 11pt; color: #0F172A; }
      table { border-collapse: collapse; margin-bottom: 18px; }
      th, td { border: 1px solid #CBD5E1; padding: 6px 8px; vertical-align: middle; }
      th { background-color: #0B63CE; color: #FFFFFF; font-weight: bold; text-align: center; }
      .sub-th { background-color: #E0F2FE; color: #0B63CE; font-weight: bold; }
      .section-title { font-size: 12pt; font-weight: bold; color: #0B63CE; margin: 14px 0 6px; }
    </style>
  </head>
  <body>
    <table>
      <tr>
        <td colspan="15" style="background:#0B63CE;color:#FFFFFF;font-size:14pt;font-weight:bold;padding:10px;">
          รายงานวิเคราะห์และข้อมูลจุดใช้น้ำสูงผิดปกติ — ${esc(subtitle)}
        </td>
      </tr>
      <tr>
        <td colspan="5" style="background:#F1F6FC;"><strong>วันที่ส่งออกรายงาน:</strong> ${esc(exportedAt)}</td>
        <td colspan="3" style="background:#F1F6FC;"><strong>จำนวนรายการทั้งหมด:</strong> ${totalCount} ราย</td>
        <td colspan="4" style="background:#F1F6FC;"><strong>ปริมาณหน่วยน้ำรวม:</strong> ${totalUnits} ลบ.ม.</td>
        <td colspan="3" style="background:#F1F6FC;"><strong>ค่าเฉลี่ย:</strong> ${avgUnits} ลบ.ม./ราย</td>
      </tr>
    </table>

    <div class="section-title">ส่วนที่ 1: สรุปผลกราฟวิเคราะห์แยกตามสถานะ</div>
    <table>
      <thead>
        <tr>
          <th>สถานะการตรวจสอบ</th>
          <th>จำนวน (ราย)</th>
          <th>สัดส่วน (%)</th>
          <th>หน่วยน้ำรวม (ลบ.ม.)</th>
        </tr>
      </thead>
      <tbody>${statusRows}</tbody>
    </table>

    <div class="section-title">ส่วนที่ 2: สรุปสถิติรายเดือนแยกตามระดับความผิดปกติ</div>
    <table>
      <thead>
        <tr>
          <th>เดือน / ปี พ.ศ.</th>
          ${displayStatuses.map((st) => `<th>${esc(STATUS_META[st as WaterStatus]?.shortLabel || st)}</th>`).join('')}
          <th>รวมทั้งหมด (ราย)</th>
          <th>หน่วยน้ำรวม (ลบ.ม.)</th>
        </tr>
      </thead>
      <tbody>${monthlyRows}</tbody>
    </table>

    <div class="section-title">ส่วนที่ 3: สรุปปริมาณหน่วยน้ำแยกตามพื้นที่ตำบล</div>
    <table>
      <thead>
        <tr>
          <th>พื้นที่ตำบล</th>
          <th>จำนวน (ราย)</th>
          <th>หน่วยน้ำรวม (ลบ.ม.)</th>
        </tr>
      </thead>
      <tbody>${subdistrictRows}</tbody>
    </table>

    <div class="section-title">ส่วนที่ 4: สรุปข้อมูลตามยี่ห้อและขนาดมาตรวัดน้ำ</div>
    <table>
      <thead>
        <tr>
          <th>ยี่ห้อมาตร</th>
          <th>ขนาดมาตร</th>
          <th>จำนวน (ราย)</th>
          <th>หน่วยน้ำรวม (ลบ.ม.)</th>
          <th>สูงสุด (ลบ.ม.)</th>
        </tr>
      </thead>
      <tbody>${brandRows}</tbody>
    </table>

    <div class="section-title">ส่วนที่ 5: ตารางรายละเอียดผู้ใช้น้ำสูงผิดปกติทั้งหมด (${totalCount} รายการ)</div>
    <table>
      <thead>
        <tr>
          <th>ลำดับ</th>
          <th>เลขที่ผู้ใช้น้ำ</th>
          <th>ชื่อ-สกุล</th>
          <th>ที่อยู่</th>
          <th>หมายเลขมาตร</th>
          <th>ยี่ห้อมาตร</th>
          <th>ขนาดมาตร</th>
          <th>เลขอ่านครั้งก่อน</th>
          <th>เลขอ่านครั้งนี้</th>
          <th>หน่วยน้ำ (ลบ.ม.)</th>
          <th>สถานะ</th>
          <th>วันที่รายงาน</th>
          <th>สถานะส่งบิล</th>
          <th>Latitude</th>
          <th>Longitude</th>
        </tr>
      </thead>
      <tbody>${detailRows}</tbody>
    </table>
  </body>
  </html>`;
}
