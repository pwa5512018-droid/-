import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, X, ExternalLink, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [installedToast, setInstalledToast] = useState(false);

  // Suppress when already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const getStandaloneInstallUrl = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('autoinstall', '1');
      return url.toString();
    } catch {
      return '/?autoinstall=1';
    }
  };

  const handleClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      const result = await install();
      setInstalling(false);
      if (result === 'accepted') {
        setInstalledToast(true);
        setTimeout(() => setInstalledToast(false), 3500);
        return;
      }
      if (result === 'dismissed') {
        return;
      }
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        disabled={installing}
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 rounded-lg bg-sky-400/20 hover:bg-sky-400/30 border border-white/30 text-white font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-1.5 text-xs'
        }`}
        title="ติดตั้งแอปลงหน้าจอมือถือ"
      >
        <Download className={`w-3.5 h-3.5 shrink-0 ${installing ? 'animate-bounce' : ''}`} />
        <span className="hidden sm:inline">{installing ? 'กำลังติดตั้ง...' : 'ติดตั้งแอป'}</span>
        <span className="sm:hidden">{installing ? 'กำลังติดตั้ง' : 'ติดตั้ง'}</span>
      </button>

      {installedToast && (
        <div className="fixed bottom-4 right-4 z-[110] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow-xl">
          <CheckCircle2 className="w-4 h-4" />
          <span>ติดตั้งแอปลงหน้าจอเรียบร้อยแล้ว</span>
        </div>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-700 p-5 shadow-2xl text-slate-900 dark:text-slate-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#0B63CE] text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    ติดตั้งแอปลงหน้าจอมือถือ
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    บิลแคร์ · การประปาส่วนภูมิภาคสาขาขาณุวรลักษบุรี
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInIframe && !isIOS ? (
              <div className="space-y-3 rounded-xl bg-[#F1F6FC] dark:bg-[#081426] p-3.5 text-xs leading-relaxed">
                <div className="font-semibold text-[#0B63CE] dark:text-sky-300">
                  เปิดหน้าเต็มเพื่อติดตั้งแอปอัตโนมัติ:
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  เบราว์เซอร์ไม่อนุญาตให้ติดตั้งแอปจากกรอบตัวอย่างโดยตรง กรุณาแตะปุ่มด้านล่างเพื่อเปิดหน้าเต็มแล้วระบบจะขึ้นหน้าต่างติดตั้งให้อัตโนมัติครับ
                </p>
                <a
                  href={getStandaloneInstallUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShowGuide(false)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0B63CE] hover:bg-blue-700 text-white font-semibold text-xs shadow-sm"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>เปิดหน้าเต็มและติดตั้งแอปทันที</span>
                </a>
              </div>
            ) : isIOS ? (
              <div className="space-y-2.5 rounded-xl bg-[#F1F6FC] dark:bg-[#081426] p-3.5 text-xs leading-relaxed">
                <div className="font-semibold text-[#0B63CE] dark:text-sky-300">
                  สำหรับ iPhone / iPad (Safari):
                </div>
                <div className="flex items-start gap-2">
                  <Share className="w-4 h-4 text-[#0B63CE] dark:text-sky-400 shrink-0 mt-0.5" />
                  <span>
                    1. แตะปุ่ม <strong>แชร์ (Share)</strong> ที่แถบเมนูของ Safari
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <PlusSquare className="w-4 h-4 text-[#0B63CE] dark:text-sky-400 shrink-0 mt-0.5" />
                  <span>
                    2. เลื่อนลงแล้วเลือก <strong>&quot;เพิ่มไปยังหน้าจอโฮม&quot; (Add to Home Screen)</strong> จากนั้นกด <strong>เพิ่ม</strong>
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 rounded-xl bg-[#F1F6FC] dark:bg-[#081426] p-3.5 text-xs leading-relaxed">
                <div className="font-semibold text-[#0B63CE] dark:text-sky-300">
                  สำหรับ Android / Chrome / Edge:
                </div>
                <p>
                  1. แตะปุ่มเมนู <strong>⋮ (3 จุดมุมขวาบน)</strong> ของเบราว์เซอร์
                </p>
                <p>
                  2. เลือก <strong>&quot;ติดตั้งแอป&quot; (Install App)</strong> หรือ <strong>&quot;เพิ่มลงในหน้าจอหลัก&quot;</strong> เพื่อสร้างทางลัดบนหน้าจอทันที
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
            >
              ปิดหน้าต่าง
            </button>
          </div>
        </div>
      )}
    </>
  );
};
