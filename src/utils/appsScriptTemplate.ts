export function generateAppsScriptCode(sheetTabName = 'Sheet1'): string {
  const safeTab = sheetTabName.replace(/'/g, "\\'");
  return `/**
 * ============================================================================
 * Google Apps Script สำหรับเชื่อมโยงข้อมูล AppSheet <-> Google Sheets <-> Web Dashboard
 * ระบบติดตามจุดใช้น้ำสูงผิดปกติ (PWA Water Monitor)
 * ============================================================================
 * วิธีติดตั้ง:
 * 1. เปิดไฟล์ Google Sheets ที่เชื่อมกับ AppSheet ของท่าน
 * 2. ไปที่เมนู ส่วนขยาย (Extensions) > Apps Script
 * 3. วางโค้ดนี้ทั้งหมดลงในไฟล์ Code.gs แล้วกดบันทึก (Ctrl+S)
 * 4. กด "ทำให้ใช้งานได้" (Deploy) > "การทำให้ใช้งานได้รายการใหม่" (New deployment)
 * 5. เลือกประเภทเป็น "เว็บแอป" (Web app)
 *    - ดำเนินการในฐานะ (Execute as): ฉัน (Me)
 *    - ผู้ที่มีสิทธิ์เข้าถึง (Who has access): ทุกคน (Anyone)
 * 6. คัดลอก Web App URL มาวางในหน้า Admin > เชื่อมต่อ Google Sheets
 * ============================================================================
 */

const SHEET_NAME = '${safeTab}';

const HEADERS = [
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
  'Latitude'
];

function getTargetSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.getSheets()[0];
  }
  return sheet;
}

/**
 * อ่านข้อมูลทั้งหมดจาก Google Sheets ส่งให้ Dashboard แบบ Real-time (GET)
 * รองรับตัวกรอง ?month=8&year=2569&status=...
 */
function doGet(e) {
  try {
    const sheet = getTargetSheet_();
    const values = sheet.getDataRange().getValues();
    if (values.length < 2) {
      return jsonResponse_({ ok: true, count: 0, records: [], updatedAt: new Date().toISOString() });
    }

    const headerRow = values[0].map(function (h) { return String(h).trim(); });
    const records = [];

    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      if (!row[0] && !row[1]) continue;

      var obj = {};
      for (var c = 0; c < headerRow.length; c++) {
        obj[headerRow[c]] = row[c];
      }

      var reportDateStr = formatDateCell_(obj['วันที่รายงาน']);
      var record = {
        id: 'gs-' + (i + 1) + '-' + String(obj['เลขที่ผู้ใช้น้ำ'] || '').trim(),
        customerNo: String(obj['เลขที่ผู้ใช้น้ำ'] || '').trim(),
        fullName: String(obj['ชื่อ-สกุล'] || '').trim(),
        address: String(obj['ที่อยู่'] || '').trim(),
        meterNo: String(obj['หมายเลขมาตร'] || '').trim(),
        meterBrand: String(obj['ยี่ห้อมาตร'] || '').trim(),
        meterSize: String(obj['ขนาดมาตร'] || '').trim(),
        prevReading: Number(obj['เลขอ่านครั้งก่อน']) || 0,
        currReading: Number(obj['เลขอ่านครั้งนี้']) || 0,
        units: Number(obj['หน่วยน้ำ']) || 0,
        status: String(obj['หมายเหตุ'] || '').trim(),
        reportDate: reportDateStr,
        billStatus: String(obj['สถานะส่งบิล'] || '').trim(),
        longitude: parseCoord_(obj['Longitude']),
        latitude: parseCoord_(obj['Latitude'])
      };

      records.push(record);
    }

    // Optional server-side filtering via query params
    var params = (e && e.parameter) ? e.parameter : {};
    var filtered = records.filter(function (r) {
      if (params.status && params.status !== 'ALL' && r.status !== params.status) return false;
      if (params.month && params.month !== 'ALL') {
        var parts = r.reportDate.split('/');
        if (parts.length >= 2 && Number(parts[1]) !== Number(params.month)) return false;
      }
      if (params.year && params.year !== 'ALL') {
        var partsY = r.reportDate.split('/');
        if (partsY.length >= 3 && Number(partsY[2]) !== Number(params.year)) return false;
      }
      return true;
    });

    return jsonResponse_({
      ok: true,
      sheetName: sheet.getName(),
      count: filtered.length,
      updatedAt: new Date().toISOString(),
      records: filtered
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  }
}

/**
 * รับคำสั่งแก้ไข / เพิ่ม / ลบ จากหน้า Admin ของ Dashboard (POST)
 * Payload JSON:
 *   { action: 'upsert', record: { ... } }
 *   { action: 'delete', customerNo: '...', reportDate: '...' }
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const payload = JSON.parse(e.postData.contents || '{}');
    const sheet = getTargetSheet_();
    const data = sheet.getDataRange().getValues();
    const headerRow = data.length > 0 ? data[0].map(function (h) { return String(h).trim(); }) : HEADERS;

    if (data.length === 0) {
      sheet.appendRow(HEADERS);
    }

    if (payload.action === 'upsert' && payload.record) {
      var rec = payload.record;
      var targetRowIdx = findRowIndex_(data, rec.customerNo, rec.reportDate);
      var rowValues = [
        rec.customerNo || '',
        rec.fullName || '',
        rec.address || '',
        rec.meterNo || '',
        rec.meterBrand || '',
        rec.meterSize || '1/2"',
        Number(rec.prevReading) || 0,
        Number(rec.currReading) || 0,
        Number(rec.units) || 0,
        rec.status || 'การใช้น้ำสูงผิดปกติ ขั้นที่ 1',
        rec.reportDate || '',
        rec.billStatus || 'ส่งใบแจ้งหนี้ให้ผู้ใช้น้ำแล้ว',
        rec.longitude !== null && rec.longitude !== undefined ? rec.longitude : '#N/A',
        rec.latitude !== null && rec.latitude !== undefined ? rec.latitude : '#N/A'
      ];

      if (targetRowIdx > 0) {
        sheet.getRange(targetRowIdx, 1, 1, rowValues.length).setValues([rowValues]);
        return jsonResponse_({ ok: true, action: 'updated', row: targetRowIdx });
      } else {
        sheet.appendRow(rowValues);
        return jsonResponse_({ ok: true, action: 'inserted', row: sheet.getLastRow() });
      }
    }

    if (payload.action === 'delete') {
      var delIdx = findRowIndex_(data, payload.customerNo, payload.reportDate);
      if (delIdx > 0) {
        sheet.deleteRow(delIdx);
        return jsonResponse_({ ok: true, action: 'deleted', row: delIdx });
      }
      return jsonResponse_({ ok: false, error: 'ไม่พบแถวข้อมูลที่ต้องการลบ' });
    }

    return jsonResponse_({ ok: false, error: 'Unsupported action' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}

function findRowIndex_(data, customerNo, reportDate) {
  var targetCust = String(customerNo || '').trim();
  var targetDate = String(reportDate || '').trim();
  for (var i = 1; i < data.length; i++) {
    var cust = String(data[i][0] || '').trim();
    var rDate = formatDateCell_(data[i][10]);
    if (cust === targetCust && (!targetDate || rDate === targetDate)) {
      return i + 1;
    }
  }
  return -1;
}

function formatDateCell_(val) {
  if (val instanceof Date) {
    var d = val.getDate();
    var m = val.getMonth() + 1;
    var y = val.getFullYear();
    if (y < 2400) y += 543;
    return d + '/' + m + '/' + y;
  }
  return String(val || '').trim();
}

function parseCoord_(val) {
  if (val === null || val === undefined || val === '' || String(val).trim() === '#N/A') {
    return null;
  }
  var num = Number(val);
  return isNaN(num) ? null : num;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
}
