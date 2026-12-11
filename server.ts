import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const RECORDS_FILE = path.join(DATA_DIR, 'water_records.json');
const CONFIG_FILE = path.join(DATA_DIR, 'site_config.json');
const INITIAL_CSV_PATH = path.resolve(__dirname, 'public/assets/aistudio/data_e269511a');

const ADMIN_USER = '5512018';
const ADMIN_PASS = '5512018';
const activeTokens = new Set<string>();

interface ServerWaterRecord {
  id: string;
  customerNo: string;
  fullName: string;
  address: string;
  meterNo: string;
  meterBrand: string;
  meterSize: string;
  prevReading: number;
  currReading: number;
  units: number;
  status: string;
  reportDate: string;
  billStatus: string;
  longitude: number | null;
  latitude: number | null;
  day?: number;
  month?: number;
  yearBE?: number;
  subdistrict?: string;
  district?: string;
}

interface ServerSiteConfig {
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

const DEFAULT_CONFIG: ServerSiteConfig = {
  siteTitle: 'บิลแคร์ · น้ำสูงประปาตรวจสอบทันใจ',
  siteSubtitle: 'การประปาส่วนภูมิภาคสาขาขาณุวรลักษบุรี',
  splashTitle: 'บิลแคร์ ขาณุวรลักษบุรี · น้ำสูงประปาตรวจสอบทันใจ',
  splashDescription:
    'Interactive GIS Dashboard เชื่อมโยงข้อมูลจาก AppSheet และ Google Sheets แบบเรียลไทม์ พร้อมแผนที่พิกัดมาตรวัดน้ำ รายงานวิเคราะห์รายเดือน และระบบจัดการสำหรับเจ้าหน้าที่',
  splashImageUrl: '/assets/aistudio/__________________________83007f1f.png',
  emblemImageUrl: '/src/assets/images/pwa_water_emblem_1796969713547.jpg',
  primaryColor: '#0B63CE',
  accentColor: '#0EA5E9',
  defaultTheme: 'light',
  showChartsSection: true,
  showTablesSection: true,
  sheetId: '',
  sheetTabName: 'Sheet1',
  publishedCsvUrl: '',
  appsScriptUrl: '',
  autoSyncSeconds: 30,
  lastSyncAt: null,
};

function parseCsvLine(line: string): string[] {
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

function parseThaiDate(dateStr: string): { day: number; month: number; yearBE: number } {
  const cleaned = (dateStr || '').trim();
  const parts = cleaned.split(/[\/\-]/);
  if (parts.length >= 3) {
    const day = parseInt(parts[0], 10) || 1;
    const month = parseInt(parts[1], 10) || 1;
    let yearBE = parseInt(parts[2], 10) || 2569;
    if (yearBE < 2400) {
      yearBE += 543;
    }
    return { day, month, yearBE };
  }
  return { day: 1, month: 1, yearBE: 2569 };
}

function extractThaiArea(address: string): { subdistrict: string; district: string } {
  const text = (address || '').trim();
  const subMatch = text.match(/ต\.([^\sอจ\d]+(?:\s[^\sอจ\d]+)?)/);
  const distMatch = text.match(/อ\.([^\sจ\d]+)/);
  return {
    subdistrict: subMatch ? `ต.${subMatch[1].trim()}` : 'ไม่ระบุตำบล',
    district: distMatch ? `อ.${distMatch[1].trim()}` : 'ไม่ระบุอำเภอ',
  };
}

function normalizeStatus(raw: string): string {
  const trimmed = (raw || '').trim();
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

function parseCoord(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const str = String(val).trim();
  if (!str || str === '#N/A' || str.toLowerCase() === 'null') return null;
  const num = Number(str);
  return Number.isFinite(num) ? num : null;
}

function enrichRecord(rec: ServerWaterRecord): ServerWaterRecord {
  const d = parseThaiDate(rec.reportDate);
  const a = extractThaiArea(rec.address);
  return {
    ...rec,
    status: normalizeStatus(rec.status),
    day: d.day,
    month: d.month,
    yearBE: d.yearBE,
    subdistrict: a.subdistrict,
    district: a.district,
  };
}

function parseCsvContent(csvText: string): ServerWaterRecord[] {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const records: ServerWaterRecord[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 11) continue;
    const customerNo = cols[0] || '';
    const fullName = cols[1] || '';
    if (!customerNo && !fullName) continue;

    const record = enrichRecord({
      id: `rec-${i}-${customerNo}`,
      customerNo,
      fullName,
      address: cols[2] || '',
      meterNo: cols[3] || '',
      meterBrand: cols[4] || '',
      meterSize: cols[5] || '',
      prevReading: Number(cols[6]) || 0,
      currReading: Number(cols[7]) || 0,
      units: Number(cols[8]) || 0,
      status: cols[9] || 'การใช้น้ำสูงผิดปกติ ขั้นที่ 1',
      reportDate: cols[10] || '',
      billStatus: cols[11] || '',
      longitude: parseCoord(cols[12]),
      latitude: parseCoord(cols[13]),
    });
    records.push(record);
  }
  return records;
}

function ensureDataFiles() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(CONFIG_FILE)) {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(DEFAULT_CONFIG, null, 2), 'utf8');
  }
  if (!fs.existsSync(RECORDS_FILE)) {
    let initialRecords: ServerWaterRecord[] = [];
    if (fs.existsSync(INITIAL_CSV_PATH)) {
      const csvRaw = fs.readFileSync(INITIAL_CSV_PATH, 'utf8');
      initialRecords = parseCsvContent(csvRaw);
    }
    fs.writeFileSync(RECORDS_FILE, JSON.stringify(initialRecords, null, 2), 'utf8');
  }
}

function readRecords(): ServerWaterRecord[] {
  ensureDataFiles();
  try {
    const raw = fs.readFileSync(RECORDS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(enrichRecord) : [];
  } catch {
    return [];
  }
}

function writeRecords(records: ServerWaterRecord[]) {
  ensureDataFiles();
  fs.writeFileSync(RECORDS_FILE, JSON.stringify(records.map(enrichRecord), null, 2), 'utf8');
}

function readConfig(): ServerSiteConfig {
  ensureDataFiles();
  try {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const merged = { ...DEFAULT_CONFIG, ...parsed };
    let changed = false;
    if (merged.splashImageUrl === '/src/assets/images/pwa_water_hero_splash_1796969713936.jpg') {
      merged.splashImageUrl = DEFAULT_CONFIG.splashImageUrl;
      merged.siteTitle = DEFAULT_CONFIG.siteTitle;
      merged.splashTitle = DEFAULT_CONFIG.splashTitle;
      merged.splashDescription = DEFAULT_CONFIG.splashDescription;
      changed = true;
    }
    if (
      merged.siteSubtitle === 'การประปาส่วนภูมิภาค · พื้นที่ อ.คลองขลุง และ อ.ขาณุวรลักษบุรี จ.กำแพงเพชร' ||
      merged.siteSubtitle === 'การประปาส่วนภูมิภาค สาขาขาณุวรลักษบุรี · พื้นที่ อ.คลองขลุง และ อ.ขาณุวรลักษบุรี จ.กำแพงเพชร'
    ) {
      merged.siteSubtitle = 'การประปาส่วนภูมิภาคสาขาขาณุวรลักษบุรี';
      changed = true;
    }
    if (changed) {
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(merged, null, 2), 'utf8');
    }
    return merged;
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function writeConfig(cfg: ServerSiteConfig) {
  ensureDataFiles();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
}

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token || !activeTokens.has(token)) {
    res.status(401).json({ error: 'กรุณาเข้าสู่ระบบ Admin ก่อนดำเนินการ' });
    return;
  }
  next();
}

async function pushToAppsScript(appsScriptUrl: string, payload: unknown): Promise<{ ok: boolean; detail?: string }> {
  if (!appsScriptUrl || !appsScriptUrl.startsWith('http')) {
    return { ok: false, detail: 'No Apps Script URL configured' };
  }
  try {
    const response = await fetch(appsScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const text = await response.text();
    return { ok: response.ok, detail: text.slice(0, 200) };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : 'Push failed' };
  }
}

async function startServer() {
  ensureDataFiles();
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/bootstrap', (_req, res) => {
    const records = readRecords();
    const config = readConfig();
    res.json({
      records,
      config,
      totalCount: records.length,
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body || {};
    if (String(username).trim() === ADMIN_USER && String(password).trim() === ADMIN_PASS) {
      const token = crypto.randomBytes(24).toString('hex');
      activeTokens.add(token);
      res.json({ ok: true, token, username: ADMIN_USER });
    } else {
      res.status(401).json({ ok: false, error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }
  });

  app.post('/api/admin/logout', (req, res) => {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (token) activeTokens.delete(token);
    res.json({ ok: true });
  });

  app.get('/api/admin/verify', (req, res) => {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    res.json({ authenticated: Boolean(token && activeTokens.has(token)) });
  });

  app.post('/api/records', requireAdmin, async (req, res) => {
    const body = req.body || {};
    const records = readRecords();
    const newRecord = enrichRecord({
      id: `rec-${Date.now()}-${String(body.customerNo || 'new')}`,
      customerNo: String(body.customerNo || '').trim(),
      fullName: String(body.fullName || '').trim(),
      address: String(body.address || '').trim(),
      meterNo: String(body.meterNo || '').trim(),
      meterBrand: String(body.meterBrand || '').trim(),
      meterSize: String(body.meterSize || '1/2"').trim(),
      prevReading: Number(body.prevReading) || 0,
      currReading: Number(body.currReading) || 0,
      units: Number(body.units) || Math.max(0, (Number(body.currReading) || 0) - (Number(body.prevReading) || 0)),
      status: String(body.status || 'การใช้น้ำสูงผิดปกติ ขั้นที่ 1'),
      reportDate: String(body.reportDate || '').trim(),
      billStatus: String(body.billStatus || 'ส่งใบแจ้งหนี้ให้ผู้ใช้น้ำแล้ว').trim(),
      longitude: parseCoord(body.longitude),
      latitude: parseCoord(body.latitude),
    });

    const updated = [newRecord, ...records];
    writeRecords(updated);

    const cfg = readConfig();
    let sheetPush: { ok: boolean; detail?: string } | null = null;
    if (cfg.appsScriptUrl) {
      sheetPush = await pushToAppsScript(cfg.appsScriptUrl, { action: 'upsert', record: newRecord });
    }

    res.json({ ok: true, record: newRecord, records: updated, sheetPush });
  });

  app.put('/api/records/:id', requireAdmin, async (req, res) => {
    const { id } = req.params;
    const body = req.body || {};
    const records = readRecords();
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'ไม่พบข้อมูลที่ต้องการแก้ไข' });
      return;
    }

    const existing = records[idx];
    const updatedRecord = enrichRecord({
      ...existing,
      customerNo: body.customerNo !== undefined ? String(body.customerNo).trim() : existing.customerNo,
      fullName: body.fullName !== undefined ? String(body.fullName).trim() : existing.fullName,
      address: body.address !== undefined ? String(body.address).trim() : existing.address,
      meterNo: body.meterNo !== undefined ? String(body.meterNo).trim() : existing.meterNo,
      meterBrand: body.meterBrand !== undefined ? String(body.meterBrand).trim() : existing.meterBrand,
      meterSize: body.meterSize !== undefined ? String(body.meterSize).trim() : existing.meterSize,
      prevReading: body.prevReading !== undefined ? Number(body.prevReading) || 0 : existing.prevReading,
      currReading: body.currReading !== undefined ? Number(body.currReading) || 0 : existing.currReading,
      units: body.units !== undefined ? Number(body.units) || 0 : existing.units,
      status: body.status !== undefined ? String(body.status) : existing.status,
      reportDate: body.reportDate !== undefined ? String(body.reportDate).trim() : existing.reportDate,
      billStatus: body.billStatus !== undefined ? String(body.billStatus).trim() : existing.billStatus,
      longitude: body.longitude !== undefined ? parseCoord(body.longitude) : existing.longitude,
      latitude: body.latitude !== undefined ? parseCoord(body.latitude) : existing.latitude,
    });

    records[idx] = updatedRecord;
    writeRecords(records);

    const cfg = readConfig();
    let sheetPush: { ok: boolean; detail?: string } | null = null;
    if (cfg.appsScriptUrl) {
      sheetPush = await pushToAppsScript(cfg.appsScriptUrl, { action: 'upsert', record: updatedRecord });
    }

    res.json({ ok: true, record: updatedRecord, records, sheetPush });
  });

  app.patch('/api/records/:id/notify-phn', async (req, res) => {
    const { id } = req.params;
    const records = readRecords();
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'ไม่พบข้อมูลที่ต้องการอัปเดต' });
      return;
    }

    const updatedRecord = enrichRecord({
      ...records[idx],
      status: 'ตรวจสอบแจ้ง ผชน.',
    });
    records[idx] = updatedRecord;
    writeRecords(records);

    const cfg = readConfig();
    let sheetPush: { ok: boolean; detail?: string } | null = null;
    if (cfg.appsScriptUrl) {
      sheetPush = await pushToAppsScript(cfg.appsScriptUrl, { action: 'upsert', record: updatedRecord });
    }

    res.json({ ok: true, record: updatedRecord, records, sheetPush });
  });

  app.delete('/api/records/:id', requireAdmin, async (req, res) => {
    const { id } = req.params;
    const records = readRecords();
    const target = records.find((r) => r.id === id);
    if (!target) {
      res.status(404).json({ error: 'ไม่พบข้อมูลที่ต้องการลบ' });
      return;
    }
    const remaining = records.filter((r) => r.id !== id);
    writeRecords(remaining);

    const cfg = readConfig();
    let sheetPush: { ok: boolean; detail?: string } | null = null;
    if (cfg.appsScriptUrl) {
      sheetPush = await pushToAppsScript(cfg.appsScriptUrl, {
        action: 'delete',
        customerNo: target.customerNo,
        reportDate: target.reportDate,
      });
    }

    res.json({ ok: true, records: remaining, sheetPush });
  });

  app.post('/api/records/bulk-import', requireAdmin, (req, res) => {
    const { csvText } = req.body || {};
    if (!csvText || typeof csvText !== 'string') {
      res.status(400).json({ error: 'กรุณาส่งข้อมูล CSV ที่ถูกต้อง' });
      return;
    }
    const parsed = parseCsvContent(csvText);
    if (parsed.length === 0) {
      res.status(400).json({ error: 'ไม่พบแถวข้อมูลในไฟล์ CSV' });
      return;
    }
    writeRecords(parsed);
    const cfg = readConfig();
    cfg.lastSyncAt = new Date().toISOString();
    writeConfig(cfg);
    res.json({ ok: true, count: parsed.length, records: parsed, config: cfg });
  });

  app.post('/api/records/reset-default', requireAdmin, (_req, res) => {
    if (!fs.existsSync(INITIAL_CSV_PATH)) {
      res.status(404).json({ error: 'ไม่พบไฟล์ข้อมูลตั้งต้น' });
      return;
    }
    const csvRaw = fs.readFileSync(INITIAL_CSV_PATH, 'utf8');
    const parsed = parseCsvContent(csvRaw);
    writeRecords(parsed);
    res.json({ ok: true, count: parsed.length, records: parsed });
  });

  app.put('/api/config', requireAdmin, (req, res) => {
    const current = readConfig();
    const incoming = req.body || {};
    const updated: ServerSiteConfig = {
      ...current,
      ...incoming,
      autoSyncSeconds: Number(incoming.autoSyncSeconds ?? current.autoSyncSeconds) || 0,
    };
    writeConfig(updated);
    res.json({ ok: true, config: updated });
  });

  app.post('/api/sheets/sync', async (req, res) => {
    const cfg = readConfig();
    const overrideAppsScriptUrl = req.body?.appsScriptUrl ? String(req.body.appsScriptUrl).trim() : cfg.appsScriptUrl;
    const overrideCsvUrl = req.body?.publishedCsvUrl ? String(req.body.publishedCsvUrl).trim() : cfg.publishedCsvUrl;
    const overrideSheetId = req.body?.sheetId ? String(req.body.sheetId).trim() : cfg.sheetId;
    const overrideTab = req.body?.sheetTabName ? String(req.body.sheetTabName).trim() : cfg.sheetTabName || 'Sheet1';

    try {
      let syncedRecords: ServerWaterRecord[] = [];
      let sourceUsed = '';

      if (overrideAppsScriptUrl && overrideAppsScriptUrl.startsWith('http')) {
        sourceUsed = 'Google Apps Script';
        const resp = await fetch(overrideAppsScriptUrl);
        if (!resp.ok) {
          throw new Error(`Apps Script HTTP ${resp.status}`);
        }
        const json = (await resp.json()) as { ok?: boolean; records?: ServerWaterRecord[]; error?: string };
        if (json.ok === false) {
          throw new Error(json.error || 'Apps Script error');
        }
        if (Array.isArray(json.records)) {
          syncedRecords = json.records.map((r, idx) =>
            enrichRecord({
              id: r.id || `gs-${idx + 1}-${r.customerNo}`,
              customerNo: String(r.customerNo || ''),
              fullName: String(r.fullName || ''),
              address: String(r.address || ''),
              meterNo: String(r.meterNo || ''),
              meterBrand: String(r.meterBrand || ''),
              meterSize: String(r.meterSize || ''),
              prevReading: Number(r.prevReading) || 0,
              currReading: Number(r.currReading) || 0,
              units: Number(r.units) || 0,
              status: String(r.status || ''),
              reportDate: String(r.reportDate || ''),
              billStatus: String(r.billStatus || ''),
              longitude: parseCoord(r.longitude),
              latitude: parseCoord(r.latitude),
            })
          );
        }
      } else {
        let csvFetchUrl = '';
        if (overrideCsvUrl && overrideCsvUrl.startsWith('http')) {
          csvFetchUrl = overrideCsvUrl;
          sourceUsed = 'Published Google Sheets CSV';
        } else if (overrideSheetId) {
          csvFetchUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(overrideSheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(overrideTab)}`;
          sourceUsed = 'Google Sheets Live CSV';
        }

        if (!csvFetchUrl) {
          // Local baseline refresh
          const localRecords = readRecords();
          res.json({
            ok: true,
            source: 'ชุดข้อมูลตั้งต้น (กรุณาตั้งค่า Google Sheet ID หรือ Apps Script URL ใน Admin เพื่อซิงค์คลาวด์)',
            count: localRecords.length,
            records: localRecords,
            config: cfg,
          });
          return;
        }

        const resp = await fetch(csvFetchUrl);
        if (!resp.ok) {
          throw new Error(`Google Sheets HTTP ${resp.status} (โปรดตรวจสอบว่าไฟล์เปิดสิทธิ์อ่านหรือเผยแพร่แล้ว)`);
        }
        const csvText = await resp.text();
        if (csvText.trim().startsWith('<!DOCTYPE') || csvText.trim().startsWith('<html')) {
          throw new Error('Google Sheets ส่งคืนหน้า HTML (กรุณาตั้งค่าแชร์ไฟล์เป็น "ทุกคนที่มีลิงก์สามารถดูได้" หรือใช้ Apps Script URL)');
        }
        syncedRecords = parseCsvContent(csvText);
      }

      if (syncedRecords.length > 0) {
        writeRecords(syncedRecords);
        cfg.lastSyncAt = new Date().toISOString();
        writeConfig(cfg);
        res.json({
          ok: true,
          source: sourceUsed,
          count: syncedRecords.length,
          records: syncedRecords,
          config: cfg,
        });
      } else {
        throw new Error('ไม่พบแถวข้อมูลจากแหล่งข้อมูลที่เชื่อมต่อ');
      }
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อ Google Sheets ได้',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
