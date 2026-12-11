import React from 'react';
import { Droplets, Moon, Sun } from 'lucide-react';
import { SiteConfig } from '../types/water';
import { PWAInstallButton } from './PWAInstallButton';

export type MainSectionId = 'map' | 'overview' | 'analytics';

interface TopBarProps {
  config: SiteConfig;
  activeView: 'dashboard' | 'admin';
  activePage: MainSectionId;
  isAdminLoggedIn: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigateSection: (section: MainSectionId) => void;
  onOpenAdmin: () => void;
  onReturnDashboard: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  config,
  activeView,
  activePage,
  isAdminLoggedIn,
  theme,
  onToggleTheme,
  onNavigateSection,
  onOpenAdmin,
  onReturnDashboard,
}) => {
  const navItems: { id: MainSectionId; label: string; visible: boolean }[] = [
    { id: 'map', label: 'แผนที่จุดใช้น้ำ', visible: true },
    { id: 'overview', label: 'ภาพรวม', visible: true },
    {
      id: 'analytics',
      label: 'กราฟวิเคราะห์ & ตารางข้อมูล',
      visible: config.showChartsSection || config.showTablesSection,
    },
  ];

  return (
    <header className="sticky top-0 z-40 w-full bg-[#0B63CE] dark:bg-[#091629] text-white border-b border-blue-700/60 dark:border-slate-800 shadow-sm">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
        {/* Zone 1: Single-line Brand Title */}
        <button
          type="button"
          onClick={() => onNavigateSection('map')}
          className="inline-flex items-center gap-2 text-sm sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 truncate max-w-[165px] sm:max-w-xs cursor-pointer text-left"
        >
          <Droplets className="w-4 h-4 sm:w-5 sm:h-5 text-sky-200 shrink-0" />
          <span className="truncate">{config.siteTitle}</span>
        </button>

        {/* Zone 2: Desktop Navigation Links (Hidden on mobile so mobile shows Map only) */}
        <nav className="hidden md:flex items-center gap-4 text-sm font-medium">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const isActive = activeView === 'dashboard' && activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigateSection(item.id)}
                  className={`px-3.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-white text-[#0B63CE] dark:bg-sky-500 dark:text-slate-950 font-bold shadow-sm'
                      : 'text-sky-100 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
        </nav>

        {/* Zone 3: PWA Install Shortcut + Day/Night Switch + Primary Admin Action */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton compact />

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold bg-white/15 hover:bg-white/25 text-white border border-white/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="สลับโหมดกลางวันกลางคืน"
            title="สลับโหมดกลางวัน / กลางคืน"
          >
            {theme === 'light' ? (
              <>
                <Moon className="w-3.5 h-3.5 text-sky-100 shrink-0" />
                <span className="hidden sm:inline">กลางคืน</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="hidden sm:inline">กลางวัน</span>
              </>
            )}
          </button>

          {activeView === 'admin' ? (
            <button
              type="button"
              onClick={onReturnDashboard}
              className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold rounded-lg bg-white text-[#0B63CE] dark:bg-sky-500 dark:text-slate-950 hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              กลับหน้าแผนที่
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold rounded-lg bg-white text-[#0B63CE] dark:bg-sky-500 dark:text-slate-950 hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <span className="hidden sm:inline">
                {isAdminLoggedIn ? 'จัดการระบบ (Admin)' : 'เข้าสู่ระบบ Admin'}
              </span>
              <span className="sm:hidden">Admin</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
