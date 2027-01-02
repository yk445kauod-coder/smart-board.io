/**
 * Live orbit viewer for a library GLB. Opened from the board (double click or double tap
 * on a model node) and loaded lazily, so the board bundle does not grow. It reuses the
 * baker's loader, lighting and ModelEdits. Drag rotates from any angle (no polar clamp),
 * wheel or pinch zooms, right-drag or two fingers pan. Everything GPU-side is released on close.
 */
import React, { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type * as THREE_NS from 'three';
import type { TrackballControls as TrackballControlsT } from 'three/examples/jsm/controls/TrackballControls.js';
import type { ModelEdits } from './edits';
import { applyEditsToScene, loadLibraryRoot, normalisePivot } from './render';
import {
  VIEW_LABELS_AR,
  VIEW_PRESETS,
  disposeTree,
  initialViewerState,
  presetOffset,
  setWireframeTree,
  viewerReducer,
  type ViewPreset,
} from './viewerState';

const FOV_DEG = 30;
const MAX_DPR = 2;
const NARROW_QUERY = '(max-width: 600px)';
/** Auto-rotate step per frame (about one turn every nine seconds at 60 fps). */
const AUTO_STEP_RAD = 0.012;

export interface LibraryViewerProps {
  /** Public URL of the GLB, e.g. /model3d/library/<id>.glb. */
  file: string;
  edits?: ModelEdits;
  title: string;
  onClose: () => void;
}

interface Live {
  renderer: THREE_NS.WebGLRenderer;
  scene: THREE_NS.Scene;
  camera: THREE_NS.PerspectiveCamera;
  controls: TrackballControlsT;
  pmrem: THREE_NS.PMREMGenerator;
  envTarget: THREE_NS.WebGLRenderTarget;
  key: THREE_NS.DirectionalLight;
  root: THREE_NS.Object3D;
  distance: number;
  resize: ResizeObserver;
}

const stop = (e: React.SyntheticEvent) => e.stopPropagation();

export default function LibraryViewer({ file, edits, title, onClose }: LibraryViewerProps) {
  const [state, dispatch] = useReducer(viewerReducer, undefined, initialViewerState);
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(NARROW_QUERY).matches);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const liveRef = useRef<Live | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const editKey = edits ? JSON.stringify(edits) : '';

  useEffect(() => {
    const mq = window.matchMedia?.(NARROW_QUERY);
    if (!mq) return;
    const onChange = () => setNarrow(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Load, light and build the scene once per file and edit set. Cleanup frees every GPU object.
  useEffect(() => {
    let alive = true;
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    (async () => {
      try {
        const { three: THREE, scene: loaded } = await loadLibraryRoot(file);
        const { TrackballControls } = await import('three/examples/jsm/controls/TrackballControls.js');
        const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
        if (!alive) {
          disposeTree(loaded as never);
          return;
        }
        applyEditsToScene(loaded, edits);
        const pivot = normalisePivot(THREE, loaded);

        const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        const scene = new THREE.Scene();
        const pmrem = new THREE.PMREMGenerator(renderer);
        const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
        scene.environment = envTarget.texture;
        scene.add(pivot);

        const key = new THREE.DirectionalLight(0xffffff, 1.3);
        key.position.set(2.5, 4, 3);
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.radius = 6;
        key.shadow.bias = -0.0005;
        scene.add(key);
        const ground = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: 0.22 }));
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -1.01;
        ground.receiveShadow = true;
        scene.add(ground);
        pivot.traverse((o) => {
          if ((o as THREE_NS.Mesh).isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });

        const distance = (1 / Math.sin((FOV_DEG * Math.PI) / 360)) * 1.12;
        const camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 0.05, 100);
        camera.position.set(...presetOffset('iso', distance));
        camera.lookAt(0, 0, 0);

        // Trackball, not orbit: OrbitControls stops at the poles, this one turns over the top.
        const controls = new TrackballControls(camera, canvas);
        controls.target.set(0, 0, 0);
        controls.rotateSpeed = 2.4;
        controls.zoomSpeed = 1.2;
        controls.panSpeed = 0.6;
        controls.staticMoving = false;
        controls.dynamicDampingFactor = 0.12;
        controls.minDistance = 1.2;
        controls.maxDistance = 12;
        controls.update();

        const fit = () => {
          const r = stage.getBoundingClientRect();
          const w = Math.max(1, r.width);
          const h = Math.max(1, r.height);
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          controls.handleResize();
        };
        fit();
        const resize = new ResizeObserver(fit);
        resize.observe(stage);

        const up = new THREE.Vector3(0, 1, 0);
        renderer.setAnimationLoop(() => {
          if (stateRef.current.autoRotate) camera.position.applyAxisAngle(up, AUTO_STEP_RAD);
          controls.update();
          renderer.render(scene, camera);
        });

        setWireframeTree(pivot as never, stateRef.current.wireframe);
        liveRef.current = { renderer, scene, camera, controls, pmrem, envTarget, key, root: scene, distance, resize };
        dispatch({ type: 'ready' });
      } catch {
        if (alive) dispatch({ type: 'error' });
      }
    })();

    return () => {
      alive = false;
      const live = liveRef.current;
      liveRef.current = null;
      if (!live) return;
      live.resize.disconnect();
      live.renderer.setAnimationLoop(null);
      live.controls.dispose();
      live.scene.environment = null;
      live.envTarget.dispose();
      live.pmrem.dispose();
      live.key.shadow.map?.dispose();
      disposeTree(live.scene as never);
      live.renderer.dispose();
      live.renderer.forceContextLoss();
    };
  }, [file, editKey]);

  useEffect(() => {
    const live = liveRef.current;
    if (live) setWireframeTree(live.scene as never, state.wireframe);
  }, [state.wireframe, state.status]);

  const applyView = useCallback((view: ViewPreset) => {
    const live = liveRef.current;
    if (live) {
      live.camera.up.set(0, 1, 0);
      live.camera.position.set(...presetOffset(view, live.distance));
      live.camera.lookAt(0, 0, 0);
      live.controls.target.set(0, 0, 0);
      live.controls.update();
    }
    dispatch({ type: 'view', view });
  }, []);

  const panelClass = narrow ? 'h-[88dvh] w-full rounded-t-2xl' : 'h-[min(80vh,720px)] w-full max-w-3xl rounded-2xl';
  const wrapClass = narrow ? 'items-end' : 'items-center justify-center p-4';
  const btn = (active: boolean) =>
    `min-h-10 rounded-lg border px-3 text-sm font-semibold transition-colors ${
      active ? 'border-sky-600 bg-sky-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
    }`;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      dir="rtl"
      className={`fixed inset-0 z-[1000] flex bg-slate-900/60 ${wrapClass}`}
      onPointerDown={stop}
      onPointerUp={stop}
      onDoubleClick={stop}
      onClick={stop}
      onWheel={stop}
      onKeyDown={(e) => { if (e.key === 'Escape') onCloseRef.current(); e.stopPropagation(); }}
    >
      <div className={`flex min-h-0 flex-col overflow-hidden bg-white shadow-2xl ${panelClass}`}>
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-2">
          <h2 className="min-w-0 truncate text-base font-bold text-slate-800">{title}</h2>
          <button ref={closeRef} type="button" onClick={() => onCloseRef.current()} className="min-h-10 shrink-0 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100">
            إغلاق
          </button>
        </div>
        <div ref={stageRef} className="relative min-h-0 flex-1 bg-slate-100" style={{ touchAction: 'none' }}>
          <canvas ref={canvasRef} role="img" aria-label={title} className="absolute inset-0 h-full w-full select-none" />
          {state.status === 'loading' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-100" aria-busy="true">
              <span className="text-sm text-slate-600">جاري تحميل النموذج...</span>
            </div>
          )}
          {state.status === 'error' && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-100 p-6 text-center">
              <span className="text-sm text-slate-700">تعذر فتح النموذج هنا. جرّب مرة أخرى بعد قليل.</span>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-slate-200 px-3 py-2">
          {VIEW_PRESETS.map((p) => (
            <button key={p} type="button" aria-pressed={state.view === p} onClick={() => applyView(p)} className={btn(state.view === p)}>
              {VIEW_LABELS_AR[p]}
            </button>
          ))}
          <button type="button" onClick={() => applyView('iso')} className={btn(false)}>
            إعادة الضبط
          </button>
          <button type="button" aria-pressed={state.wireframe} onClick={() => dispatch({ type: 'toggle-wireframe' })} className={btn(state.wireframe)}>
            سلك
          </button>
          <button type="button" aria-pressed={state.autoRotate} onClick={() => dispatch({ type: 'toggle-autorotate' })} className={btn(state.autoRotate)}>
            دوران تلقائي
          </button>
        </div>
        <p className="px-4 pb-2 text-xs text-slate-500">
          اسحب للدوران من أي زاوية. العجلة للتكبير، والزر الأيمن للتحريك. على الجوال: إصبع للدوران، وإصبعان للتكبير والتحريك.
        </p>
      </div>
    </div>,
    document.body,
  );
}
