import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Map as MapLibreMap, Marker as MapLibreMarker } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useWorkspace } from '../app/workspace';
import { ErrorNote } from '../app/components/Shell';

const STYLE_URL = (import.meta.env.VITE_MAP_STYLE_URL as string | undefined)
  || 'https://tiles.openfreemap.org/styles/liberty';

const REGIONS: Array<{ id: string; label: string; center: [number, number]; zoom: number }> = [
  { id: 'world', label: 'العالم', center: [20, 20], zoom: 1.6 },
  { id: 'mena', label: 'الشرق الأوسط وشمال أفريقيا', center: [30, 27], zoom: 3.4 },
  { id: 'egypt', label: 'مصر', center: [30.8, 26.8], zoom: 5.2 },
  { id: 'saudi', label: 'السعودية', center: [45, 24], zoom: 4.8 },
  { id: 'gulf', label: 'الخليج', center: [51, 26], zoom: 4.2 },
  { id: 'europe', label: 'أوروبا', center: [15, 50], zoom: 3.2 },
  { id: 'africa', label: 'أفريقيا', center: [20, 3], zoom: 2.8 },
  { id: 'asia', label: 'آسيا', center: [95, 30], zoom: 2.6 },
];

function parsePins(value: string | null): Array<{ lng: number; lat: number; label: string }> {
  if (!value) return [];
  return value.split(';').flatMap((part) => {
    const [lngRaw, latRaw, ...label] = part.split(',');
    const lng = Number(lngRaw);
    const lat = Number(latRaw);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return [];
    if (Math.abs(lng) > 180 || Math.abs(lat) > 85) return [];
    return [{ lng, lat, label: label.join(',').trim().slice(0, 80) || 'دبوس' }];
  });
}

export function AtlasPage() {
  const { features } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const region = params.get('region') ?? 'mena';
  const pinsKey = params.get('pins') ?? '';
  const pins = useMemo(() => parsePins(pinsKey), [pinsKey]);
  const container = useRef<HTMLDivElement | null>(null);
  const map = useRef<MapLibreMap | null>(null);
  const markers = useRef<MapLibreMarker[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(region);

  useEffect(() => {
    let cancelled = false;
    const el = container.current;
    if (!el) return;
    setReady(false);
    setError(null);
    void import('maplibre-gl').then(({ Map, NavigationControl, ScaleControl }) => {
      if (cancelled || !container.current) return;
      const preset = REGIONS.find((item) => item.id === region) ?? REGIONS[0];
      if (!preset) return;
      const instance = new Map({
        container: el,
        style: STYLE_URL,
        center: preset.center,
        zoom: preset.zoom,
        attributionControl: { compact: true },
      });
      instance.addControl(new NavigationControl({ visualizePitch: true }), 'top-left');
      instance.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left');
      let loaded = false;
      const timeout = window.setTimeout(() => {
        if (!cancelled && !loaded) setError('انتهت مهلة تحميل الخريطة');
      }, 12_000);
      instance.on('load', () => {
        loaded = true;
        window.clearTimeout(timeout);
        if (!cancelled) { setReady(true); setError(null); }
      });
      instance.on('idle', () => { if (!cancelled && loaded) setError(null); });
      instance.on('error', (event) => {
        const message = event.error instanceof Error ? event.error.message : 'تعذّر تحميل مصدر الخريطة';
        if (!cancelled && !loaded) setError(message);
      });
      const clear = () => window.clearTimeout(timeout);
      instance.once('remove', clear);
      map.current = instance;
    }).catch((reason: unknown) => {
      if (!cancelled) setError(reason instanceof Error ? reason.message : 'تعذّر تحميل MapLibre');
    });
    return () => {
      cancelled = true;
      markers.current.forEach((marker) => marker.remove());
      markers.current = [];
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready || !map.current) return;
    let cancelled = false;
    void import('maplibre-gl').then(({ Marker, Popup }) => {
      if (cancelled || !map.current) return;
      markers.current.forEach((marker) => marker.remove());
      markers.current = pins.map((pin) => new Marker({ color: '#059669' })
        .setLngLat([pin.lng, pin.lat])
        .setPopup(new Popup({ offset: 18 }).setText(pin.label))
        .addTo(map.current!));
    });
    return () => { cancelled = true; };
  }, [ready, pins]);

  useEffect(() => {
    if (!ready || !map.current) return;
    const preset = REGIONS.find((item) => item.id === region);
    if (preset) map.current.flyTo({ center: preset.center, zoom: preset.zoom, duration: 600 });
  }, [region, ready]);

  const go = (id: string) => {
    const preset = REGIONS.find((item) => item.id === id);
    if (!preset) return;
    setSelected(id);
    params.set('region', id);
    setParams(params, { replace: true });
    map.current?.flyTo({ center: preset.center, zoom: preset.zoom, duration: 900 });
  };

  if (features.atlas === false) return <ErrorNote>Atlas موقوف من إدارة المنصة.</ErrorNote>;

  return (
    <div className="flex flex-col gap-4" data-testid="atlas">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Atlas</h1>
        <p className="mt-1 text-sm leading-7 text-slate-500">
          خريطة تفاعلية للفصل. المصدر الافتراضي OpenFreeMap ويمكن تبديله عبر
          <code dir="ltr" className="mx-1 rounded bg-slate-100 px-1">VITE_MAP_STYLE_URL</code>
          دون تغيير الكود.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {REGIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => go(item.id)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${selected === item.id ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800" role="status">
          تعذّر تحميل الخريطة الآن ({error}). الصفحة والأدوات تعمل، ويمكن للمشرف تغيير مصدر الخريطة.
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
        <div ref={container} className="h-[58vh] min-h-80 w-full" aria-label="خريطة Atlas" />
        {!ready && !error && (
          <div className="absolute inset-0 grid place-items-center bg-slate-50/70 text-sm text-slate-500">
            جارٍ تحميل الخريطة…
          </div>
        )}
      </div>

      {pins.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="font-semibold text-slate-900">دبابيس الوكيل</h2>
          <ul className="mt-2 space-y-1 text-sm text-slate-600">
            {pins.map((pin, index) => (
              <li key={`${pin.lng}:${pin.lat}:${index}`}>{pin.label} · <span dir="ltr">{pin.lat.toFixed(3)}, {pin.lng.toFixed(3)}</span></li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-[11px] leading-6 text-slate-400">
        البيانات © مساهمو OpenStreetMap، متاحة تحت ODbL. نمط Liberty من OpenFreeMap.
        MapLibre GL JS رخصة BSD-3-Clause. المصدر قابل للتبديل ولا يوجد مفتاح مدفوع.
      </p>
    </div>
  );
}
