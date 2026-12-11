import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  Image as ImageIcon,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { FilterState, STATUS_META, THAI_MONTHS, WaterRecord, WaterStatus } from '../types/water';

const USER_VISIBLE_STATUSES: WaterStatus[] = [
  'การใช้น้ำสูงผิดปกติ ขั้นที่ 1',
  'การใช้น้ำสูงผิดปกติ ขั้นที่ 2',
  'น้ำสูงขั้นที่3ประปาตรวจสอบ',
];

interface FilterToolbarProps {
  records: WaterRecord[];
  filters: FilterState;
  onChangeFilters: (next: FilterState) => void;
  onShowSplash: () => void;
  filteredCount: number;
}

export const FilterToolbar: React.FC<FilterToolbarProps> = ({
  records,
  filters,
  onChangeFilters,
  onShowSplash,
  filteredCount,
}) => {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [mobileExtraOpen, setMobileExtraOpen] = useState(false);
  const calendarRef = useRef<HTMLDivElement>(null);

  const availableYears = useMemo(() => {
    const set = new Set<number>();
    records.forEach((r) => {
      if (r.yearBE) set.add(r.yearBE);
    });
    const list = Array.from(set).sort((a, b) => b - a);
    return list.length > 0 ? list : [2569];
  }, [records]);

  const availableSubdistricts = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.subdistrict) set.add(r.subdistrict);
    });
    return Array.from(set).sort();
  }, [records]);

  const availableBrands = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.meterBrand) set.add(r.meterBrand);
    });
    return Array.from(set).sort();
  }, [records]);

  const reportCountByDay = useMemo(() => {
    const map = new Map<number, number>();
    const targetYear = filters.yearBE === 'ALL' ? availableYears[0] : Number(filters.yearBE);
    const targetMonth = filters.month === 'ALL' ? 8 : Number(filters.month);
    records.forEach((r) => {
      if (r.yearBE === targetYear && r.month === targetMonth && r.day) {
        map.set(r.day, (map.get(r.day) || 0) + 1);
      }
    });
    return map;
  }, [records, filters.yearBE, filters.month, availableYears]);

  const activeCalendarYear = filters.yearBE === 'ALL' ? availableYears[0] : Number(filters.yearBE);
  const activeCalendarMonth = filters.month === 'ALL' ? 8 : Number(filters.month);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
        setCalendarOpen(false);
      }
    };
    if (calendarOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [calendarOpen]);

  const daysInMonth = useMemo(() => {
    const gregYear = activeCalendarYear - 543;
    return new Date(gregYear, activeCalendarMonth, 0).getDate();
  }, [activeCalendarYear, activeCalendarMonth]);

  const firstWeekday = useMemo(() => {
    const gregYear = activeCalendarYear - 543;
    return new Date(gregYear, activeCalendarMonth - 1, 1).getDay();
  }, [activeCalendarYear, activeCalendarMonth]);

  const monthLabel =
    filters.month === 'ALL'
      ? 'ทุกเดือน'
      : THAI_MONTHS.find((m) => m.value === Number(filters.month))?.label || `เดือน ${filters.month}`;

  const dateSummaryText =
    filters.day !== 'ALL'
      ? `${filters.day} ${monthLabel} ${filters.yearBE === 'ALL' ? activeCalendarYear : filters.yearBE}`
      : `${monthLabel} ${filters.yearBE === 'ALL' ? 'ทุกปี' : `พ.ศ. ${filters.yearBE}`}`;

  const handleReset = () => {
    onChangeFilters({
      search: '',
      status: 'ALL',
      yearBE: 'ALL',
      month: 'ALL',
      day: 'ALL',
      subdistrict: 'ALL',
      meterBrand: 'ALL',
    });
  };

  const hasActiveFilter = Boolean(
    filters.search ||
      filters.status !== 'ALL' ||
      filters.yearBE !== 'ALL' ||
      filters.month !== 'ALL' ||
      filters.day !== 'ALL' ||
      filters.subdistrict !== 'ALL' ||
      filters.meterBrand !== 'ALL'
  );

  // Per-status counts respecting active search/date/subdistrict/brand filters
  const statusCounts = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const counts: Record<string, number> = { ALL: 0 };
    USER_VISIBLE_STATUSES.forEach((st) => {
      counts[st] = 0;
    });

    records.forEach((r) => {
      if (filters.yearBE !== 'ALL' && String(r.yearBE) !== filters.yearBE) return;
      if (filters.month !== 'ALL' && String(r.month) !== filters.month) return;
      if (filters.day !== 'ALL' && String(r.day) !== filters.day) return;
      if (filters.subdistrict !== 'ALL' && r.subdistrict !== filters.subdistrict) return;
      if (filters.meterBrand !== 'ALL' && r.meterBrand !== filters.meterBrand) return;
      if (q) {
        const hay = `${r.customerNo} ${r.fullName} ${r.address} ${r.meterNo} ${r.meterBrand} ${r.status}`.toLowerCase();
        if (!hay.includes(q)) return;
      }
      counts.ALL += 1;
      if (counts[r.status] !== undefined) {
        counts[r.status] += 1;
      }
    });

    return counts;
  }, [records, filters.search, filters.yearBE, filters.month, filters.day, filters.subdistrict, filters.meterBrand]);

  return (
    <section className="no-print bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 space-y-2.5 sm:space-y-3.5 shadow-xs">
      {/* Row 1: Compact Search + Calendar + Mobile Toggle + Desktop Dropdowns */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
            placeholder="ค้นหาชื่อ-สกุล, เลขที่ผู้ใช้น้ำ, ที่อยู่..."
            className="w-full pl-9 pr-7 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FBFF] dark:bg-[#081426] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B63CE]"
          />
          {filters.search && (
            <button
              type="button"
              onClick={() => onChangeFilters({ ...filters, search: '' })}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              aria-label="ล้างคำค้นหา"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Interactive Thai Calendar Filter */}
        <div className="relative" ref={calendarRef}>
          <button
            type="button"
            onClick={() => setCalendarOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border border-blue-200 dark:border-sky-800 bg-blue-50/80 dark:bg-sky-950/50 text-[#0B63CE] dark:text-sky-200 hover:bg-blue-100/80 dark:hover:bg-sky-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0B63CE] dark:text-sky-400" />
            <span>{dateSummaryText}</span>
          </button>

          {calendarOpen && (
            <div className="absolute right-0 sm:left-0 mt-2 w-[310px] sm:w-[330px] z-50 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1E36] shadow-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  เลือกปี พ.ศ. และเดือนที่รายงาน
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onChangeFilters({ ...filters, yearBE: 'ALL', month: 'ALL', day: 'ALL' });
                    setCalendarOpen(false);
                  }}
                  className="text-xs text-[#0B63CE] dark:text-sky-400 hover:underline cursor-pointer"
                >
                  แสดงทุกช่วงเวลา
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#081426] p-1.5 rounded-xl border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      yearBE: String(activeCalendarYear - 1),
                      day: 'ALL',
                    })
                  }
                  className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="ปีก่อนหน้า"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5">
                  {availableYears.map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() =>
                        onChangeFilters({
                          ...filters,
                          yearBE: String(yr),
                          day: 'ALL',
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums cursor-pointer ${
                        Number(filters.yearBE) === yr ||
                        (filters.yearBE === 'ALL' && yr === activeCalendarYear)
                          ? 'bg-[#0B63CE] text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      พ.ศ. {yr}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      yearBE: String(activeCalendarYear + 1),
                      day: 'ALL',
                    })
                  }
                  className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="ปีถัดไป"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {THAI_MONTHS.map((m) => {
                  const isSelected = filters.month !== 'ALL' && Number(filters.month) === m.value;
                  const countInMonth = records.filter(
                    (r) => r.yearBE === activeCalendarYear && r.month === m.value
                  ).length;
                  return (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() =>
                        onChangeFilters({
                          ...filters,
                          yearBE: String(activeCalendarYear),
                          month: String(m.value),
                          day: 'ALL',
                        })
                      }
                      className={`px-2 py-1.5 rounded-lg text-xs font-medium text-center transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#0B63CE] text-white'
                          : countInMonth > 0
                          ? 'bg-sky-50 dark:bg-sky-950/60 text-[#0B63CE] dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/60'
                          : 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div>{m.short}</div>
                      {countInMonth > 0 && (
                        <div className="text-[10px] opacity-80 tabular-nums">{countInMonth}</div>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    วันที่ในเดือน {THAI_MONTHS.find((m) => m.value === activeCalendarMonth)?.label}{' '}
                    {activeCalendarYear}
                  </span>
                  {filters.day !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => onChangeFilters({ ...filters, day: 'ALL' })}
                      className="text-xs text-[#0B63CE] dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      ทั้งเดือน
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-slate-400 mb-1">
                  {['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: firstWeekday }).map((_, i) => (
                    <div key={`empty-${i}`} />
                  ))}
                  {Array.from({ length: daysInMonth }).map((_, idx) => {
                    const dayNum = idx + 1;
                    const count = reportCountByDay.get(dayNum) || 0;
                    const isDaySelected =
                      filters.day !== 'ALL' &&
                      Number(filters.day) === dayNum &&
                      Number(filters.month) === activeCalendarMonth;
                    return (
                      <button
                        key={dayNum}
                        type="button"
                        onClick={() =>
                          onChangeFilters({
                            ...filters,
                            yearBE: String(activeCalendarYear),
                            month: String(activeCalendarMonth),
                            day: isDaySelected ? 'ALL' : String(dayNum),
                          })
                        }
                        className={`h-8 rounded-lg text-xs tabular-nums flex flex-col items-center justify-center transition-colors cursor-pointer ${
                          isDaySelected
                            ? 'bg-[#0B63CE] text-white font-semibold'
                            : count > 0
                            ? 'bg-sky-50 dark:bg-sky-950/60 text-[#0B63CE] dark:text-sky-200 font-semibold hover:bg-sky-100'
                            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{dayNum}</span>
                        {count > 0 && !isDaySelected && (
                          <span className="w-1 h-1 rounded-full bg-sky-500 -mt-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Mobile toggle for Subdistrict / Brand / Cover */}
        <button
          type="button"
          onClick={() => setMobileExtraOpen((v) => !v)}
          className={`md:hidden inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
            mobileExtraOpen || filters.subdistrict !== 'ALL' || filters.meterBrand !== 'ALL'
              ? 'border-[#0B63CE] bg-blue-50 text-[#0B63CE] dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-700'
              : 'border-slate-200 dark:border-slate-700 bg-[#F8FBFF] dark:bg-[#081426] text-slate-600 dark:text-slate-300'
          }`}
          aria-label="ตัวกรองพื้นที่และมาตร"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>พื้นที่/มาตร</span>
        </button>

        {/* Subdistrict & Meter Brand (always shown on md+, collapsible on mobile) */}
        <div
          className={`${
            mobileExtraOpen ? 'grid grid-cols-2 w-full' : 'hidden'
          } md:flex md:w-auto items-center gap-2`}
        >
          <select
            value={filters.subdistrict}
            onChange={(e) => onChangeFilters({ ...filters, subdistrict: e.target.value })}
            className="px-2.5 sm:px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FBFF] dark:bg-[#081426] text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B63CE] cursor-pointer"
            aria-label="กรองตามตำบล"
          >
            <option value="ALL">ทุกพื้นที่ตำบล</option>
            {availableSubdistricts.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={filters.meterBrand}
            onChange={(e) => onChangeFilters({ ...filters, meterBrand: e.target.value })}
            className="px-2.5 sm:px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FBFF] dark:bg-[#081426] text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B63CE] cursor-pointer"
            aria-label="กรองตามยี่ห้อมาตร"
          >
            <option value="ALL">ทุกยี่ห้อมาตร</option>
            {availableBrands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        {/* Cover button */}
        <button
          type="button"
          onClick={onShowSplash}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium border border-slate-200 dark:border-slate-700 bg-[#F8FBFF] dark:bg-[#081426] text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer ml-auto"
          title="ดูภาพหน้าปกต้อนรับก่อนเข้าเว็บ"
        >
          <ImageIcon className="w-4 h-4 text-[#0B63CE] dark:text-sky-400" />
          <span>หน้าปก</span>
        </button>
      </div>

      {/* Row 2: Active User Status Tabs (1-3) with per-item counts */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-1 p-1.5 sm:p-1 bg-[#F1F6FC] dark:bg-[#081426] rounded-xl w-full sm:w-auto">
          <button
            type="button"
            onClick={() => onChangeFilters({ ...filters, status: 'ALL' })}
            className={`flex items-center justify-between sm:justify-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              filters.status === 'ALL'
                ? 'bg-[#0B63CE] text-white shadow-sm'
                : 'bg-white/70 sm:bg-transparent dark:bg-[#0D1E36]/70 sm:dark:bg-transparent text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>ทั้งหมด</span>
            <span
              className={`font-mono text-[10px] sm:text-[11px] tabular-nums px-1.5 py-0.5 rounded-md ${
                filters.status === 'ALL'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200/75 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              {(statusCounts.ALL || 0).toLocaleString()}
            </span>
          </button>
          {USER_VISIBLE_STATUSES.map((status) => {
            const meta = STATUS_META[status];
            const active = filters.status === status;
            const count = statusCounts[status] || 0;
            return (
              <button
                key={status}
                type="button"
                onClick={() => onChangeFilters({ ...filters, status })}
                className={`flex items-center justify-between sm:justify-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#13294B] text-slate-900 dark:text-white shadow-sm ring-1 ring-blue-200 dark:ring-slate-700'
                    : 'bg-white/70 sm:bg-transparent dark:bg-[#0D1E36]/70 sm:dark:bg-transparent text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: meta.hex }}
                    aria-hidden="true"
                  />
                  <span className="sm:hidden truncate">{meta.shortLabel}</span>
                  <span className="hidden sm:inline">{status}</span>
                </span>
                <span
                  className={`font-mono text-[10px] sm:text-[11px] tabular-nums px-1.5 py-0.5 rounded-md shrink-0 ${
                    active
                      ? 'bg-blue-50 dark:bg-sky-900/60 text-[#0B63CE] dark:text-sky-200'
                      : 'bg-slate-200/75 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {count.toLocaleString()}
                </span>
              </button>
            );
          })}
        </div>

        <div
          className={`${
            hasActiveFilter ? 'flex' : 'hidden sm:flex'
          } items-center justify-between sm:justify-end gap-2.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 px-0.5`}
        >
          <span>
            พบ{' '}
            <strong className="text-[#0B63CE] dark:text-sky-300 tabular-nums">
              {filteredCount.toLocaleString()}
            </strong>{' '}
            รายการ
          </span>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 text-[#0B63CE] dark:text-sky-400 hover:underline font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>ล้างตัวกรอง</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
