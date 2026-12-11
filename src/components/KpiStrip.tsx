import React from 'react';
import { Droplets, Gauge, AlertTriangle, Waves } from 'lucide-react';
import { STATUS_META, WaterRecord, WaterStatus } from '../types/water';

const USER_VISIBLE_STATUSES: WaterStatus[] = [
  'การใช้น้ำสูงผิดปกติ ขั้นที่ 1',
  'การใช้น้ำสูงผิดปกติ ขั้นที่ 2',
  'น้ำสูงขั้นที่3ประปาตรวจสอบ',
];

interface KpiStripProps {
  records: WaterRecord[];
  activeStatus: string;
  onSelectStatus: (status: string) => void;
}

export const KpiStrip: React.FC<KpiStripProps> = ({
  records,
  activeStatus,
  onSelectStatus,
}) => {
  const totalCases = records.length;
  const totalUnits = records.reduce((acc, r) => acc + (r.units || 0), 0);
  const avgUnits = totalCases > 0 ? Math.round(totalUnits / totalCases) : 0;

  const iconForStatus = (st: WaterStatus) => {
    if (st === 'การใช้น้ำสูงผิดปกติ ขั้นที่ 1') return Droplets;
    if (st === 'การใช้น้ำสูงผิดปกติ ขั้นที่ 2') return Gauge;
    return AlertTriangle;
  };

  return (
    <section id="section-overview" className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Overall total card matching Image 1 style */}
        <button
          type="button"
          onClick={() => onSelectStatus('ALL')}
          className={`text-left rounded-2xl p-5 border transition-colors cursor-pointer bg-white dark:bg-[#0D1E36] ${
            activeStatus === 'ALL'
              ? 'border-[#0B63CE] dark:border-sky-400 ring-1 ring-[#0B63CE] dark:ring-sky-400'
              : 'border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-sky-700'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                จุดใช้น้ำสูงทั้งหมด
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {totalCases.toLocaleString()}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">ราย</span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#0B63CE] text-white flex items-center justify-center shrink-0">
              <Waves className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            รวม {totalUnits.toLocaleString()} ลบ.ม. · เฉลี่ย {avgUnits} น./ราย
          </div>
        </button>

        {/* 3 Active Status cards matching Image 1 */}
        {USER_VISIBLE_STATUSES.map((status) => {
          const meta = STATUS_META[status];
          const subset = records.filter((r) => r.status === status);
          const units = subset.reduce((acc, r) => acc + (r.units || 0), 0);
          const pct = totalCases > 0 ? Math.round((subset.length / totalCases) * 100) : 0;
          const isActive = activeStatus === status;
          const Icon = iconForStatus(status);

          return (
            <button
              key={status}
              type="button"
              onClick={() => onSelectStatus(isActive ? 'ALL' : status)}
              className={`text-left rounded-2xl p-5 border transition-colors cursor-pointer bg-white dark:bg-[#0D1E36] ${
                isActive
                  ? 'ring-2'
                  : 'border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-sky-700'
              }`}
              style={
                isActive
                  ? { borderColor: meta.hex, boxShadow: `0 0 0 1px ${meta.hex}` }
                  : undefined
              }
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate text-slate-700 dark:text-slate-200">
                    {status}
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {subset.length.toLocaleString()}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      ราย ({pct}%)
                    </span>
                  </div>
                </div>
                <div
                  className="w-11 h-11 rounded-xl text-white flex items-center justify-center shrink-0"
                  style={{ backgroundColor: meta.hex }}
                >
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div
                className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs font-medium tabular-nums truncate"
                style={{ color: meta.hex }}
              >
                {units.toLocaleString()} ลบ.ม. · {meta.shortLabel}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
