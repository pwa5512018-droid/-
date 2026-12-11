import React, { useState } from 'react';
import { ArrowRight, Lock, Moon, Sun, Droplets } from 'lucide-react';
import { SiteConfig, WaterRecord, WATER_STATUSES } from '../types/water';
import { PWAInstallButton } from './PWAInstallButton';

interface SplashScreenProps {
  config: SiteConfig;
  records: WaterRecord[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onEnterDashboard: () => void;
  onOpenAdmin: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  config,
  records,
  theme,
  onToggleTheme,
  onEnterDashboard,
  onOpenAdmin,
}) => {
  const [imgError, setImgError] = useState(false);

  const stage3Count = records.filter((r) => r.status === WATER_STATUSES[2]).length;
  const mappedCount = records.filter((r) => r.latitude !== null && r.longitude !== null).length;
  const totalUnits = records.reduce((acc, r) => acc + (r.units || 0), 0);

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EBF5FF] via-[#F4F8FC] to-white dark:from-[#040E1D] dark:via-[#061121] dark:to-[#091930] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Minimal top utility bar */}
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg overflow-hidden border border-sky-200 dark:border-sky-800 bg-white dark:bg-[#0D1E36] shrink-0 flex items-center justify-center">
            {config.emblemImageUrl ? (
              <img
                src={config.emblemImageUrl}
                alt="ตราสัญลักษณ์การประปาส่วนภูมิภาค"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <Droplets className="w-5 h-5 text-blue-600 dark:text-sky-400" />
            )}
          </div>
          <span className="font-bold text-sm sm:text-base tracking-tight text-blue-900 dark:text-white truncate">
            {config.siteTitle}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="rounded-lg bg-[#0B63CE]">
            <PWAInstallButton compact />
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1E36] text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-950/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'light' ? (
              <>
                <Moon className="w-4 h-4 text-blue-700" />
                <span className="hidden sm:inline">กลางคืน</span>
              </>
            ) : (
              <>
                <Sun className="w-4 h-4 text-amber-400" />
                <span className="hidden sm:inline">กลางวัน</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0D1E36] text-blue-700 dark:text-sky-300 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Admin</span>
          </button>
        </div>
      </div>

      {/* Main Pre-Entry Showcase featuring the attached Portrait Poster */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-4 flex flex-col items-center justify-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Attached Poster Image (Image 1) — shown cleanly without cropping */}
          <div className="lg:col-span-6 flex justify-center">
            <div className="relative rounded-2xl overflow-hidden border-2 border-sky-200 dark:border-sky-800 bg-white dark:bg-[#0D1E36] shadow-xl max-w-[440px] w-full">
              {!imgError && config.splashImageUrl ? (
                <button
                  type="button"
                  onClick={onEnterDashboard}
                  className="block w-full cursor-pointer group focus:outline-none"
                  title="คลิกเพื่อเข้าสู่ระบบ Dashboard"
                >
                  <img
                    src={config.splashImageUrl}
                    alt="ภาพต้อนรับ บิลแคร์ ขาณุวรลักษบุรี น้ำสูงประปาตรวจสอบทันใจ"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-full h-auto max-h-[76vh] object-contain mx-auto transition-transform duration-300 group-hover:scale-[1.01]"
                  />
                </button>
              ) : (
                <div className="h-[460px] flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-blue-800 to-sky-500 text-white">
                  <Droplets className="w-16 h-16 mb-3" />
                  <p className="font-bold text-lg">{config.splashTitle}</p>
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Quick Summary & Enter System CTA */}
          <div className="lg:col-span-6 space-y-6 bg-white/90 dark:bg-[#0D1E36]/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
            <div className="space-y-3">
              <div className="text-xs font-semibold text-blue-700 dark:text-sky-400">
                การประปาส่วนภูมิภาคสาขาขาณุวรลักษบุรี · ระบบติดตามออนไลน์
              </div>
              <h1
                className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug"
                style={{ textWrap: 'balance' }}
              >
                {config.splashTitle}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                {config.splashDescription}
              </p>
            </div>

            {/* Live summary metrics */}
            <div className="grid grid-cols-3 gap-3 pt-2">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#081426] p-3.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">ข้อมูลทั้งหมด</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-blue-700 dark:text-sky-300">
                  {records.length.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#081426] p-3.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">ขั้นที่ 3 ตรวจสอบ</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                  {stage3Count.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#081426] p-3.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">พิกัดบนแผนที่</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-sky-600 dark:text-sky-400">
                  {mappedCount.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={onEnterDashboard}
                className="w-full inline-flex items-center justify-center gap-3 px-6 py-4 rounded-xl text-base font-bold text-white shadow-md transition-transform active:scale-[0.99] cursor-pointer"
                style={{
                  background: `linear-gradient(135deg, ${config.primaryColor}, ${config.accentColor})`,
                }}
              >
                <span>เข้าสู่ระบบ Dashboard &amp; แผนที่ตรวจสอบ</span>
                <ArrowRight className="w-5 h-5" />
              </button>
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>คลิกที่ภาพโปสเตอร์หรือปุ่มด้านบนเพื่อเข้าใช้งาน</span>
                <span className="font-mono tabular-nums">{totalUnits.toLocaleString()} ลบ.ม.</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
