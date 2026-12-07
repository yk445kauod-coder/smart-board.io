import { useEffect, useRef, useState } from 'react';
import { interactiveDocument, type InteractiveRuntime } from '../../shared/board/interactive';
import type { BoardCommand, BoardElement } from '../../shared/board/model';

type InteractiveElement = Extract<BoardElement, { kind: 'interactive' }>;

interface SimulationLayerProps {
  elements: InteractiveElement[];
  stagePos: { x: number; y: number };
  scale: number;
  viewport: { width: number; height: number };
  readOnly?: boolean;
  onCommand: (command: BoardCommand) => void;
  onOpen: (element: InteractiveElement) => void;
}

function InlineSimulation({
  element,
  stagePos,
  scale,
  readOnly,
  onCommand,
  onOpen,
}: {
  element: InteractiveElement;
  stagePos: { x: number; y: number };
  scale: number;
  readOnly: boolean;
  onCommand: (command: BoardCommand) => void;
  onOpen: (element: InteractiveElement) => void;
}) {
  const [runtime, setRuntime] = useState<InteractiveRuntime | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [runKey, setRunKey] = useState(0);
  const [preview, setPreview] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);

  useEffect(() => {
    let active = true;
    void import('./simulationRuntime')
      .then(({ SIMULATION_LIBRARIES }) => { if (active) setRuntime(SIMULATION_LIBRARIES); })
      .catch((error: unknown) => { if (active) setRuntimeError(error instanceof Error ? error.message : 'تعذّر تحميل المحاكاة'); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const state = drag.current;
      if (!state) return;
      setPreview({
        x: state.originX + (event.clientX - state.startX) / scale,
        y: state.originY + (event.clientY - state.startY) / scale,
      });
    };
    const up = (event: PointerEvent) => {
      const state = drag.current;
      if (!state) return;
      drag.current = null;
      const dx = (event.clientX - state.startX) / scale;
      const dy = (event.clientY - state.startY) / scale;
      setPreview(null);
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) onCommand({ type: 'element.move', ids: [element.id], dx, dy });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [element.id, onCommand, scale]);

  const x = preview?.x ?? element.x;
  const y = preview?.y ?? element.y;
  const left = stagePos.x + x * scale;
  const top = stagePos.y + y * scale;
  const width = Math.max(220, element.w * scale);
  const height = Math.max(160, element.h * scale);

  return (
    <div
      className="simulation-frame"
      style={{ left, top, width, height }}
      data-simulation-id={element.id}
      aria-label={element.title}
    >
      <div
        className="simulation-frame-bar"
        onPointerDown={(event) => {
          if (readOnly) return;
          event.preventDefault();
          drag.current = { startX: event.clientX, startY: event.clientY, originX: element.x, originY: element.y };
        }}
      >
        <span className="min-w-0 truncate">{element.title}</span>
        <span className="mr-auto flex items-center gap-1">
          <button type="button" className="simulation-frame-btn" onClick={() => setRunKey((value) => value + 1)} aria-label="إعادة المحاكاة">↻</button>
          <button type="button" className="simulation-frame-btn" onClick={() => onOpen(element)} aria-label="فتح المحاكاة في نافذة">⤢</button>
        </span>
      </div>
      <div className="simulation-frame-body">
        {runtimeError ? (
          <div className="grid h-full place-items-center p-3 text-center text-[11px] text-rose-700">{runtimeError}</div>
        ) : runtime ? (
          <iframe
            key={runKey}
            title={element.title}
            srcDoc={interactiveDocument(element.html, runtime)}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            className="h-full w-full border-0"
          />
        ) : (
          <div className="grid h-full place-items-center p-3 text-center text-[11px] text-slate-500">جارٍ تحميل المحاكاة…</div>
        )}
      </div>
    </div>
  );
}

export function SimulationLayer({ elements, stagePos, scale, viewport, readOnly = false, onCommand, onOpen }: SimulationLayerProps) {
  const visible = elements.filter((element) => {
    const left = stagePos.x + element.x * scale;
    const top = stagePos.y + element.y * scale;
    return left < viewport.width && top < viewport.height && left + element.w * scale > 0 && top + element.h * scale > 0;
  });
  if (visible.length === 0) return null;
  return (
    <div className="simulation-layer" aria-label="محاكيات السبورة">
      {visible.map((element) => (
        <InlineSimulation
          key={element.id}
          element={element}
          stagePos={stagePos}
          scale={scale}
          readOnly={readOnly}
          onCommand={onCommand}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
}
