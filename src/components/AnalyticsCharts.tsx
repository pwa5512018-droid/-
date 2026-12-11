import React, { useMemo, useState } from 'react';
import { STATUS_META, THAI_MONTHS, WATER_STATUSES, WaterRecord } from '../types/water';

interface AnalyticsChartsProps {
  records: WaterRecord[];
  activeStatus: string;
  activeSubdistrict: string;
  onSelectStatus: (status: string) => void;
  onSelectSubdistrict: (sub: string) => void;
  onSelectMonth: (month: string, yearBE: string) => void;
}

export const AnalyticsCharts: React.FC<AnalyticsChartsProps> = ({
  records,
  activeStatus,
  activeSubdistrict,
  onSelectStatus,
  onSelectSubdistrict,
  onSelectMonth,
}) => {
  const [hoveredMonthKey, setHoveredMonthKey] = useState<string | null>(null);
  const [hoveredDonutStatus, setHoveredDonutStatus] = useState<string | null>(null);

  // 1. Monthly Stacked Bar Data
  const monthlySeries = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        month: number;
        yearBE: number;
        label: string;
        counts: Record<string, number>;
        total: number;
        units: number;
      }
    >();

    records.forEach((r) => {
      const m = r.month || 1;
      const y = r.yearBE || 2569;
      const key = `${y}-${String(m).padStart(2, '0')}`;
      if (!map.has(key)) {
        const mObj = THAI_MONTHS.find((item) => item.value === m);
        map.set(key, {
          key,
          month: m,
          yearBE: y,
          label: `${mObj?.short || m} ${String(y).slice(-2)}`,
          counts: {},
          total: 0,
          units: 0,
        });
      }
      const entry = map.get(key)!;
      entry.counts[r.status] = (entry.counts[r.status] || 0) + 1;
      entry.total += 1;
      entry.units += r.units || 0;
    });

    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [records]);

  const maxMonthlyTotal = useMemo(
    () => Math.max(1, ...monthlySeries.map((m) => m.total)),
    [monthlySeries]
  );

  // Use active statuses (stages 1-3) for User view unless notified records exist in input
  const displayStatuses = useMemo(() => {
    const hasNotified = records.some((r) => r.status === 'ตรวจสอบแจ้ง ผชน.');
    return hasNotified ? WATER_STATUSES : WATER_STATUSES.slice(0, 3);
  }, [records]);

  // 2. Status Donut Breakdown
  const statusBreakdown = useMemo(() => {
    const total = records.length || 1;
    let cumulative = 0;
    return displayStatuses.map((st) => {
      const subset = records.filter((r) => r.status === st);
      const count = subset.length;
      const units = subset.reduce((a, b) => a + (b.units || 0), 0);
      const ratio = count / total;
      const start = cumulative;
      cumulative += ratio;
      return {
        status: st,
        meta: STATUS_META[st],
        count,
        units,
        pct: records.length > 0 ? Math.round(ratio * 1000) / 10 : 0,
        start,
        ratio,
      };
    });
  }, [records, displayStatuses]);

  // 3. Sub-district Comparison
  const subdistrictSeries = useMemo(() => {
    const map = new Map<string, { name: string; count: number; units: number }>();
    records.forEach((r) => {
      const name = r.subdistrict || 'ไม่ระบุตำบล';
      if (!map.has(name)) {
        map.set(name, { name, count: 0, units: 0 });
      }
      const item = map.get(name)!;
      item.count += 1;
      item.units += r.units || 0;
    });
    return Array.from(map.values())
      .sort((a, b) => b.units - a.units)
      .slice(0, 8);
  }, [records]);

  const maxSubUnits = useMemo(
    () => Math.max(1, ...subdistrictSeries.map((s) => s.units)),
    [subdistrictSeries]
  );

  // 4. Meter Brand & Size Breakdown
  const brandSeries = useMemo(() => {
    const map = new Map<string, { brand: string; count: number; units: number }>();
    records.forEach((r) => {
      const brand = r.meterBrand || 'ไม่ระบุ';
      if (!map.has(brand)) {
        map.set(brand, { brand, count: 0, units: 0 });
      }
      const item = map.get(brand)!;
      item.count += 1;
      item.units += r.units || 0;
    });
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);
  }, [records]);

  const maxBrandCount = useMemo(
    () => Math.max(1, ...brandSeries.map((b) => b.count)),
    [brandSeries]
  );

  const donutRadius = 64;
  const donutCircumference = 2 * Math.PI * donutRadius;

  return (
    <section id="section-charts" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            กราฟไดอะแกรมวิเคราะห์ข้อมูลการใช้น้ำสูง
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            คลิกที่แท่งกราฟหรือส่วนของวงกลมเพื่อกรองข้อมูลบนแผนที่และตารางได้ทันที
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Chart 1: Monthly Stacked Bar Chart */}
        <div className="lg:col-span-7 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between shadow-xs break-inside-avoid">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                สถิติรายเดือนแยกตามระดับความผิดปกติ
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                จำนวนรายการที่ตรวจพบแต่ละเดือน (พ.ศ.)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              {displayStatuses.map((st) => (
                <div key={st} className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span
                    className="w-2.5 h-2.5 rounded-sm"
                    style={{ backgroundColor: STATUS_META[st].hex }}
                  />
                  <span>{STATUS_META[st].shortLabel}</span>
                </div>
              ))}
            </div>
          </div>

          {monthlySeries.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">
              ไม่มีข้อมูลรายเดือนตามเงื่อนไขที่เลือก
            </div>
          ) : (
            <div className="relative h-64 pt-6 flex items-end gap-3 sm:gap-5 px-2">
              {monthlySeries.map((m) => {
                const barHeightPct = (m.total / maxMonthlyTotal) * 100;
                const isHovered = hoveredMonthKey === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onMouseEnter={() => setHoveredMonthKey(m.key)}
                    onMouseLeave={() => setHoveredMonthKey(null)}
                    onClick={() => onSelectMonth(String(m.month), String(m.yearBE))}
                    className="flex-1 h-full flex flex-col items-center justify-end group cursor-pointer focus:outline-none"
                  >
                    <div className="text-xs font-mono font-bold tabular-nums text-slate-700 dark:text-slate-200 mb-1.5">
                      {m.total}
                    </div>
                    <div
                      className={`w-full max-w-[64px] rounded-t-lg overflow-hidden flex flex-col-reverse transition-transform duration-150 ${
                        isHovered ? 'scale-[1.03]' : ''
                      }`}
                      style={{ height: `${Math.max(10, barHeightPct * 0.78)}%` }}
                    >
                      {displayStatuses.map((st) => {
                        const val = m.counts[st] || 0;
                        if (val === 0) return null;
                        const segPct = (val / m.total) * 100;
                        return (
                          <div
                            key={st}
                            style={{
                              height: `${segPct}%`,
                              backgroundColor: STATUS_META[st].hex,
                            }}
                            title={`${st}: ${val} ราย`}
                          />
                        );
                      })}
                    </div>
                    <div className="mt-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 group-hover:text-[#0B63CE] dark:group-hover:text-sky-400">
                      {m.label}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-400">
                      {m.units.toLocaleString()} น.
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Chart 2: Donut Chart by Status */}
        <div className="lg:col-span-5 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between shadow-xs break-inside-avoid">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              สัดส่วนสถานะการตรวจสอบ
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              คลิกเพื่อสลับกรองตามระดับสถานะ
            </p>
          </div>

          <div className="my-4 flex flex-col sm:flex-row items-center gap-6">
            <div className="relative w-44 h-44 shrink-0">
              <svg viewBox="0 0 180 180" className="w-full h-full -rotate-90">
                <circle
                  cx="90"
                  cy="90"
                  r={donutRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="22"
                  className="text-slate-100 dark:text-slate-800"
                />
                {statusBreakdown.map((seg) => {
                  if (seg.count === 0) return null;
                  const dashLen = seg.ratio * donutCircumference;
                  const dashOffset = -seg.start * donutCircumference;
                  const isHighlighted =
                    hoveredDonutStatus === seg.status || activeStatus === seg.status;
                  return (
                    <circle
                      key={seg.status}
                      cx="90"
                      cy="90"
                      r={donutRadius}
                      fill="none"
                      stroke={seg.meta.hex}
                      strokeWidth={isHighlighted ? 26 : 22}
                      strokeDasharray={`${dashLen} ${donutCircumference}`}
                      strokeDashoffset={dashOffset}
                      className="transition-all duration-150 cursor-pointer"
                      onMouseEnter={() => setHoveredDonutStatus(seg.status)}
                      onMouseLeave={() => setHoveredDonutStatus(null)}
                      onClick={() =>
                        onSelectStatus(activeStatus === seg.status ? 'ALL' : seg.status)
                      }
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {records.length.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">รายการรวม</span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2.5">
              {statusBreakdown.map((seg) => {
                const isSelected = activeStatus === seg.status;
                return (
                  <button
                    key={seg.status}
                    type="button"
                    onMouseEnter={() => setHoveredDonutStatus(seg.status)}
                    onMouseLeave={() => setHoveredDonutStatus(null)}
                    onClick={() =>
                      onSelectStatus(isSelected ? 'ALL' : seg.status)
                    }
                    className={`w-full text-left px-3 py-2 rounded-xl border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'border-blue-500 dark:border-sky-400 bg-sky-50 dark:bg-sky-950/50'
                        : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-[#13294B]/40'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.meta.hex }}
                      />
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                        {seg.meta.shortLabel}
                      </span>
                    </div>
                    <div className="text-right shrink-0 font-mono text-xs tabular-nums">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {seg.count}
                      </span>
                      <span className="text-slate-400 ml-1.5">({seg.pct}%)</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Chart 3: Sub-district Horizontal Bar */}
        <div className="lg:col-span-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs break-inside-avoid">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              ปริมาณหน่วยน้ำรวมแยกตามตำบล (ลบ.ม.)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              คลิกชื่อตำบลเพื่อกรองดูจุดในพื้นที่
            </p>
          </div>
          <div className="space-y-3">
            {subdistrictSeries.map((sub) => {
              const pct = (sub.units / maxSubUnits) * 100;
              const isSelected = activeSubdistrict === sub.name;
              return (
                <button
                  key={sub.name}
                  type="button"
                  onClick={() =>
                    onSelectSubdistrict(isSelected ? 'ALL' : sub.name)
                  }
                  className="w-full text-left group cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span
                      className={`font-medium ${
                        isSelected
                          ? 'text-[#0B63CE] dark:text-sky-300 font-bold'
                          : 'text-slate-700 dark:text-slate-200 group-hover:text-[#0B63CE]'
                      }`}
                    >
                      {sub.name} ({sub.count} ราย)
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {sub.units.toLocaleString()} ลบ.ม.
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-[#081426] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${Math.max(4, pct)}%`,
                        background: isSelected
                          ? 'linear-gradient(90deg, #0B63CE, #38BDF8)'
                          : 'linear-gradient(90deg, #0B63CE, #0EA5E9)',
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Chart 4: Meter Brand Distribution */}
        <div className="lg:col-span-6 bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs break-inside-avoid">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              สถิติตามยี่ห้อมาตรวัดน้ำ (จำนวนรายการ &amp; หน่วยน้ำ)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              เปรียบเทียบยี่ห้อมาตรที่พบการใช้น้ำสูงผิดปกติ
            </p>
          </div>
          <div className="space-y-3">
            {brandSeries.map((b) => {
              const pct = (b.count / maxBrandCount) * 100;
              return (
                <div key={b.brand}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {b.brand}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      <strong className="text-slate-900 dark:text-white">{b.count}</strong> ราย ·{' '}
                      {b.units.toLocaleString()} ลบ.ม.
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-[#081426] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-500 dark:bg-sky-400"
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
