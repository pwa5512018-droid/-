import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  FileSpreadsheet,
  MapPin,
  Printer,
  Table as TableIcon,
  Edit3,
} from 'lucide-react';
import { STATUS_META, WATER_STATUSES, WaterRecord, WaterStatus } from '../types/water';
import { parseThaiDate } from '../utils/csvParser';
import { buildProfessionalExcelHtml } from '../utils/excelExport';

interface DataTablesSectionProps {
  records: WaterRecord[];
  onFocusOnMap: (record: WaterRecord) => void;
  isAdminLoggedIn: boolean;
  onEditInAdmin: (record: WaterRecord) => void;
}

type TableViewMode = 'detailed' | 'areaMatrix' | 'meterSummary';
type SortField = 'units' | 'reportDate' | 'fullName' | 'customerNo';
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

export const DataTablesSection: React.FC<DataTablesSectionProps> = ({
  records,
  onFocusOnMap,
  isAdminLoggedIn,
  onEditInAdmin,
}) => {
  const [tableMode, setTableMode] = useState<TableViewMode>('detailed');
  const [sortField, setSortField] = useState<SortField>('units');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(20);

  const sortedRecords = useMemo(() => {
    const copy = [...records];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'units') {
        cmp = a.units - b.units;
      } else if (sortField === 'reportDate') {
        cmp = parseThaiDate(a.reportDate).sortKey - parseThaiDate(b.reportDate).sortKey;
      } else if (sortField === 'fullName') {
        cmp = a.fullName.localeCompare(b.fullName, 'th');
      } else {
        cmp = a.customerNo.localeCompare(b.customerNo);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [records, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRecords.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRecords = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedRecords.slice(start, start + pageSize);
  }, [sortedRecords, safePage, pageSize]);

  // Pivot Matrix: Subdistrict × Statuses
  const areaMatrix = useMemo(() => {
    const map = new Map<
      string,
      {
        subdistrict: string;
        counts: Record<string, number>;
        totalCount: number;
        totalUnits: number;
      }
    >();
    records.forEach((r) => {
      const sub = r.subdistrict || 'ไม่ระบุตำบล';
      if (!map.has(sub)) {
        map.set(sub, { subdistrict: sub, counts: {}, totalCount: 0, totalUnits: 0 });
      }
      const row = map.get(sub)!;
      row.counts[r.status] = (row.counts[r.status] || 0) + 1;
      row.totalCount += 1;
      row.totalUnits += r.units || 0;
    });
    return Array.from(map.values()).sort((a, b) => b.totalCount - a.totalCount);
  }, [records]);

  // Meter Brand & Size Summary
  const meterSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        brand: string;
        size: string;
        count: number;
        totalUnits: number;
        maxUnits: number;
      }
    >();
    records.forEach((r) => {
      const brand = r.meterBrand || 'ไม่ระบุ';
      const size = r.meterSize || '-';
      const key = `${brand}__${size}`;
      if (!map.has(key)) {
        map.set(key, { brand, size, count: 0, totalUnits: 0, maxUnits: 0 });
      }
      const item = map.get(key)!;
      item.count += 1;
      item.totalUnits += r.units || 0;
      item.maxUnits = Math.max(item.maxUnits, r.units || 0);
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [records]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
    setPage(1);
  };

  // Export Unified Professional Excel (.xls Workbook with Analytics + Detailed Records)
  const handleExportExcel = () => {
    const html = buildProfessionalExcelHtml(
      sortedRecords,
      'การประปาส่วนภูมิภาคสาขาขาณุวรลักษบุรี'
    );
    const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `PWA_BillCare_Report_${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const visibleStatusesForMatrix = WATER_STATUSES.slice(0, 3);

  return (
    <section
      id="section-tables"
      className="bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs"
    >
      {/* Screen Interactive Header (hidden when printing so print uses clean A4 layout) */}
      <div className="no-print px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <TableIcon className="w-5 h-5 text-[#0B63CE] dark:text-sky-400" />
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              ตารางข้อมูลและสรุปรายงานในรูปแบบต่างๆ
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              สลับมุมมองตารางรายละเอียด ตารางเมทริกซ์รายตำบล สรุปยี่ห้อมาตร และส่งออก Excel / PDF
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#F1F6FC] dark:bg-[#081426] rounded-xl">
            <button
              type="button"
              onClick={() => setTableMode('detailed')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tableMode === 'detailed'
                  ? 'bg-[#0B63CE] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              ตารางรายการผู้ใช้น้ำ
            </button>
            <button
              type="button"
              onClick={() => setTableMode('areaMatrix')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tableMode === 'areaMatrix'
                  ? 'bg-[#0B63CE] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              ตารางเมทริกซ์รายพื้นที่
            </button>
            <button
              type="button"
              onClick={() => setTableMode('meterSummary')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tableMode === 'meterSummary'
                  ? 'bg-[#0B63CE] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              ตารางสรุปยี่ห้อ/ขนาดมาตร
            </button>
          </div>

          <button
            id="export-excel-trigger"
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>ส่งออก Excel</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#0B63CE] hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>พิมพ์ / PDF</span>
          </button>
        </div>
      </div>

      {/* Screen-only Interactive Tables (hidden during print, replaced below by full A4 print layout) */}
      <div className="no-print">
      {/* Table 1: Detailed Case Table */}
      {tableMode === 'detailed' && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F8FBFF] dark:bg-[#081426] text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('customerNo')}
                      className="inline-flex items-center gap-1 hover:text-[#0B63CE] cursor-pointer"
                    >
                      <span>เลขที่ผู้ใช้น้ำ</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('fullName')}
                      className="inline-flex items-center gap-1 hover:text-[#0B63CE] cursor-pointer"
                    >
                      <span>ชื่อ-สกุล / ที่อยู่</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">ยี่ห้อ / ขนาดมาตร</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">ครั้งก่อน → ครั้งนี้</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('units')}
                      className="inline-flex items-center gap-1 hover:text-[#0B63CE] cursor-pointer ml-auto"
                    >
                      <span>หน่วยน้ำ</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('reportDate')}
                      className="inline-flex items-center gap-1 hover:text-[#0B63CE] cursor-pointer"
                    >
                      <span>วันที่รายงาน</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                  <th className="no-print py-3 px-4 text-right whitespace-nowrap">จุดพิกัดบนแผนที่</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {pageRecords.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                      ไม่พบข้อมูลที่ตรงกับตัวกรอง
                    </td>
                  </tr>
                ) : (
                  pageRecords.map((rec) => {
                    const meta =
                      STATUS_META[rec.status as WaterStatus] ||
                      STATUS_META['การใช้น้ำสูงผิดปกติ ขั้นที่ 1'];
                    const hasCoords = rec.latitude !== null && rec.longitude !== null;
                    return (
                      <tr
                        key={rec.id}
                        className="hover:bg-sky-50/50 dark:hover:bg-[#13294B]/40 transition-colors"
                      >
                        <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[#0B63CE] dark:text-sky-300 tabular-nums whitespace-nowrap">
                          {rec.customerNo}
                        </td>
                        <td className="py-2.5 px-4 max-w-[300px]">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {rec.fullName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {rec.address}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          <div>{rec.meterBrand}</div>
                          <div className="text-slate-400 font-mono">
                            {rec.meterSize} · {rec.meterNo}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {rec.prevReading.toLocaleString()} → {rec.currReading.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                          {rec.units.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {rec.reportDate}
                        </td>
                        <td className="py-2.5 px-4 text-xs font-semibold whitespace-nowrap">
                          <span style={{ color: meta.hex }}>{rec.status}</span>
                        </td>
                        <td className="no-print py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {hasCoords ? (
                              <button
                                type="button"
                                onClick={() => onFocusOnMap(rec)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-[#0B63CE] dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-xs font-semibold transition-colors cursor-pointer"
                                title={`${rec.latitude}, ${rec.longitude}`}
                              >
                                <MapPin className="w-3.5 h-3.5" />
                                <span>ดูจุดแผนที่</span>
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">ไม่มีพิกัด</span>
                            )}
                            {isAdminLoggedIn && (
                              <button
                                type="button"
                                onClick={() => onEditInAdmin(rec)}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination with Page Size Selector (10, 20, 50, 100) matching Image 3 */}
          <div className="no-print px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-3">
              <span className="tabular-nums">
                หน้า {safePage} จาก {totalPages} (ทั้งหมด {sortedRecords.length.toLocaleString()} รายการ)
              </span>
              <div className="inline-flex items-center gap-1.5">
                <span className="text-slate-500 dark:text-slate-400">แสดงต่อหน้า:</span>
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#F1F6FC] dark:bg-[#081426] border border-slate-200 dark:border-slate-700">
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => {
                        setPageSize(size);
                        setPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
                        pageSize === size
                          ? 'bg-[#0B63CE] text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                ก่อนหน้า
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                ถัดไป
              </button>
            </div>
          </div>
        </>
      )}

      {/* Table 2: Area × Status Pivot Matrix */}
      {tableMode === 'areaMatrix' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F8FBFF] dark:bg-[#081426] text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4">พื้นที่ตำบล</th>
                {visibleStatusesForMatrix.map((st) => (
                  <th key={st} className="py-3 px-4 text-right whitespace-nowrap">
                    <span style={{ color: STATUS_META[st].hex }}>{STATUS_META[st].shortLabel}</span>
                  </th>
                ))}
                <th className="py-3 px-4 text-right whitespace-nowrap">รวมรายการ</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">รวมหน่วยน้ำ (ลบ.ม.)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {areaMatrix.map((row) => (
                <tr
                  key={row.subdistrict}
                  className="hover:bg-sky-50/40 dark:hover:bg-[#13294B]/40"
                >
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                    {row.subdistrict}
                  </td>
                  {visibleStatusesForMatrix.map((st) => (
                    <td
                      key={st}
                      className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200"
                    >
                      {(row.counts[st] || 0).toLocaleString()}
                    </td>
                  ))}
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#0B63CE] dark:text-sky-300">
                    {row.totalCount.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {row.totalUnits.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Table 3: Meter Brand & Size Analytics Table */}
      {tableMode === 'meterSummary' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F8FBFF] dark:bg-[#081426] text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4">ยี่ห้อมาตร</th>
                <th className="py-3 px-4">ขนาดมาตร</th>
                <th className="py-3 px-4 text-right">จำนวนเคส</th>
                <th className="py-3 px-4 text-right">หน่วยน้ำรวม (ลบ.ม.)</th>
                <th className="py-3 px-4 text-right">เฉลี่ยต่อเคส</th>
                <th className="py-3 px-4 text-right">สูงสุด (ลบ.ม.)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {meterSummary.map((row) => (
                <tr
                  key={`${row.brand}-${row.size}`}
                  className="hover:bg-sky-50/40 dark:hover:bg-[#13294B]/40"
                >
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                    {row.brand}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                    {row.size}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#0B63CE] dark:text-sky-300">
                    {row.count.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                    {row.totalUnits.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {Math.round(row.totalUnits / Math.max(1, row.count)).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                    {row.maxUnits.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </div>

      {/* Print-Only Professional Full Report Tables (Area Summary + Complete Detailed Table) */}
      <div className="print-only p-4 space-y-5">
        <div className="break-inside-avoid">
          <h3 className="text-sm font-bold text-[#0B63CE] mb-2 border-b border-blue-200 pb-1">
            ตารางสรุปข้อมูลแยกตามพื้นที่ตำบลและระดับสถานะ
          </h3>
          <table className="w-full text-left border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-[#0B63CE] text-white">
                <th className="py-1.5 px-2.5 border border-slate-300">พื้นที่ตำบล</th>
                {visibleStatusesForMatrix.map((st) => (
                  <th key={st} className="py-1.5 px-2.5 border border-slate-300 text-right">
                    {STATUS_META[st].shortLabel}
                  </th>
                ))}
                <th className="py-1.5 px-2.5 border border-slate-300 text-right">รวม (ราย)</th>
                <th className="py-1.5 px-2.5 border border-slate-300 text-right">หน่วยน้ำ (ลบ.ม.)</th>
              </tr>
            </thead>
            <tbody>
              {areaMatrix.map((row) => (
                <tr key={row.subdistrict}>
                  <td className="py-1 px-2.5 border border-slate-300 font-semibold">{row.subdistrict}</td>
                  {visibleStatusesForMatrix.map((st) => (
                    <td key={st} className="py-1 px-2.5 border border-slate-300 text-right tabular-nums">
                      {(row.counts[st] || 0).toLocaleString()}
                    </td>
                  ))}
                  <td className="py-1 px-2.5 border border-slate-300 text-right font-bold tabular-nums">
                    {row.totalCount.toLocaleString()}
                  </td>
                  <td className="py-1 px-2.5 border border-slate-300 text-right font-bold tabular-nums">
                    {row.totalUnits.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          <h3 className="text-sm font-bold text-[#0B63CE] mb-2 border-b border-blue-200 pb-1">
            ตารางรายละเอียดผู้ใช้น้ำสูงผิดปกติทั้งหมด ({sortedRecords.length.toLocaleString()} รายการ)
          </h3>
          <table className="w-full text-left border-collapse border border-slate-300 text-[10px]">
            <thead>
              <tr className="bg-[#0B63CE] text-white">
                <th className="py-1.5 px-2 border border-slate-300 text-center">ที่</th>
                <th className="py-1.5 px-2 border border-slate-300">เลขที่ผู้ใช้น้ำ</th>
                <th className="py-1.5 px-2 border border-slate-300">ชื่อ-สกุล / ที่อยู่</th>
                <th className="py-1.5 px-2 border border-slate-300">มาตรวัดน้ำ</th>
                <th className="py-1.5 px-2 border border-slate-300 text-right">หน่วยน้ำ</th>
                <th className="py-1.5 px-2 border border-slate-300 text-center">วันที่รายงาน</th>
                <th className="py-1.5 px-2 border border-slate-300">สถานะ</th>
              </tr>
            </thead>
            <tbody>
              {sortedRecords.map((rec, idx) => (
                <tr key={rec.id} className={idx % 2 === 1 ? 'bg-slate-50' : ''}>
                  <td className="py-1 px-2 border border-slate-300 text-center tabular-nums">{idx + 1}</td>
                  <td className="py-1 px-2 border border-slate-300 font-mono tabular-nums">{rec.customerNo}</td>
                  <td className="py-1 px-2 border border-slate-300">
                    <div className="font-semibold">{rec.fullName}</div>
                    <div className="text-[9px] text-slate-600">{rec.address}</div>
                  </td>
                  <td className="py-1 px-2 border border-slate-300">
                    {rec.meterBrand} ({rec.meterSize})
                  </td>
                  <td className="py-1 px-2 border border-slate-300 text-right font-bold tabular-nums">
                    {rec.units.toLocaleString()}
                  </td>
                  <td className="py-1 px-2 border border-slate-300 text-center tabular-nums">{rec.reportDate}</td>
                  <td className="py-1 px-2 border border-slate-300">{rec.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
