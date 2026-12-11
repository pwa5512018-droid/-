import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, BarChart3, ArrowRight, Droplets, FileSpreadsheet, Printer } from 'lucide-react';
import { SiteConfig, FilterState, WaterRecord, STATUS_META, WaterStatus } from './types/water';
import { SplashScreen } from './components/SplashScreen';
import { TopBar, MainSectionId } from './components/TopBar';
import { FilterToolbar } from './components/FilterToolbar';
import { KpiStrip } from './components/KpiStrip';
import { InteractiveMap } from './components/InteractiveMap';
import { AnalyticsCharts } from './components/AnalyticsCharts';
import { DataTablesSection } from './components/DataTablesSection';
import { AdminPortal } from './components/AdminPortal';

const DEFAULT_FILTERS: FilterState = {
  search: '',
  status: 'ALL',
  yearBE: 'ALL',
  month: 'ALL',
  day: 'ALL',
  subdistrict: 'ALL',
  meterBrand: 'ALL',
};

export default function App() {
  const [records, setRecords] = useState<WaterRecord[]>([]);
  const [config, setConfig] = useState<SiteConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Track mobile viewport so mobile displays ONLY the Map view cleanly
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Start on Splash Screen ("ภาพแสดงก่อนเข้าให้เป็นภาพแรก")
  const [showSplash, setShowSplash] = useState(true);
  const [activeView, setActiveView] = useState<'dashboard' | 'admin'>('dashboard');
  // First page when entering the dashboard is "แผนที่จุดใช้น้ำ"
  const [activePage, setActivePage] = useState<MainSectionId>('map');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);

  // Admin state
  const [adminToken, setAdminToken] = useState<string | null>(() =>
    sessionStorage.getItem('pwa_admin_token')
  );
  const [adminDraftRecord, setAdminDraftRecord] = useState<WaterRecord | null>(null);

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const recordsSignatureRef = useRef<string>('');

  // Apply .dark class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Load initial dataset + config from Express backend
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        const res = await fetch('/api/bootstrap');
        if (!res.ok) throw new Error('โหลดข้อมูลไม่สำเร็จ');
        const data = await res.json();
        if (!active) return;
        const incoming = data.records || [];
        recordsSignatureRef.current = JSON.stringify(incoming);
        setRecords(incoming);
        setConfig(data.config);
        if (data.config?.defaultTheme === 'dark') {
          setTheme('dark');
        }
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลได้');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  // Verify persisted admin token if present
  useEffect(() => {
    if (!adminToken) return;
    fetch('/api/admin/verify', {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
      .then((r) => r.json())
      .then((d) => {
        if (!d.authenticated) {
          sessionStorage.removeItem('pwa_admin_token');
          setAdminToken(null);
        }
      })
      .catch(() => {});
  }, [adminToken]);

  const handleSyncSheets = useCallback(
    async (
      overrides?: Partial<SiteConfig>,
      silent = false
    ): Promise<{ ok: boolean; message: string }> => {
      if (!silent) setIsSyncing(true);
      try {
        const res = await fetch('/api/sheets/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(overrides || {}),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          const msg = data.error || 'การซิงค์ไม่สำเร็จ';
          if (!silent) {
            setSyncNotice(msg);
            setTimeout(() => setSyncNotice(null), 4000);
          }
          return { ok: false, message: msg };
        }
        // Update records ONLY if payload actually changed so map never unnecessarily re-renders
        if (Array.isArray(data.records)) {
          const nextSig = JSON.stringify(data.records);
          if (nextSig !== recordsSignatureRef.current) {
            recordsSignatureRef.current = nextSig;
            setRecords(data.records);
          }
        }
        if (data.config && !silent) {
          setConfig(data.config);
        }
        const okMsg = `ซิงค์สำเร็จ ${data.count} รายการ (${data.source})`;
        if (!silent) {
          setSyncNotice(okMsg);
          setTimeout(() => setSyncNotice(null), 4000);
        }
        return { ok: true, message: okMsg };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'เชื่อมต่อ Google Sheets ไม่สำเร็จ';
        if (!silent) {
          setSyncNotice(msg);
          setTimeout(() => setSyncNotice(null), 4000);
        }
        return { ok: false, message: msg };
      } finally {
        if (!silent) setIsSyncing(false);
      }
    },
    []
  );

  // Silent background AppSheet / Google Sheets real-time update without refreshing/jumping the map
  useEffect(() => {
    if (!config || !config.autoSyncSeconds || config.autoSyncSeconds <= 0) return;
    if (!config.appsScriptUrl && !config.publishedCsvUrl && !config.sheetId) return;

    const timer = setInterval(() => {
      handleSyncSheets(undefined, true);
    }, config.autoSyncSeconds * 1000);

    return () => clearInterval(timer);
  }, [config, handleSyncSheets]);

  // Mark record status to "ตรวจสอบแจ้ง ผชน." -> hides from public User view and moves to Admin only
  const handleMarkAsNotified = useCallback(async (rec: WaterRecord) => {
    const res = await fetch(`/api/records/${encodeURIComponent(rec.id)}/notify-phn`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      const errMsg = data.error || 'ไม่สามารถอัปเดตสถานะได้';
      setSyncNotice(errMsg);
      setTimeout(() => setSyncNotice(null), 4000);
      throw new Error(errMsg);
    }
    if (Array.isArray(data.records)) {
      recordsSignatureRef.current = JSON.stringify(data.records);
      setRecords(data.records);
    }
    setSelectedRecordId((curr) => (curr === rec.id ? null : curr));
    setSyncNotice(
      `บันทึกสถานะ "${rec.customerNo} · ${rec.fullName}" เป็น "ตรวจสอบแจ้ง ผชน." แล้ว (ย้ายไปแสดงเฉพาะในส่วน Admin)`
    );
    setTimeout(() => setSyncNotice(null), 5000);
  }, []);

  // User views strictly exclude records marked "ตรวจสอบแจ้ง ผชน."
  const userVisibleRecords = useMemo(
    () => records.filter((r) => r.status !== 'ตรวจสอบแจ้ง ผชน.'),
    [records]
  );

  const filteredRecords = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return userVisibleRecords.filter((r) => {
      if (filters.status !== 'ALL' && r.status !== filters.status) return false;
      if (filters.yearBE !== 'ALL' && String(r.yearBE) !== filters.yearBE) return false;
      if (filters.month !== 'ALL' && String(r.month) !== filters.month) return false;
      if (filters.day !== 'ALL' && String(r.day) !== filters.day) return false;
      if (filters.subdistrict !== 'ALL' && r.subdistrict !== filters.subdistrict) return false;
      if (filters.meterBrand !== 'ALL' && r.meterBrand !== filters.meterBrand) return false;
      if (q) {
        const hay = `${r.customerNo} ${r.fullName} ${r.address} ${r.meterNo} ${r.meterBrand} ${r.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [userVisibleRecords, filters]);

  // Top urgent records for Overview page highlight
  const topHighUsageRecords = useMemo(() => {
    return [...filteredRecords]
      .sort((a, b) => (b.units || 0) - (a.units || 0))
      .slice(0, 6);
  }, [filteredRecords]);

  const handleNavigateSection = (section: MainSectionId) => {
    setActiveView('dashboard');
    setShowSplash(false);
    setActivePage(isMobile ? 'map' : section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFocusOnMap = useCallback((rec: WaterRecord) => {
    setSelectedRecordId(rec.id);
    setActiveView('dashboard');
    setActivePage('map');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Enforce map-only view on mobile devices
  const currentUserPage: MainSectionId = isMobile ? 'map' : activePage;

  if (loading || !config) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F1F6FC] dark:bg-[#061121] text-slate-700 dark:text-slate-200">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#0B63CE] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium">กำลังโหลดข้อมูลระบบติดตามการใช้น้ำ...</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F1F6FC] dark:bg-[#061121] p-6">
        <div className="max-w-md bg-white dark:bg-[#0D1E36] border border-rose-200 dark:border-rose-800 rounded-2xl p-6 text-center space-y-3">
          <h2 className="text-base font-bold text-rose-600">เกิดข้อผิดพลาดในการโหลดข้อมูล</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">{loadError}</p>
        </div>
      </div>
    );
  }

  // Pre-entry Splash View ("ภาพแสดงก่อนเข้าให้เป็นภาพแรก")
  if (showSplash) {
    return (
      <SplashScreen
        config={config}
        records={userVisibleRecords}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onEnterDashboard={() => {
          setShowSplash(false);
          setActiveView('dashboard');
          setActivePage('map');
        }}
        onOpenAdmin={() => {
          setShowSplash(false);
          setActiveView('admin');
        }}
      />
    );
  }

  const pageTitleMap: Record<MainSectionId, string> = {
    map: 'แผนที่จุดใช้น้ำสูง (Leaflet GIS Map)',
    overview: 'ภาพรวมระบบติดตามจุดใช้น้ำสูงผิดปกติ',
    analytics: 'กราฟวิเคราะห์ & ตารางข้อมูล',
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F1F6FC] dark:bg-[#061121] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <div className="no-print">
        <TopBar
          config={config}
          activeView={activeView}
          activePage={currentUserPage}
          isAdminLoggedIn={Boolean(adminToken)}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          onNavigateSection={handleNavigateSection}
          onOpenAdmin={() => setActiveView('admin')}
          onReturnDashboard={() => setActiveView('dashboard')}
        />
      </div>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-3 sm:py-5 space-y-3 sm:space-y-5">
        {syncNotice && (
          <div className="no-print px-3.5 py-2.5 rounded-xl bg-blue-50 dark:bg-sky-950/60 border border-blue-200 dark:border-sky-800 text-xs font-semibold text-[#0B63CE] dark:text-sky-100 shadow-xs">
            {syncNotice}
          </div>
        )}

        {activeView === 'admin' ? (
          <AdminPortal
            records={records}
            config={config}
            adminToken={adminToken}
            theme={theme}
            isSyncing={isSyncing}
            initialEditingRecord={adminDraftRecord}
            initialPickedCoord={null}
            onLoginSuccess={(tok) => {
              sessionStorage.setItem('pwa_admin_token', tok);
              setAdminToken(tok);
            }}
            onLogout={() => {
              if (adminToken) {
                fetch('/api/admin/logout', {
                  method: 'POST',
                  headers: { Authorization: `Bearer ${adminToken}` },
                }).catch(() => {});
              }
              sessionStorage.removeItem('pwa_admin_token');
              setAdminToken(null);
            }}
            onRecordsUpdated={(updated) => {
              recordsSignatureRef.current = JSON.stringify(updated);
              setRecords(updated);
            }}
            onConfigUpdated={(updatedCfg) => setConfig(updatedCfg)}
            onSyncSheets={(overrides) => handleSyncSheets(overrides, false)}
            onClearExternalDraft={() => setAdminDraftRecord(null)}
          />
        ) : (
          <>
            {/* Organization & Current Page Header Strip (compact on mobile) */}
            <div className="no-print flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-base sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
                  {pageTitleMap[currentUserPage]}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  {config.siteSubtitle}
                </p>
              </div>
              <div className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {config.lastSyncAt
                  ? `อัปเดตข้อมูลล่าสุด ${new Date(config.lastSyncAt).toLocaleString('th-TH')}`
                  : `ข้อมูลแสดงผล ${userVisibleRecords.length.toLocaleString()} รายการ`}
              </div>
            </div>

            {/* Persistent Filter Toolbar across User pages */}
            <FilterToolbar
              records={userVisibleRecords}
              filters={filters}
              onChangeFilters={setFilters}
              onShowSplash={() => setShowSplash(true)}
              filteredCount={filteredRecords.length}
            />

            {/* PAGE 1 (DEFAULT & MOBILE ONLY): แผนที่จุดใช้น้ำ */}
            {currentUserPage === 'map' && (
              <InteractiveMap
                records={filteredRecords}
                theme={theme}
                selectedRecordId={selectedRecordId}
                onSelectRecord={(rec) => setSelectedRecordId(rec.id)}
                isAdminLoggedIn={Boolean(adminToken)}
                onEditRecordInAdmin={(rec) => {
                  setAdminDraftRecord(rec);
                  setActiveView('admin');
                }}
                onMarkAsNotified={handleMarkAsNotified}
              />
            )}

            {/* PAGE 2 (Desktop): ภาพรวม */}
            {currentUserPage === 'overview' && (
              <div className="space-y-5">
                <div className="rounded-2xl bg-gradient-to-r from-[#0B63CE] to-[#0EA5E9] p-5 sm:p-6 text-white shadow-sm flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                      <Droplets className="w-6 h-6 text-white" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-bold tracking-tight">
                        ระบบติดตามและตรวจสอบจุดใช้น้ำสูงผิดปกติ (บิลแคร์)
                      </h2>
                      <p className="text-xs sm:text-sm text-sky-100 mt-0.5">
                        แสดงข้อมูลที่อยู่ระหว่างติดตามตรวจสอบขั้นที่ 1–3 พร้อมส่งต่อแจ้ง ผชน. ได้ทันทีจากแผนที่
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleNavigateSection('map')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-[#0B63CE] font-semibold text-xs sm:text-sm hover:bg-sky-50 transition-colors cursor-pointer shadow-xs"
                    >
                      <MapPin className="w-4 h-4" />
                      <span>เปิดแผนที่จุดใช้น้ำ</span>
                    </button>
                    {(config.showChartsSection || config.showTablesSection) && (
                      <button
                        type="button"
                        onClick={() => handleNavigateSection('analytics')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
                      >
                        <BarChart3 className="w-4 h-4" />
                        <span>กราฟ &amp; ตารางข้อมูล</span>
                      </button>
                    )}
                  </div>
                </div>

                <KpiStrip
                  records={filteredRecords}
                  activeStatus={filters.status}
                  onSelectStatus={(status) => setFilters((f) => ({ ...f, status }))}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => handleNavigateSection('map')}
                    className="text-left p-5 rounded-2xl bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 hover:border-[#0B63CE] dark:hover:border-sky-500 transition-colors group cursor-pointer shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-sky-950/60 flex items-center justify-center text-[#0B63CE] dark:text-sky-400">
                        <MapPin className="w-5 h-5" />
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0B63CE] dark:group-hover:text-sky-400 transition-colors" />
                    </div>
                    <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                      เปิดหน้าแผนที่จุดใช้น้ำ (GIS Map)
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      แผนที่ LeafletJS แบบไฮบริด/ดาวเทียม/ถนน/ภูมิประเทศ พร้อมปรับสถานะ &quot;ตรวจสอบแจ้ง ผชน.&quot; จากหมุดแผนที่ได้ทันที
                    </p>
                  </button>

                  {(config.showChartsSection || config.showTablesSection) && (
                    <button
                      type="button"
                      onClick={() => handleNavigateSection('analytics')}
                      className="text-left p-5 rounded-2xl bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 hover:border-[#0B63CE] dark:hover:border-sky-500 transition-colors group cursor-pointer shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-blue-950/60 flex items-center justify-center text-[#0EA5E9] dark:text-sky-400">
                          <BarChart3 className="w-5 h-5" />
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0B63CE] dark:group-hover:text-sky-400 transition-colors" />
                      </div>
                      <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                        เปิดหน้ากราฟวิเคราะห์ &amp; ตารางข้อมูล
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        วิเคราะห์กราฟรายเดือน โดนัทสัดส่วน ตำบล ยี่ห้อมาตร พร้อมตารางเลือกหน้า 10/20/50/100 และส่งออก Excel / PDF
                      </p>
                    </button>
                  )}
                </div>

                <div className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        รายการใช้น้ำสูงเร่งด่วน (เรียงตามหน่วยน้ำสูงสุด)
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        คลิก &quot;ดูจุดแผนที่&quot; เพื่อเปิดพิกัดในหน้าแผนที่ทันที
                      </p>
                    </div>
                    {(config.showChartsSection || config.showTablesSection) && (
                      <button
                        type="button"
                        onClick={() => handleNavigateSection('analytics')}
                        className="text-xs font-semibold text-[#0B63CE] dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        ดูตารางทั้งหมด
                      </button>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {topHighUsageRecords.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                        ไม่พบข้อมูลตามเงื่อนไขตัวกรอง
                      </div>
                    ) : (
                      topHighUsageRecords.map((rec) => {
                        const meta =
                          STATUS_META[rec.status as WaterStatus] ||
                          STATUS_META['การใช้น้ำสูงผิดปกติ ขั้นที่ 1'];
                        return (
                          <div
                            key={rec.id}
                            className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-blue-50/40 dark:hover:bg-[#13294B]/40"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-mono font-bold text-[#0B63CE] dark:text-sky-300 tabular-nums">
                                  {rec.customerNo}
                                </span>
                                <span aria-hidden="true" className="text-slate-400">·</span>
                                <span className="font-semibold" style={{ color: meta.hex }}>
                                  {rec.status}
                                </span>
                                <span aria-hidden="true" className="text-slate-400">·</span>
                                <span className="font-mono text-slate-500 dark:text-slate-400">
                                  {rec.reportDate}
                                </span>
                              </div>
                              <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                                {rec.fullName}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {rec.address} · {rec.meterBrand} ({rec.meterSize})
                              </div>
                            </div>

                            <div className="flex items-center gap-4 shrink-0">
                              <div className="text-right">
                                <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                                  {rec.units.toLocaleString()}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  ลบ.ม.
                                </div>
                              </div>
                              {rec.latitude !== null && rec.longitude !== null && (
                                <button
                                  type="button"
                                  onClick={() => handleFocusOnMap(rec)}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 dark:bg-sky-950/60 text-[#0B63CE] dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-sky-900/60 text-xs font-semibold cursor-pointer"
                                >
                                  <MapPin className="w-3.5 h-3.5" />
                                  <span>ดูจุดแผนที่</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* PAGE 3 (Desktop): กราฟวิเคราะห์ & ตารางข้อมูล (Combined + Professional Print/Excel) */}
            {currentUserPage === 'analytics' &&
              (config.showChartsSection || config.showTablesSection) && (
                <div className="space-y-6">
                  {/* Print-Only Formal Executive Report Header for A4 PDF */}
                  <div className="print-only border-b-2 border-[#0B63CE] pb-3 mb-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="text-xs font-semibold text-[#0B63CE]">
                          {config.siteSubtitle}
                        </div>
                        <h1 className="text-lg font-bold text-slate-900">
                          รายงานวิเคราะห์และติดตามจุดใช้น้ำสูงผิดปกติ (บิลแคร์)
                        </h1>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          ตัวกรอง: สถานะ={filters.status === 'ALL' ? 'ทั้งหมด' : filters.status} ·
                          ตำบล={filters.subdistrict === 'ALL' ? 'ทั้งหมด' : filters.subdistrict} ·
                          ยี่ห้อมาตร={filters.meterBrand === 'ALL' ? 'ทั้งหมด' : filters.meterBrand}
                        </div>
                      </div>
                      <div className="text-right text-[11px] text-slate-600 tabular-nums">
                        <div>วันที่พิมพ์: {new Date().toLocaleString('th-TH')}</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          จำนวน {filteredRecords.length.toLocaleString()} รายการ · รวม{' '}
                          {filteredRecords
                            .reduce((acc, r) => acc + (r.units || 0), 0)
                            .toLocaleString()}{' '}
                          ลบ.ม.
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Screen Interactive Banner */}
                  <div className="no-print rounded-2xl bg-gradient-to-r from-[#0B63CE] to-[#0EA5E9] p-4 sm:p-5 text-white flex flex-wrap items-center justify-between gap-3 shadow-xs">
                    <div>
                      <h2 className="text-base sm:text-lg font-bold">
                        รายงานวิเคราะห์กราฟไดอะแกรมและตารางข้อมูลผู้ใช้น้ำสูง
                      </h2>
                      <p className="text-xs text-sky-100 mt-0.5 tabular-nums">
                        ข้อมูลตามตัวกรองปัจจุบัน {filteredRecords.length.toLocaleString()} รายการ · รวม{' '}
                        {filteredRecords.reduce((acc, r) => acc + (r.units || 0), 0).toLocaleString()} ลบ.ม.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#0B63CE] hover:bg-sky-50 text-xs font-semibold cursor-pointer shadow-xs"
                      >
                        <Printer className="w-4 h-4" />
                        <span>พิมพ์รายงาน / PDF</span>
                      </button>
                      {config.showTablesSection && (
                        <button
                          type="button"
                          onClick={() => {
                            const btn = document.getElementById('export-excel-trigger');
                            btn?.click();
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer shadow-xs"
                        >
                          <FileSpreadsheet className="w-4 h-4" />
                          <span>ส่งออก Excel</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {config.showChartsSection && (
                    <AnalyticsCharts
                      records={filteredRecords}
                      activeStatus={filters.status}
                      activeSubdistrict={filters.subdistrict}
                      onSelectStatus={(status) => setFilters((f) => ({ ...f, status }))}
                      onSelectSubdistrict={(subdistrict) =>
                        setFilters((f) => ({ ...f, subdistrict }))
                      }
                      onSelectMonth={(month, yearBE) =>
                        setFilters((f) => ({ ...f, month, yearBE, day: 'ALL' }))
                      }
                    />
                  )}

                  {config.showTablesSection && (
                    <DataTablesSection
                      records={filteredRecords}
                      onFocusOnMap={handleFocusOnMap}
                      isAdminLoggedIn={Boolean(adminToken)}
                      onEditInAdmin={(rec) => {
                        setAdminDraftRecord(rec);
                        setActiveView('admin');
                      }}
                    />
                  )}
                </div>
              )}
          </>
        )}
      </main>

      <footer className="no-print border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#091629] py-4 px-4 sm:px-6 mt-6">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>
            {config.siteTitle} · {config.siteSubtitle}
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setShowSplash(true)}
              className="hover:text-[#0B63CE] dark:hover:text-sky-400 cursor-pointer"
            >
              แสดงภาพหน้าต้อนรับ
            </button>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className="hover:text-[#0B63CE] dark:hover:text-sky-400 cursor-pointer"
            >
              ผู้ดูแลระบบ
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
