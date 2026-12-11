import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  LocateFixed,
  Copy,
  Check,
  Edit3,
  CheckCircle2,
} from 'lucide-react';
import { STATUS_META, WaterRecord, WaterStatus } from '../types/water';

const USER_MAP_LEGEND_STATUSES: WaterStatus[] = [
  'การใช้น้ำสูงผิดปกติ ขั้นที่ 1',
  'การใช้น้ำสูงผิดปกติ ขั้นที่ 2',
  'น้ำสูงขั้นที่3ประปาตรวจสอบ',
];

interface InteractiveMapProps {
  records: WaterRecord[];
  theme: 'light' | 'dark';
  selectedRecordId: string | null;
  onSelectRecord: (record: WaterRecord) => void;
  isAdminLoggedIn: boolean;
  onEditRecordInAdmin: (record: WaterRecord) => void;
  onMarkAsNotified: (record: WaterRecord) => Promise<void>;
}

type TileLayerMode = 'street' | 'satellite' | 'hybrid' | 'terrain';

export const InteractiveMap: React.FC<InteractiveMapProps> = ({
  records,
  theme,
  selectedRecordId,
  onSelectRecord,
  isAdminLoggedIn,
  onEditRecordInAdmin,
  onMarkAsNotified,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const baseLayersGroupRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const myLocationMarkerRef = useRef<L.CircleMarker | null>(null);
  const myAccuracyCircleRef = useRef<L.Circle | null>(null);
  const markerMapRef = useRef<Map<string, L.Marker>>(new Map());
  const onMarkAsNotifiedRef = useRef(onMarkAsNotified);
  onMarkAsNotifiedRef.current = onMarkAsNotified;
  const onSelectRecordRef = useRef(onSelectRecord);
  onSelectRecordRef.current = onSelectRecord;

  // Fit bounds ONCE on initial load so user pan/zoom & background auto-sync never reset the map!
  const hasInitialFitRef = useRef(false);
  const prevSelectedIdRef = useRef<string | null>(null);
  const clickFromMarkerRef = useRef(false);
  const selectedRecordIdRef = useRef<string | null>(selectedRecordId);
  selectedRecordIdRef.current = selectedRecordId;

  const [tileMode, setTileMode] = useState<TileLayerMode>('hybrid');
  const [isExpanded, setIsExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [locStatus, setLocStatus] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [confirmNotifyId, setConfirmNotifyId] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const mappedRecords = useMemo(
    () => records.filter((r) => r.latitude !== null && r.longitude !== null),
    [records]
  );
  const unmappedCount = records.length - mappedRecords.length;

  const selectedRecord = useMemo(
    () => mappedRecords.find((r) => r.id === selectedRecordId) || null,
    [mappedRecords, selectedRecordId]
  );

  // Initialize Leaflet map once with zoom control at bottomright + auto popup viewport guard
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [16.12, 99.76],
      zoom: 12,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const baseGroup = L.layerGroup().addTo(map);
    const markersGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    baseLayersGroupRef.current = baseGroup;
    markersLayerRef.current = markersGroup;

    // Guarantee every opened popup stays completely inside the visible map frame (clear of top edge & bottom legend)
    const ensurePopupInBounds = (popup: L.Popup) => {
      const adjust = () => {
        const container = mapContainerRef.current;
        const popupEl = popup.getElement();
        if (!container || !popupEl) return;
        const cRect = container.getBoundingClientRect();
        const pRect = popupEl.getBoundingClientRect();
        const padTop = 12;
        const padBottom = 56; // stay clear of bottom legend & bottomright zoom buttons
        const padSide = 12;
        let dx = 0;
        let dy = 0;

        if (pRect.top < cRect.top + padTop) {
          dy = pRect.top - (cRect.top + padTop);
        } else if (pRect.bottom > cRect.bottom - padBottom) {
          dy = pRect.bottom - (cRect.bottom - padBottom);
        }

        if (pRect.left < cRect.left + padSide) {
          dx = pRect.left - (cRect.left + padSide);
        } else if (pRect.right > cRect.right - padSide) {
          dx = pRect.right - (cRect.right - padSide);
        }

        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          map.panBy([dx, dy], { animate: true, duration: 0.25 });
        }
      };
      requestAnimationFrame(() => setTimeout(adjust, 35));
    };

    map.on('popupopen', (ev: L.PopupEvent) => {
      ensurePopupInBounds(ev.popup);
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(mapContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      baseLayersGroupRef.current = null;
      markersLayerRef.current = null;
      myLocationMarkerRef.current = null;
      myAccuracyCircleRef.current = null;
      hasInitialFitRef.current = false;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const t = setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 180);
    return () => clearTimeout(t);
  }, [isExpanded]);

  // Base Tile Layers
  useEffect(() => {
    const map = mapInstanceRef.current;
    const baseGroup = baseLayersGroupRef.current;
    if (!map || !baseGroup) return;

    baseGroup.clearLayers();

    if (tileMode === 'street') {
      const streetUrl =
        theme === 'dark'
          ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
          : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
      L.tileLayer(streetUrl, {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19,
      }).addTo(baseGroup);
    } else if (tileMode === 'satellite') {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Tiles &copy; Esri',
          maxZoom: 19,
        }
      ).addTo(baseGroup);
    } else if (tileMode === 'hybrid') {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Tiles &copy; Esri',
          maxZoom: 19,
        }
      ).addTo(baseGroup);
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Roads &copy; Esri',
          maxZoom: 19,
        }
      ).addTo(baseGroup);
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Labels &copy; Esri',
          maxZoom: 19,
        }
      ).addTo(baseGroup);
    } else if (tileMode === 'terrain') {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Terrain &copy; Esri',
          maxZoom: 19,
        }
      ).addTo(baseGroup);
    }
  }, [theme, tileMode]);

  // Render Teardrop Markers; fitBounds ONLY ONCE upon initial map entry
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = markersLayerRef.current;
    if (!map || !group) return;

    const currentOpenId = selectedRecordIdRef.current;
    const wasPopupOpen = currentOpenId
      ? markerMapRef.current.get(currentOpenId)?.isPopupOpen() ?? false
      : false;

    group.clearLayers();
    markerMapRef.current.clear();

    const coordCount = new Map<string, number>();
    const bounds: [number, number][] = [];
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 640;

    mappedRecords.forEach((rec, idx) => {
      if (rec.latitude === null || rec.longitude === null) return;
      const key = `${rec.latitude.toFixed(5)},${rec.longitude.toFixed(5)}`;
      const seen = coordCount.get(key) || 0;
      coordCount.set(key, seen + 1);

      const angle = seen * 1.1;
      const offset = seen === 0 ? 0 : 0.00018 * Math.ceil(seen / 3);
      const lat = rec.latitude + Math.sin(angle) * offset;
      const lng = rec.longitude + Math.cos(angle) * offset;

      bounds.push([lat, lng]);

      const meta =
        STATUS_META[rec.status as WaterStatus] ||
        STATUS_META['การใช้น้ำสูงผิดปกติ ขั้นที่ 1'];
      const isSelected = rec.id === currentOpenId;
      const scale = isSelected ? 1.22 : 1;
      const pinColor = meta.hex;
      const badgeNumber = meta.priority;

      const pinIcon = L.divIcon({
        className: 'pwa-teardrop-pin',
        html: `
          <div style="transform:scale(${scale});transform-origin:bottom center;filter:drop-shadow(0 3px 6px rgba(0,0,0,0.45));cursor:pointer;">
            <svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M14 0C6.268 0 0 6.268 0 14C0 24.5 14 36 14 36C14 36 28 24.5 28 14C28 6.268 21.732 0 14 0Z" fill="${pinColor}" stroke="#FFFFFF" stroke-width="${isSelected ? 2.5 : 1.5}"/>
              <text x="14" y="17.5" text-anchor="middle" fill="#FFFFFF" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="700">${badgeNumber}</text>
            </svg>
          </div>
        `,
        iconSize: [28, 36],
        iconAnchor: [14, 36],
        popupAnchor: [0, isMobileViewport ? -30 : -34],
      });

      const marker = L.marker([lat, lng], {
        icon: pinIcon,
        zIndexOffset: isSelected ? 900 : idx,
      });

      // Compact, clean popup WITHOUT Google Maps link (fits cleanly inside viewport on mobile & desktop)
      const popupEl = document.createElement('div');
      popupEl.style.padding = isMobileViewport ? '10px 12px' : '12px 14px';
      popupEl.style.fontFamily = "'Plus Jakarta Sans', 'Noto Sans Thai', sans-serif";
      popupEl.style.lineHeight = '1.35';
      popupEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;padding-right:16px;">
          <span style="font-family:'JetBrains Mono',monospace;font-size:${isMobileViewport ? '11px' : '12px'};font-weight:700;color:#0284C7;">#${escapeHtml(rec.customerNo)}</span>
          <span style="font-size:${isMobileViewport ? '10px' : '11px'};font-weight:600;color:${meta.hex};text-align:right;">${escapeHtml(rec.status)}</span>
        </div>
        <div style="font-size:${isMobileViewport ? '13px' : '14px'};font-weight:700;margin-bottom:2px;">${escapeHtml(rec.fullName)}</div>
        <div style="font-size:${isMobileViewport ? '11px' : '12px'};opacity:0.85;margin-bottom:6px;">${escapeHtml(rec.address)}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 8px;font-size:${isMobileViewport ? '11px' : '12px'};padding:6px 0;border-top:1px solid rgba(148,163,184,0.25);border-bottom:1px solid rgba(148,163,184,0.25);margin-bottom:8px;">
          <div><span style="opacity:0.7;">มาตร:</span><br/><strong>${escapeHtml(rec.meterBrand)} · ${escapeHtml(rec.meterSize)}</strong></div>
          <div><span style="opacity:0.7;">หน่วยน้ำ:</span><br/><strong style="font-family:'JetBrains Mono',monospace;">${rec.units.toLocaleString()} ลบ.ม.</strong></div>
          <div><span style="opacity:0.7;">วันที่รายงาน:</span><br/><strong>${escapeHtml(rec.reportDate)}</strong></div>
          <div><span style="opacity:0.7;">พิกัด:</span><br/><strong style="font-family:'JetBrains Mono',monospace;font-size:10px;">${rec.latitude.toFixed(4)}, ${rec.longitude.toFixed(4)}</strong></div>
        </div>
        <div>
          <label style="display:block;font-size:10px;opacity:0.75;margin-bottom:3px;">แก้ไขสถานะ (เฉพาะ ตรวจสอบแจ้ง ผชน.):</label>
          <div style="display:flex;gap:6px;">
            <select data-role="status-select" style="flex:1;min-width:0;padding:5px 6px;border-radius:7px;border:1px solid rgba(148,163,184,0.45);font-size:11px;background:inherit;color:inherit;">
              <option value="ตรวจสอบแจ้ง ผชน.">ตรวจสอบแจ้ง ผชน.</option>
            </select>
            <button type="button" data-role="save-phn-btn" style="padding:5px 10px;border-radius:7px;background:#10B981;color:#fff;font-size:11px;font-weight:700;border:none;cursor:pointer;white-space:nowrap;">
              บันทึก
            </button>
          </div>
        </div>
      `;

      const saveBtn = popupEl.querySelector('[data-role="save-phn-btn"]') as HTMLButtonElement | null;
      if (saveBtn) {
        saveBtn.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          saveBtn.disabled = true;
          saveBtn.textContent = 'กำลังบันทึก...';
          await onMarkAsNotifiedRef.current(rec);
          map.closePopup();
        });
      }

      marker.bindPopup(popupEl, {
        autoPan: false,
        maxWidth: isMobileViewport ? Math.min(276, window.innerWidth - 44) : 320,
      });

      marker.on('click', () => {
        clickFromMarkerRef.current = true;
        onSelectRecordRef.current(rec);
        setConfirmNotifyId(null);
      });

      marker.addTo(group);
      markerMapRef.current.set(rec.id, marker);
    });

    // Only fit overall overview bounds ONCE upon first map entry
    if (!hasInitialFitRef.current && bounds.length > 0) {
      hasInitialFitRef.current = true;
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
    } else if (wasPopupOpen && currentOpenId) {
      markerMapRef.current.get(currentOpenId)?.openPopup();
    }
  }, [mappedRecords]);

  // Fly smoothly ONLY when selectedRecordId changes from Side List / Table (not direct marker click or background sync)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedRecordId) {
      prevSelectedIdRef.current = null;
      return;
    }
    if (prevSelectedIdRef.current === selectedRecordId) return;
    prevSelectedIdRef.current = selectedRecordId;

    const fromMarker = clickFromMarkerRef.current;
    clickFromMarkerRef.current = false;
    if (fromMarker) {
      return;
    }

    const marker = markerMapRef.current.get(selectedRecordId);
    if (marker) {
      const latlng = marker.getLatLng();
      const targetZoom = Math.max(map.getZoom(), 15);
      // Offset center slightly north (-72px on Y) so the popup above the pin stays completely inside map bounds
      const pt = map.project(latlng, targetZoom);
      pt.y -= 72;
      const offsetCenter = map.unproject(pt, targetZoom);
      map.setView(offsetCenter, targetZoom, { animate: true });
      setTimeout(() => {
        marker.openPopup();
      }, 150);
    }
  }, [selectedRecordId]);

  const handleCopyCoords = (rec: WaterRecord) => {
    if (rec.latitude === null || rec.longitude === null) return;
    navigator.clipboard.writeText(`${rec.latitude}, ${rec.longitude}`);
    setCopiedId(rec.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleFitAll = () => {
    const map = mapInstanceRef.current;
    if (!map || mappedRecords.length === 0) return;
    const pts = mappedRecords
      .filter((r) => r.latitude !== null && r.longitude !== null)
      .map((r) => [r.latitude!, r.longitude!] as [number, number]);
    if (pts.length > 0) {
      map.fitBounds(pts, { padding: [32, 32], maxZoom: 14 });
    }
  };

  const renderMyLocationOnMap = (latitude: number, longitude: number, accuracy: number) => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (myAccuracyCircleRef.current) {
      map.removeLayer(myAccuracyCircleRef.current);
    }
    if (myLocationMarkerRef.current) {
      map.removeLayer(myLocationMarkerRef.current);
    }

    if (Number.isFinite(accuracy) && accuracy > 0) {
      myAccuracyCircleRef.current = L.circle([latitude, longitude], {
        radius: Math.min(accuracy, 1500),
        color: '#0EA5E9',
        weight: 1.5,
        fillColor: '#0EA5E9',
        fillOpacity: 0.14,
      }).addTo(map);
    }

    const roundedAcc = Math.round(accuracy || 0);
    myLocationMarkerRef.current = L.circleMarker([latitude, longitude], {
      radius: 9,
      color: '#FFFFFF',
      weight: 3,
      fillColor: '#0B63CE',
      fillOpacity: 1,
    })
      .addTo(map)
      .bindPopup(
        `<div style="padding:10px 12px;font-family:'Noto Sans Thai',sans-serif;font-size:12px;line-height:1.4;">
          <strong style="color:#0B63CE;">ตำแหน่งปัจจุบันของคุณ</strong><br/>
          <span style="font-family:'JetBrains Mono',monospace;">${latitude.toFixed(5)}, ${longitude.toFixed(5)}</span>
          ${roundedAcc > 0 ? `<div style="font-size:11px;opacity:0.75;margin-top:2px;">ความแม่นยำประมาณ ±${roundedAcc.toLocaleString()} ม.</div>` : ''}
        </div>`,
        { autoPan: false }
      );

    const targetZoom = 16;
    const pt = map.project([latitude, longitude], targetZoom);
    pt.y -= 48;
    const offsetCenter = map.unproject(pt, targetZoom);
    map.setView(offsetCenter, targetZoom, { animate: true });
    setTimeout(() => {
      myLocationMarkerRef.current?.openPopup();
    }, 180);

    setLocStatus(`พบตำแหน่งแล้ว (±${roundedAcc} ม.)`);
    setTimeout(() => setLocStatus(null), 4000);
  };

  const handleLocateMe = () => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (!navigator.geolocation) {
      setLocStatus('เบราว์เซอร์ไม่รองรับ GPS');
      setTimeout(() => setLocStatus(null), 4000);
      return;
    }

    setIsLocating(true);
    setLocStatus('กำลังค้นหาตำแหน่ง GPS...');

    const onSuccess = (pos: GeolocationPosition) => {
      setIsLocating(false);
      renderMyLocationOnMap(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
    };

    const onFinalError = (err: GeolocationPositionError) => {
      setIsLocating(false);
      if (err.code === err.PERMISSION_DENIED) {
        setLocStatus('กรุณาอนุญาตสิทธิ์ Location ในเบราว์เซอร์');
      } else if (err.code === err.TIMEOUT) {
        setLocStatus('ค้นหาสัญญาณ GPS นานเกินไป โปรดลองอีกครั้ง');
      } else {
        setLocStatus('ไม่สามารถระบุตำแหน่งได้ในขณะนี้');
      }
      setTimeout(() => setLocStatus(null), 5000);
    };

    // First try high-accuracy GPS; fallback automatically to network/Wi-Fi location if timed out/unavailable
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code === err.TIMEOUT || err.code === err.POSITION_UNAVAILABLE) {
          setLocStatus('กำลังค้นหาผ่านเครือข่าย...');
          navigator.geolocation.getCurrentPosition(onSuccess, onFinalError, {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 60000,
          });
        } else {
          onFinalError(err);
        }
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 15000 }
    );
  };

  const handleConfirmNotifySide = async (rec: WaterRecord) => {
    setIsUpdatingStatus(true);
    try {
      await onMarkAsNotified(rec);
      setConfirmNotifyId(null);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const tileButtons: { id: TileLayerMode; label: string }[] = [
    { id: 'street', label: 'แผนที่' },
    { id: 'satellite', label: 'ดาวเทียม' },
    { id: 'hybrid', label: 'ไฮบริด' },
    { id: 'terrain', label: 'ภูมิประเทศ' },
  ];

  return (
    <section
      id="section-map"
      className={`bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs ${
        isExpanded ? 'fixed inset-2 sm:inset-3 z-50 flex flex-col shadow-2xl' : ''
      }`}
    >
      {/* Compact Map Toolbar */}
      <div className="px-3 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 sm:gap-3 bg-[#F8FBFF] dark:bg-[#081426]">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 w-full sm:w-auto">
          <div className="inline-flex items-center gap-0.5 sm:gap-1 p-0.5 sm:p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1E36]">
            <Layers className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-0.5 hidden sm:block" />
            {tileButtons.map((btn) => {
              const active = tileMode === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setTileMode(btn.id)}
                  className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0EA5E9] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isLocating}
              onClick={handleLocateMe}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1E36] text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-950/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <LocateFixed
                className={`w-3.5 h-3.5 text-[#0B63CE] dark:text-sky-400 ${isLocating ? 'animate-spin' : ''}`}
              />
              <span>{isLocating ? 'กำลังหาพิกัด...' : 'ตำแหน่งฉัน'}</span>
            </button>

            <button
              type="button"
              onClick={handleFitAll}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1E36] text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-950/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5 text-[#0B63CE] dark:text-sky-400" />
              <span>ดูทั้งหมด</span>
            </button>

            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1E36] text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-950/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={isExpanded ? 'ย่อแผนที่' : 'ขยายแผนที่'}
            >
              {isExpanded ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5 text-[#0B63CE] dark:text-sky-400" />
                  <span className="hidden sm:inline">ย่อแผนที่</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5 text-[#0B63CE] dark:text-sky-400" />
                  <span className="hidden sm:inline">ขยายแผนที่</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {locStatus && (
            <span className="text-[#0B63CE] dark:text-sky-400 font-semibold">{locStatus}</span>
          )}
          <span>
            ปักหมุด {mappedRecords.length.toLocaleString()} จุด
            {unmappedCount > 0 ? ` · รอพิกัด ${unmappedCount}` : ''}
          </span>
        </div>
      </div>

      {/* Split Map Viewport + Side Inspector List (Side list desktop lg+ only) */}
      <div className={`grid grid-cols-1 lg:grid-cols-12 ${isExpanded ? 'flex-1 min-h-0' : ''}`}>
        <div className={`lg:col-span-8 relative ${isExpanded ? 'h-full min-h-0' : ''}`}>
          <div
            ref={mapContainerRef}
            className={`w-full ${
              isExpanded ? 'h-full min-h-[360px]' : 'h-[460px] sm:h-[540px] lg:h-[620px]'
            } z-10`}
          />

          {/* Compact Legend clear of bottomright zoom controls */}
          <div className="absolute bottom-2.5 left-2.5 z-[400] max-w-[calc(100%-56px)] bg-white/95 dark:bg-[#0D1E36]/95 backdrop-blur border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 sm:px-3.5 py-1.5 sm:py-2.5 shadow-sm">
            <div className="text-[10px] sm:text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 hidden sm:block">
              สัญลักษณ์หมุด (1-3) ตามระดับสถานะ
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] sm:text-[11px]">
              {USER_MAP_LEGEND_STATUSES.map((st) => {
                const meta = STATUS_META[st];
                return (
                  <div key={st} className="flex items-center gap-1 text-slate-700 dark:text-slate-200">
                    <span
                      className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full shrink-0 border border-white text-[9px] sm:text-[10px] font-bold text-white flex items-center justify-center"
                      style={{ backgroundColor: meta.hex }}
                    >
                      {meta.priority}
                    </span>
                    <span className="truncate max-w-[110px] sm:max-w-[140px]">{meta.shortLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Side List & Selected Point Detail (hidden on mobile; desktop lg+ only) */}
        <div
          className={`hidden lg:flex lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 flex-col ${
            isExpanded ? 'lg:h-full overflow-hidden' : 'lg:h-[620px]'
          }`}
        >
          {selectedRecord ? (
            <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-slate-800 bg-sky-50/70 dark:bg-sky-950/30 space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[#0B63CE] dark:text-sky-300 tabular-nums">
                  {selectedRecord.customerNo}
                </span>
                <span
                  className="text-[11px] font-semibold"
                  style={{
                    color: STATUS_META[selectedRecord.status as WaterStatus]?.hex || '#0EA5E9',
                  }}
                >
                  {selectedRecord.status}
                </span>
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {selectedRecord.fullName}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {selectedRecord.address}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs pt-0.5">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">มาตร: </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {selectedRecord.meterBrand} ({selectedRecord.meterSize})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">หน่วยน้ำ: </span>
                  <span className="font-mono font-bold tabular-nums text-[#0B63CE] dark:text-sky-300">
                    {selectedRecord.units.toLocaleString()} ลบ.ม.
                  </span>
                </div>
              </div>

              {/* Status transition box — ONLY "ตรวจสอบแจ้ง ผชน." */}
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#0D1E36] border border-emerald-200 dark:border-emerald-800/70 space-y-2">
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  ปรับสถานะการตรวจสอบ (ย้ายไปเก็บในส่วน Admin)
                </div>
                {confirmNotifyId === selectedRecord.id ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      ยืนยันเปลี่ยนเป็น &quot;ตรวจสอบแจ้ง ผชน.&quot;?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isUpdatingStatus}
                        onClick={() => handleConfirmNotifySide(selectedRecord)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {isUpdatingStatus ? 'กำลังบันทึก...' : 'ยืนยัน'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmNotifyId(null)}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="สถานะที่เลือกได้"
                      defaultValue="ตรวจสอบแจ้ง ผชน."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#081426] text-xs font-medium"
                    >
                      <option value="ตรวจสอบแจ้ง ผชน.">ตรวจสอบแจ้ง ผชน.</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setConfirmNotifyId(selectedRecord.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>บันทึก</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Actions without Google Maps link */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {selectedRecord.latitude !== null && selectedRecord.longitude !== null && (
                  <button
                    type="button"
                    onClick={() => handleCopyCoords(selectedRecord)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1E36] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {copiedId === selectedRecord.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>คัดลอกพิกัดแล้ว</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>คัดลอกพิกัด ({selectedRecord.latitude.toFixed(4)}, {selectedRecord.longitude.toFixed(4)})</span>
                      </>
                    )}
                  </button>
                )}
                {isAdminLoggedIn && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsExpanded(false);
                      onEditRecordInAdmin(selectedRecord);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0D1E36] text-xs font-medium text-[#0B63CE] dark:text-sky-300 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>แก้ไขใน Admin</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
              รายชื่อจุดในพื้นที่ ({mappedRecords.length.toLocaleString()} รายการ)
            </div>
          )}

          {/* Scrollable point list */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {mappedRecords.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                ไม่พบจุดพิกัดที่ตรงกับเงื่อนไขตัวกรอง
              </div>
            ) : (
              mappedRecords.slice(0, 150).map((rec) => {
                const meta =
                  STATUS_META[rec.status as WaterStatus] ||
                  STATUS_META['การใช้น้ำสูงผิดปกติ ขั้นที่ 1'];
                const active = rec.id === selectedRecordId;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => {
                      onSelectRecord(rec);
                      setConfirmNotifyId(null);
                    }}
                    className={`w-full text-left px-3.5 sm:px-4 py-2.5 sm:py-3 transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                      active
                        ? 'bg-sky-50 dark:bg-sky-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-[#13294B]/40'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-mono font-semibold text-[#0B63CE] dark:text-sky-300 tabular-nums">
                          {rec.customerNo}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="truncate font-medium" style={{ color: meta.hex }}>
                          {meta.shortLabel}
                        </span>
                      </div>
                      <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {rec.fullName}
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                        {rec.subdistrict} · {rec.meterBrand} ({rec.meterSize})
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {rec.units.toLocaleString()} น.
                      </div>
                      <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#0B63CE] dark:text-sky-400 font-medium">
                        <MapPin className="w-3 h-3" />
                        <span>ปักหมุด</span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
