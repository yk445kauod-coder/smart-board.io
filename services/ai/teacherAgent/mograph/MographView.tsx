import { useEffect, useMemo, useRef, useState } from 'react';
import { normalizeSpec } from './spec';
import { mountScene, type SceneHandle } from './scene';

interface MographViewProps {
  spec: unknown;
  /** Overlay mode animates existing board elements instead of drawing its own stage. */
  overlay?: boolean;
  title?: string;
}

export function MographView({ spec, overlay = false, title }: MographViewProps) {
  const key = useMemo(() => {
    try {
      return JSON.stringify(spec) ?? '';
    } catch {
      return '';
    }
  }, [spec]);
  const parsed = useMemo(() => normalizeSpec(spec), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const hostRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<SceneHandle | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !parsed) return;
    try {
      const reduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const handle = mountScene(host, parsed.spec, {
        reducedMotion: reduced,
        autoplay: true,
        overlay,
        overlayRoot: overlay ? (host.closest('.react-flow') as HTMLElement | null) : null,
      });
      handleRef.current = handle;
      setFailed(false);
      return () => {
        handle.destroy();
        handleRef.current = null;
        host.replaceChildren();
      };
    } catch {
      setFailed(true);
      return undefined;
    }
  }, [parsed, overlay]);

  if (!parsed || failed) {
    return (
      <div dir="rtl" className="nodrag nowheel font-ar" style={{ padding: 12, color: '#6b7280', fontSize: 14 }}>
        تعذر عرض الحركة
      </div>
    );
  }

  if (overlay) {
    return <div ref={hostRef} aria-hidden="true" style={{ display: 'none' }} />;
  }

  const label = title ?? parsed.spec.title ?? 'حركة توضيحية';
  return (
    <div
      dir="rtl"
      role="region"
      aria-label={label}
      className="nodrag nowheel font-ar"
      style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', background: '#ffffff' }}
    >
      <div ref={hostRef} style={{ position: 'absolute', inset: 0 }} />
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          handleRef.current?.restart();
        }}
        style={{
          position: 'absolute',
          bottom: 6,
          insetInlineEnd: 6,
          zIndex: 2,
          padding: '3px 10px',
          fontSize: 13,
          borderRadius: 8,
          border: '1px solid #d1d5db',
          background: 'rgba(255,255,255,0.92)',
          cursor: 'pointer',
        }}
      >
        إعادة
      </button>
    </div>
  );
}

export default MographView;
