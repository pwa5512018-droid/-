import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Check,
  Code2,
  Copy,
  Database,
  Download,
  Edit3,
  FileSpreadsheet,
  Lock,
  LogOut,
  MapPin,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { SiteConfig, STATUS_META, WATER_STATUSES, WaterRecord, WaterStatus } from '../types/water';
import { generateAppsScriptCode } from '../utils/appsScriptTemplate';

interface AdminPortalProps {
  records: WaterRecord[];
  config: SiteConfig;
  adminToken: string | null;
  theme: 'light' | 'dark';
  isSyncing?: boolean;
  initialEditingRecord: WaterRecord | null;
  initialPickedCoord: { lat: number; lng: number } | null;
  onLoginSuccess: (token: string) => void;
  onLogout: () => void;
  onRecordsUpdated: (records: WaterRecord[]) => void;
  onConfigUpdated: (config: SiteConfig) => void;
  onSyncSheets: (overrides?: Partial<SiteConfig>) => Promise<{ ok: boolean; message: string }>;
  onClearExternalDraft: () => void;
}

type AdminTab = 'records' | 'customize' | 'sheets' | 'appscript';

const EMPTY_FORM = {
  id: '',
  customerNo: '',
  fullName: '',
  address: '',
  meterNo: '',
  meterBrand: 'MTP',
  meterSize: '1/2"',
  prevReading: 0,
  currReading: 0,
  units: 0,
  status: 'การใช้น้ำสูงผิดปกติ ขั้นที่ 1' as WaterStatus | string,
  reportDate: '1/12/2569',
  billStatus: 'ส่งใบแจ้งหนี้ให้ผู้ใช้น้ำแล้ว',
  latitude: '' as string,
  longitude: '' as string,
};

export const AdminPortal: React.FC<AdminPortalProps> = ({
  records,
  config,
  adminToken,
  theme,
  isSyncing = false,
  initialEditingRecord,
  initialPickedCoord,
  onLoginSuccess,
  onLogout,
  onRecordsUpdated,
  onConfigUpdated,
  onSyncSheets,
  onClearExternalDraft,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('records');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [formState, setFormState] = useState(EMPTY_FORM);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const [siteDraft, setSiteDraft] = useState<SiteConfig>(config);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Embedded mini-map for coordinate picking in Admin form
  const miniMapRef = useRef<HTMLDivElement>(null);
  const miniMapInstanceRef = useRef<L.Map | null>(null);
  const miniMarkerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    setSiteDraft(config);
  }, [config]);

  useEffect(() => {
    if (initialEditingRecord) {
      setActiveTab('records');
      setFormState({
        id: initialEditingRecord.id,
        customerNo: initialEditingRecord.customerNo,
        fullName: initialEditingRecord.fullName,
        address: initialEditingRecord.address,
        meterNo: initialEditingRecord.meterNo,
        meterBrand: initialEditingRecord.meterBrand,
        meterSize: initialEditingRecord.meterSize,
        prevReading: initialEditingRecord.prevReading,
        currReading: initialEditingRecord.currReading,
        units: initialEditingRecord.units,
        status: initialEditingRecord.status,
        reportDate: initialEditingRecord.reportDate,
        billStatus: initialEditingRecord.billStatus,
        latitude: initialEditingRecord.latitude !== null ? String(initialEditingRecord.latitude) : '',
        longitude: initialEditingRecord.longitude !== null ? String(initialEditingRecord.longitude) : '',
      });
      setIsFormOpen(true);
      onClearExternalDraft();
    }
  }, [initialEditingRecord, onClearExternalDraft]);

  useEffect(() => {
    if (initialPickedCoord) {
      setActiveTab('records');
      setFormState((prev) => ({
        ...prev,
        latitude: String(initialPickedCoord.lat),
        longitude: String(initialPickedCoord.lng),
      }));
      setIsFormOpen(true);
      onClearExternalDraft();
    }
  }, [initialPickedCoord, onClearExternalDraft]);

  // Setup Mini-Map when form opens
  useEffect(() => {
    if (!adminToken || activeTab !== 'records' || !isFormOpen || !miniMapRef.current) {
      return;
    }

    if (miniMapInstanceRef.current) {
      miniMapInstanceRef.current.remove();
      miniMapInstanceRef.current = null;
    }

    const lat = parseFloat(formState.latitude) || 16.12;
    const lng = parseFloat(formState.longitude) || 99.76;

    const map = L.map(miniMapRef.current, {
      center: [lat, lng],
      zoom: formState.latitude && formState.longitude ? 15 : 11,
    });

    const tileUrl =
      theme === 'dark'
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';

    L.tileLayer(tileUrl, { attribution: '&copy; OpenStreetMap &copy; CARTO', maxZoom: 19 }).addTo(map);

    if (formState.latitude && formState.longitude) {
      miniMarkerRef.current = L.circleMarker([lat, lng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: '#0F52BA',
        fillOpacity: 1,
      }).addTo(map);
    }

    map.on('click', (e: L.LeafletMouseEvent) => {
      const clickedLat = Number(e.latlng.lat.toFixed(6));
      const clickedLng = Number(e.latlng.lng.toFixed(6));
      setFormState((prev) => ({
        ...prev,
        latitude: String(clickedLat),
        longitude: String(clickedLng),
      }));
      if (miniMarkerRef.current) {
        map.removeLayer(miniMarkerRef.current);
      }
      miniMarkerRef.current = L.circleMarker([clickedLat, clickedLng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: '#0F52BA',
        fillOpacity: 1,
      }).addTo(map);
    });

    miniMapInstanceRef.current = map;

    return () => {
      map.remove();
      miniMapInstanceRef.current = null;
      miniMarkerRef.current = null;
    };
  }, [adminToken, activeTab, isFormOpen, theme]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setLoginError(data.error || 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
        return;
      }
      onLoginSuccess(data.token);
      setPassword('');
    } catch {
      setLoginError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const notifiedCount = useMemo(
    () => records.filter((r) => r.status === 'ตรวจสอบแจ้ง ผชน.').length,
    [records]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.customerNo.toLowerCase().includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        r.address.toLowerCase().includes(q) ||
        r.meterNo.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, statusFilter]);

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setIsSaving(true);
    try {
      const isEdit = Boolean(formState.id);
      const endpoint = isEdit ? `/api/records/${encodeURIComponent(formState.id)}` : '/api/records';
      const method = isEdit ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          ...formState,
          latitude: formState.latitude.trim() ? Number(formState.latitude) : null,
          longitude: formState.longitude.trim() ? Number(formState.longitude) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'บันทึกข้อมูลไม่สำเร็จ');
      }
      onRecordsUpdated(data.records);
      setIsFormOpen(false);
      setFormState(EMPTY_FORM);
      const pushNote = data.sheetPush?.ok ? ' (และอัปเดตไปยัง Google Sheets แล้ว)' : '';
      showToast('success', `${isEdit ? 'แก้ไขข้อมูล' : 'เพิ่มข้อมูลใหม่'}เรียบร้อย${pushNote}`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteRecord = async (id: string) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/records/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ลบข้อมูลไม่สำเร็จ');
      onRecordsUpdated(data.records);
      setConfirmDeleteId(null);
      showToast('success', 'ลบรายการเรียบร้อยแล้ว');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'ลบข้อมูลไม่สำเร็จ');
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !adminToken) return;
    const text = await file.text();
    try {
      const res = await fetch('/api/records/bulk-import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ csvText: text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'นำเข้า CSV ไม่สำเร็จ');
      onRecordsUpdated(data.records);
      if (data.config) onConfigUpdated(data.config);
      showToast('success', `นำเข้าข้อมูลจำนวน ${data.count} รายการเรียบร้อย`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'นำเข้า CSV ไม่สำเร็จ');
    } finally {
      e.target.value = '';
    }
  };

  const handleResetBaseline = async () => {
    if (!adminToken) return;
    try {
      const res = await fetch('/api/records/reset-default', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'รีเซ็ตข้อมูลไม่สำเร็จ');
      onRecordsUpdated(data.records);
      setConfirmReset(false);
      showToast('success', `กู้คืนข้อมูลตั้งต้น ${data.count} รายการเรียบร้อย`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'รีเซ็ตข้อมูลไม่สำเร็จ');
    }
  };

  const handleSplashImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSiteDraft((prev) => ({ ...prev, splashImageUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveConfig = async (andSync = false) => {
    if (!adminToken) return;
    setIsSaving(true);
    try {
      const res = await fetch('/api/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(siteDraft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'บันทึกการตั้งค่าไม่สำเร็จ');
      onConfigUpdated(data.config);

      if (andSync) {
        const syncRes = await onSyncSheets(data.config);
        showToast(syncRes.ok ? 'success' : 'error', syncRes.message);
      } else {
        showToast('success', 'บันทึกการตั้งค่าเว็บไซต์เรียบร้อยแล้ว');
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'บันทึกการตั้งค่าไม่สำเร็จ');
    } finally {
      setIsSaving(false);
    }
  };

  const appsScriptCode = useMemo(
    () => generateAppsScriptCode(siteDraft.sheetTabName || 'Sheet1'),
    [siteDraft.sheetTabName]
  );

  const handleCopyAppsScript = () => {
    navigator.clipboard.writeText(appsScriptCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleDownloadAppsScript = () => {
    const blob = new Blob([appsScriptCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Code.gs';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Login Gate
  if (!adminToken) {
    return (
      <div className="max-w-md mx-auto my-10 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
        <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-sky-950/60 border border-blue-200 dark:border-sky-800 flex items-center justify-center mb-5">
          <Lock className="w-6 h-6 text-blue-700 dark:text-sky-400" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          เข้าสู่ระบบผู้ดูแลระบบ (Admin)
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          สำหรับเพิ่ม/แก้ไขข้อมูลผู้ใช้น้ำ ปรับแต่งหน้าเว็บ และตั้งค่า Google Sheets Real-time
        </p>

        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              ชื่อผู้ใช้ (User)
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="กรอกรหัสผู้ใช้"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              รหัสผ่าน (Password)
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="กรอกรหัสผ่าน"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          {loginError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300">
              {loginError}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoggingIn}
            className="w-full py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
          >
            {isLoggingIn ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ Admin'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Admin Top Header Bar */}
      <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            ศูนย์จัดการระบบและแก้ไขข้อมูล (Admin Control Panel)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            แก้ไขข้อมูลผู้ใช้น้ำ ตรวจสอบรายการ &quot;ตรวจสอบแจ้ง ผชน.&quot; ปรับแต่งหน้าเว็บ และซิงค์ Google Sheets / Apps Script
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => onSyncSheets()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-blue-200 dark:border-sky-800 bg-blue-50 dark:bg-sky-950/50 text-xs font-semibold text-[#0B63CE] dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-sky-900/60 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'กำลังซิงค์...' : 'ซิงค์ Google Sheets'}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>ออกจากระบบ Admin</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Admin Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl">
        <button
          type="button"
          onClick={() => setActiveTab('records')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'records'
              ? 'bg-blue-700 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>จัดการข้อมูลผู้ใช้น้ำ ({records.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('customize')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'customize'
              ? 'bg-blue-700 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Palette className="w-4 h-4" />
          <span>ปรับแต่งเว็บ &amp; ภาพก่อนเข้าเว็บ</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('sheets')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'sheets'
              ? 'bg-blue-700 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>เชื่อมต่อ Google Sheets / AppSheet</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('appscript')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'appscript'
              ? 'bg-blue-700 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Code2 className="w-4 h-4" />
          <span>โค้ด Google Apps Script (Code.gs)</span>
        </button>
      </div>

      {/* TAB 1: RECORDS CRUD */}
      {activeTab === 'records' && (
        <div className="space-y-4">
          {/* Action bar & Admin Status Filter */}
          <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหาเลขที่ผู้ใช้น้ำ, ชื่อ-สกุล, ที่อยู่..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFormState(EMPTY_FORM);
                    setIsFormOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B63CE] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>เพิ่มรายการใหม่</span>
                </button>

                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer">
                  <Upload className="w-4 h-4 text-sky-600" />
                  <span>นำเข้า CSV</span>
                  <input type="file" accept=".csv,text/csv" onChange={handleCsvUpload} className="hidden" />
                </label>

                {confirmReset ? (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs">
                    <span className="text-rose-700 dark:text-rose-200 font-medium">ยืนยันกู้คืน?</span>
                    <button
                      type="button"
                      onClick={handleResetBaseline}
                      className="px-2 py-1 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                    >
                      ยืนยัน
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-2 py-1 rounded bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>รีเซ็ตค่าเริ่มต้น</span>
                  </button>
                )}
              </div>
            </div>

            {/* Admin Status Filter (includes hidden "ตรวจสอบแจ้ง ผชน." view) */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  statusFilter === 'ALL'
                    ? 'bg-[#0B63CE] text-white'
                    : 'bg-slate-100 dark:bg-[#081426] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                ทั้งหมด ({records.length})
              </button>
              {WATER_STATUSES.map((st) => {
                const count = records.filter((r) => r.status === st).length;
                const active = statusFilter === st;
                const meta = STATUS_META[st];
                const isNotified = st === 'ตรวจสอบแจ้ง ผชน.';
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                        : isNotified
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                        : 'bg-slate-100 dark:bg-[#081426] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: meta.hex }}
                    />
                    <span>
                      {isNotified ? `ตรวจสอบแจ้ง ผชน. (ซ่อนจากหน้า User)` : meta.shortLabel} ({count})
                    </span>
                  </button>
                );
              })}
              {notifiedCount > 0 && statusFilter !== 'ตรวจสอบแจ้ง ผชน.' && (
                <span className="ml-auto text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  มี {notifiedCount} รายการที่ย้ายออกจากหน้า User มาเก็บไว้ใน Admin แล้ว
                </span>
              )}
            </div>
          </div>

          {/* Add / Edit Record Form with Mini-Map */}
          {isFormOpen && (
            <form
              onSubmit={handleSaveRecord}
              className="bg-white dark:bg-[#0D1E36] border border-blue-200 dark:border-sky-800 rounded-2xl p-5 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {formState.id ? 'แก้ไขข้อมูลจุดใช้น้ำ' : 'เพิ่มข้อมูลจุดใช้น้ำใหม่'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                >
                  ปิดหน้าต่าง
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold mb-1">เลขที่ผู้ใช้น้ำ *</label>
                    <input
                      type="text"
                      required
                      value={formState.customerNo}
                      onChange={(e) => setFormState({ ...formState, customerNo: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">ชื่อ-สกุล *</label>
                    <input
                      type="text"
                      required
                      value={formState.fullName}
                      onChange={(e) => setFormState({ ...formState, fullName: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">ที่อยู่ *</label>
                    <input
                      type="text"
                      required
                      value={formState.address}
                      onChange={(e) => setFormState({ ...formState, address: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">หมายเลขมาตร</label>
                    <input
                      type="text"
                      value={formState.meterNo}
                      onChange={(e) => setFormState({ ...formState, meterNo: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold mb-1">ยี่ห้อมาตร</label>
                      <input
                        type="text"
                        value={formState.meterBrand}
                        onChange={(e) => setFormState({ ...formState, meterBrand: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">ขนาดมาตร</label>
                      <input
                        type="text"
                        value={formState.meterSize}
                        onChange={(e) => setFormState({ ...formState, meterSize: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                    <div>
                      <label className="block text-xs font-semibold mb-1">เลขอ่านครั้งก่อน</label>
                      <input
                        type="number"
                        value={formState.prevReading}
                        onChange={(e) => {
                          const prev = Number(e.target.value) || 0;
                          setFormState((s) => ({
                            ...s,
                            prevReading: prev,
                            units: Math.max(0, s.currReading - prev),
                          }));
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">เลขอ่านครั้งนี้</label>
                      <input
                        type="number"
                        value={formState.currReading}
                        onChange={(e) => {
                          const curr = Number(e.target.value) || 0;
                          setFormState((s) => ({
                            ...s,
                            currReading: curr,
                            units: Math.max(0, curr - s.prevReading),
                          }));
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">หน่วยน้ำ (ลบ.ม.)</label>
                      <input
                        type="number"
                        value={formState.units}
                        onChange={(e) =>
                          setFormState({ ...formState, units: Number(e.target.value) || 0 })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm font-mono font-bold"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">สถานะการตรวจสอบ *</label>
                    <select
                      value={formState.status}
                      onChange={(e) => setFormState({ ...formState, status: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm"
                    >
                      {WATER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">วันที่รายงาน (ว/ด/พ.ศ.)</label>
                    <input
                      type="text"
                      value={formState.reportDate}
                      onChange={(e) => setFormState({ ...formState, reportDate: e.target.value })}
                      placeholder="เช่น 12/11/2569"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">สถานะส่งบิล</label>
                    <input
                      type="text"
                      value={formState.billStatus}
                      onChange={(e) => setFormState({ ...formState, billStatus: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm"
                    />
                  </div>
                </div>

                {/* Right: Mini-map Coordinate Picker */}
                <div className="lg:col-span-5 flex flex-col space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-blue-700 dark:text-sky-300">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-4 h-4" />
                      <span>คลิกบนแผนที่เพื่อกำหนด Latitude / Longitude</span>
                    </span>
                  </div>
                  <div
                    ref={miniMapRef}
                    className="w-full h-64 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 cursor-crosshair"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Latitude</label>
                      <input
                        type="text"
                        value={formState.latitude}
                        onChange={(e) => setFormState({ ...formState, latitude: e.target.value })}
                        placeholder="16.07125"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Longitude</label>
                      <input
                        type="text"
                        value={formState.longitude}
                        onChange={(e) => setFormState({ ...formState, longitude: e.target.value })}
                        placeholder="99.84527"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Records Table */}
          <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto max-h-[520px]">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50 dark:bg-[#081426] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 z-10">
                  <tr>
                    <th className="py-3 px-4">เลขที่ผู้ใช้น้ำ</th>
                    <th className="py-3 px-4">ชื่อ-สกุล / ที่อยู่</th>
                    <th className="py-3 px-4 text-right">หน่วยน้ำ</th>
                    <th className="py-3 px-4">วันที่รายงาน</th>
                    <th className="py-3 px-4">สถานะ</th>
                    <th className="py-3 px-4 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {filteredRecords.slice(0, 100).map((rec) => {
                    const meta =
                      STATUS_META[rec.status as WaterStatus] ||
                      STATUS_META['การใช้น้ำสูงผิดปกติ ขั้นที่ 1'];
                    return (
                      <tr key={rec.id} className="hover:bg-sky-50/40 dark:hover:bg-[#13294B]/40">
                        <td className="py-2.5 px-4 font-mono text-xs font-semibold text-blue-700 dark:text-sky-300 whitespace-nowrap">
                          {rec.customerNo}
                        </td>
                        <td className="py-2.5 px-4 max-w-[260px]">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {rec.fullName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {rec.address}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums">
                          {rec.units.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">
                          {rec.reportDate}
                        </td>
                        <td className="py-2.5 px-4 text-xs font-semibold whitespace-nowrap">
                          <span style={{ color: meta.hex }}>{rec.status}</span>
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {confirmDeleteId === rec.id ? (
                            <div className="inline-flex items-center gap-1.5 text-xs">
                              <button
                                type="button"
                                onClick={() => handleDeleteRecord(rec.id)}
                                className="px-2 py-1 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                              >
                                ยืนยันลบ
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                              >
                                ยกเลิก
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setFormState({
                                    id: rec.id,
                                    customerNo: rec.customerNo,
                                    fullName: rec.fullName,
                                    address: rec.address,
                                    meterNo: rec.meterNo,
                                    meterBrand: rec.meterBrand,
                                    meterSize: rec.meterSize,
                                    prevReading: rec.prevReading,
                                    currReading: rec.currReading,
                                    units: rec.units,
                                    status: rec.status,
                                    reportDate: rec.reportDate,
                                    billStatus: rec.billStatus,
                                    latitude: rec.latitude !== null ? String(rec.latitude) : '',
                                    longitude: rec.longitude !== null ? String(rec.longitude) : '',
                                  });
                                  setIsFormOpen(true);
                                }}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/60 cursor-pointer"
                                title="แก้ไขข้อมูล"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(rec.id)}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer"
                                title="ลบข้อมูล"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredRecords.length > 100 && (
              <div className="px-4 py-2.5 text-xs text-slate-500 border-t border-slate-100 dark:border-slate-800">
                แสดง 100 รายการแรก (จากทั้งหมด {filteredRecords.length} รายการ) — ใช้ช่องค้นหาเพื่อเจาะจงรายการ
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SITE & SPLASH CUSTOMIZER */}
      {activeTab === 'customize' && (
        <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold mb-1.5">ชื่อเว็บไซต์ / แถบด้านบน</label>
              <input
                type="text"
                value={siteDraft.siteTitle}
                onChange={(e) => setSiteDraft({ ...siteDraft, siteTitle: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">คำอธิบายหน่วยงาน (Subtitle)</label>
              <input
                type="text"
                value={siteDraft.siteSubtitle}
                onChange={(e) => setSiteDraft({ ...siteDraft, siteSubtitle: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">หัวข้อหน้าต้อนรับก่อนเข้าเว็บ (Splash Title)</label>
              <input
                type="text"
                value={siteDraft.splashTitle}
                onChange={(e) => setSiteDraft({ ...siteDraft, splashTitle: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1.5">สีหลัก (น้ำเงิน)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={siteDraft.primaryColor}
                    onChange={(e) => setSiteDraft({ ...siteDraft, primaryColor: e.target.value })}
                    className="w-10 h-10 rounded-lg border border-slate-200 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={siteDraft.primaryColor}
                    onChange={(e) => setSiteDraft({ ...siteDraft, primaryColor: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">สีรอง (ฟ้า)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={siteDraft.accentColor}
                    onChange={(e) => setSiteDraft({ ...siteDraft, accentColor: e.target.value })}
                    className="w-10 h-10 rounded-lg border border-slate-200 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={siteDraft.accentColor}
                    onChange={(e) => setSiteDraft({ ...siteDraft, accentColor: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-xs font-mono"
                  />
                </div>
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">คำอธิบายหน้าต้อนรับก่อนเข้าเว็บ</label>
              <textarea
                rows={3}
                value={siteDraft.splashDescription}
                onChange={(e) => setSiteDraft({ ...siteDraft, splashDescription: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm"
              />
            </div>

            {/* Splash Image Editor */}
            <div className="md:col-span-2 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold">ภาพที่แสดงก่อนเข้าเว็บ (Splash Image)</span>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>อัปโหลดภาพใหม่จากเครื่อง</span>
                    <input type="file" accept="image/*" onChange={handleSplashImageUpload} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setSiteDraft({
                        ...siteDraft,
                        splashImageUrl: '/assets/aistudio/__________________________83007f1f.png',
                      })
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                  >
                    ใช้ภาพมาตรฐาน
                  </button>
                </div>
              </div>
              <input
                type="text"
                value={siteDraft.splashImageUrl}
                onChange={(e) => setSiteDraft({ ...siteDraft, splashImageUrl: e.target.value })}
                placeholder="หรือวาง URL รูปภาพจาก Google Drive / เว็บไซต์"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1E36] text-xs font-mono"
              />
            </div>

            {/* Visibility toggles */}
            <div className="md:col-span-2 flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={siteDraft.showChartsSection}
                  onChange={(e) =>
                    setSiteDraft({ ...siteDraft, showChartsSection: e.target.checked })
                  }
                  className="w-4 h-4 accent-blue-600"
                />
                <span>แสดงส่วนกราฟไดอะแกรมวิเคราะห์</span>
              </label>
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={siteDraft.showTablesSection}
                  onChange={(e) =>
                    setSiteDraft({ ...siteDraft, showTablesSection: e.target.checked })
                  }
                  className="w-4 h-4 accent-blue-600"
                />
                <span>แสดงส่วนตารางข้อมูล</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSaveConfig(false)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>บันทึกการปรับแต่งหน้าเว็บ</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: GOOGLE SHEETS & APPSHEET SYNC */}
      {activeTab === 'sheets' && (
        <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              ตั้งค่าการเชื่อมโยงข้อมูล Google Sheets / AppSheet แบบ Real-time
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              รองรับทั้งการเชื่อมต่อผ่าน Google Apps Script Web App URL (อ่านและเขียนกลับ 2 ทาง) หรือ Google Sheet ID โดยตรง
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">
                Google Apps Script Web App URL (แนะนำสำหรับ Real-time อ่าน/เขียนกลับ AppSheet)
              </label>
              <input
                type="url"
                value={siteDraft.appsScriptUrl}
                onChange={(e) => setSiteDraft({ ...siteDraft, appsScriptUrl: e.target.value })}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">
                Google Sheet ID (จาก URL ของไฟล์ใน Google Drive)
              </label>
              <input
                type="text"
                value={siteDraft.sheetId}
                onChange={(e) => setSiteDraft({ ...siteDraft, sheetId: e.target.value })}
                placeholder="เช่น 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">ชื่อแผ่นงาน (Sheet Tab Name)</label>
              <input
                type="text"
                value={siteDraft.sheetTabName}
                onChange={(e) => setSiteDraft({ ...siteDraft, sheetTabName: e.target.value })}
                placeholder="Sheet1"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">
                หรือ Published CSV URL (กรณีเผยแพร่ชีตเป็น CSV)
              </label>
              <input
                type="url"
                value={siteDraft.publishedCsvUrl}
                onChange={(e) => setSiteDraft({ ...siteDraft, publishedCsvUrl: e.target.value })}
                placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">
                ความถี่อัปเดตอัตโนมัติ (Auto-Sync Real-time)
              </label>
              <select
                value={siteDraft.autoSyncSeconds}
                onChange={(e) =>
                  setSiteDraft({ ...siteDraft, autoSyncSeconds: Number(e.target.value) })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-sm"
              >
                <option value={0}>ปิดการซิงค์อัตโนมัติ (กดซิงค์เอง)</option>
                <option value={15}>ทุก 15 วินาที</option>
                <option value={30}>ทุก 30 วินาที</option>
                <option value={60}>ทุก 1 นาที</option>
                <option value={300}>ทุก 5 นาที</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {config.lastSyncAt
                ? `ซิงค์สำเร็จล่าสุด: ${new Date(config.lastSyncAt).toLocaleString('th-TH')}`
                : 'ยังไม่มีการซิงค์จากคลาวด์ (กำลังใช้ข้อมูลตั้งต้นที่แนบมา)'}
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveConfig(false)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>บันทึกค่า</span>
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveConfig(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${isSaving ? 'animate-spin' : ''}`} />
                <span>บันทึกและซิงค์ข้อมูลทันที</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: GOOGLE APPS SCRIPT CODE.GS */}
      {activeTab === 'appscript' && (
        <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                โค้ด Google Apps Script (Code.gs) สำหรับเชื่อมโยง Google Sheets &amp; AppSheet
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                รองรับทั้งการดึงข้อมูลแบบ Real-time (doGet) และการบันทึกแก้ไขจากหน้า Admin กลับไปยัง Google Sheets (doPost)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyAppsScript}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
              >
                {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedCode ? 'คัดลอกโค้ดแล้ว' : 'คัดลอกโค้ดทั้งหมด'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadAppsScript}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>ดาวน์โหลด Code.gs</span>
              </button>
            </div>
          </div>

          <pre className="p-4 rounded-xl bg-[#061121] text-sky-100 text-xs font-mono overflow-x-auto max-h-[460px] leading-relaxed border border-slate-800">
            <code>{appsScriptCode}</code>
          </pre>
        </div>
      )}
    </div>
  );
};
