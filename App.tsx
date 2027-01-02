import React, { useState, useCallback, useEffect, useRef, useReducer, useMemo } from 'react';
import { Icon } from './components/Icon';
import SmartBoard from './components/Board';
import Chat from './components/Chat';
import SettingsModal from './components/SettingsModal';
import BillingModal from './components/BillingModal';
import VisualizeTextModal from './components/VisualizeTextModal';
import PdfWorkspace from './components/PdfWorkspace';
import Onboarding from './components/Onboarding';
import SmartOnboarding from './components/SmartOnboarding';
import HomeScreen from './components/HomeScreen';
import BottomToolbar from './components/BottomToolbar';
import AISheet from './components/AISheet';
import { CloudBoardModal } from './components/CloudBoardModal';
import { readCloudToken, saveLegacyBoard, type CloudBinding } from './services/cloudBoards';
import SlideRail from './components/SlideRail';
import { ShellTopBar } from './components/shell/ShellTopBar';
import { CommandPalette } from './components/shell/CommandPalette';
import { ShortcutsSheet } from './components/shell/ShortcutsSheet';
import { StartScreen } from './components/shell/StartScreen';
import { ToastRegion, useToasts } from './components/shell/Toasts';
import { THEME_STORAGE_KEY, readThemeChoice, resolveTheme, toggledChoice } from './components/shell/theme';
import type { ThemeChoice } from './components/shell/theme';
import type { PaletteAction } from './components/shell/palette';
import { TeacherPersona, ToolType, ElementData, LessonDetail, ToolbarPosition, ChatMessage, KnowledgeDoc, LessonMode, TeachingMode, BoardMode, BoardTheme, SearchSource, aiLangOf, ProjectData } from './types';
import AtlasPanel from './components/AtlasPanel';
import SmartLabPanel from './components/SmartLabPanel';
import StudentPickerModal from './components/StudentPickerModal';
import GeometryToolsOverlay from './components/GeometryToolsModal';
import ScientificCalcModal from './components/ScientificCalcModal';
import { PIN_BY_ID } from './data/atlas';
import { ElementInfo, ELEMENT_BY_SYMBOL, ELEMENT_BY_NUMBER } from './data/periodic';
import { defaultInk, THEME_LIST } from './data/themes';
import type { SlideData } from './types';
import { speakText, cancelSpeech, setTtsMode } from './services/tts';
import { runAgentTurn, runLessonPlan, summarizeBoard, type AgentTurnInput } from './services/ai/teacherAgent/agent';
import { animationDuration, applyCameraSteps, TOUR_PAUSE_MS, userIsMoving, type CameraStep, type Viewport } from './services/ai/teacherAgent/camera';
import { insetsFor, fitContentFrame } from './services/ai/teacherAgent/motion/framing';
import { planTour, planSectionTour, sectionsOfPage } from './services/ai/teacherAgent/motion/shots';
import { wideFrame } from './services/ai/teacherAgent/motion/framing';
import { isNarrowBoard } from './services/ai/teacherAgent/layout';
import { BoardTracker, runShots, type BatchInfo } from './services/ai/teacherAgent/motion/runner';
import { planReplay, type ReplayPlan } from './services/ai/teacherAgent/motion/replay';
import { hidePointer, markEntrance, movePointer, pulseNode, setSpotlight } from './services/ai/teacherAgent/motion/pointer';
import { initialPlayer, nextSpeed, reducePlayer, type CameraMode } from './services/ai/teacherAgent/motion/playback';
import { prefersReducedMotion } from './services/ai/teacherAgent/motion/entrance';
import PlaybackBar from './services/ai/teacherAgent/motion/PlaybackBar';
import './services/ai/teacherAgent/motion/motion.css';
import { applyStudioActions } from './services/ai/teacherAgent/studio/boardAdapter';
import StudioSheet from './components/StudioSheet';
import { applyTourSteps, readSafeInsets } from './services/ai/teacherAgent/cameraTour';
import { agentFx, scheduleBeats, type FxBeat } from './services/ai/teacherAgent/agentFx';
import { registerBoardSafeInsets } from './services/ai/teacherAgent/boardInsets';
import { AgentFxLayer, AgentReturnChip } from './components/AgentFxLayer';
import { playMotions } from './services/ai/teacherAgent/mograph/runner';
import type { MotionRequest } from './services/ai/teacherAgent/mograph/motion';
import { createEffectsScheduler } from './services/ai/teacherAgent/effectsScheduler';

import type { AgentBoard, AgentEdge, AgentNode } from './services/ai/teacherAgent/executor';
import { generateImageWithPollinations } from './services/geminiService';
import { imageLoads } from './services/ai/teacherAgent/images';
import { generateLesson } from './services/ai/assistant';
import { searchWikipedia } from './services/search';
import { boardKey, canRedo, canUndo, emptyHistory, recordHistory, redoHistory, undoHistory, type BoardHistory } from './services/boardHistory';
import { useNodesState, useEdgesState, addEdge, useReactFlow, ReactFlowProvider } from 'reactflow';
import { useCursorSwarm, kindOf, nodeBoardRect, type SwarmItem } from './components/CursorSwarm';
import { SwarmDirector, swarmFrame, pickFocus, centreDistance, viewsEqual, FAR_BLOCK, WIDE_AFTER_MS, REGROUP_MS } from './services/ai/teacherAgent/motion/swarmCamera';
import type { Rect as BoardRect } from './services/ai/teacherAgent/layout';
import { AgentDock } from './components/shell/AgentDock';
import { AGENT_DEFAULT_WIDTH, getBoardSafeInsets, setShellLayout } from './components/shell/boardInsets';

/** Picture for the AI Teacher: shown only when the address really loads; otherwise a placeholder is placed. */
const resolveTeacherImage = async (description: string): Promise<string | null> => {
  const url = generateImageWithPollinations(description);
  return (await imageLoads(url)) ? url : null;
};

import type { Connection, Edge, Node } from 'reactflow';

type Slide = SlideData<Node<ElementData>, Edge>;
type BoardSnapshot = { nodes: Node<ElementData>[]; edges: Edge[] };

const THEME_IDS = THEME_LIST.map(t => t.id);

const AppContent: React.FC = () => {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const { screenToFlowPosition, getNodes, getViewport, setViewport } = useReactFlow();
  // Last time the member moved the board by hand. The camera stays still for a few seconds after that.
  const lastUserMoveAt = useRef<number | null>(null);
  // Set once the replay exists (below): a member's own move pauses a playing lesson.
  const pauseReplayRef = useRef<() => void>(() => {});
  // Camera tour timers, the time the tour ends, the steps to replay, and the effects still to play.
  const tourTimers = useRef<number[]>([]);
  const tourUntil = useRef(0);
  const lastTourSteps = useRef<CameraStep[]>([]);
  const [returnChip, setReturnChip] = useState(false);
  // The teacher's tour and effects run from the one safe-insets registration point (boardInsets).
  useEffect(() => { registerBoardSafeInsets(); }, []);
  // A hand move during a tour stops it and offers the way back to the teacher.
  const handleUserViewportMove = useCallback(() => {
    lastUserMoveAt.current = Date.now();
    pauseReplayRef.current();
    if (Date.now() < tourUntil.current) {
      tourTimers.current.forEach((t) => window.clearTimeout(t));
      tourTimers.current = [];
      tourUntil.current = 0;
      setReturnChip(true);
    }
  }, []);
  // What the member sees now, in pixels and in board units (for the teacher's view of the slide).
  const readView = useCallback(() => {
    const el = document.querySelector('.react-flow') as HTMLElement | null;
    const rect = el?.getBoundingClientRect();
    if (!rect || rect.width === 0) return undefined;
    return { viewport: getViewport(), screen: { w: rect.width, h: rect.height, insets: getBoardSafeInsets() } };
  }, [getViewport]);
  // Cursor swarm: an overlay that "draws" the AI Teacher's new elements. It only masks the DOM, never the state.
  const { controller: swarm, canvasRef: swarmCanvasRef, containerRef: boardBoxRef } = useCursorSwarm(getViewport);
  // Swarm camera (motion/swarmCamera.ts): follows the blocks the cursors are drawing now. Wide shot at page start and when the swarm is quiet.
  const swarmCamRef = useRef<{ dir: SwarmDirector | null; focus: BoardRect | null; pending: { rect: BoardRect; at: number } | null; idleAt: number | null; loop: number; last: number }>({ dir: null, focus: null, pending: null, idleAt: null, loop: 0, last: 0 });
  const swarmOnRef = useRef(true);
  const startSwarmLoop = useCallback((): void => {
    const cam = swarmCamRef.current;
    if (cam.loop) return;
    const frame = (now: number): void => {
      cam.loop = 0;
      const d = cam.dir;
      const v = readView();
      if (!d || !v) return;
      const dt = cam.last ? Math.min(0.1, (now - cam.last) / 1000) : 0;
      cam.last = now;
      if (userIsMoving(lastUserMoveAt.current, Date.now())) {
        // The member is in charge: the camera waits (4 s), then eases back from where they left it.
        d.sync(getViewport());
      } else {
        const insets = insetsFor(v.screen, aiOpenRef.current);
        const focus = pickFocus(cam.focus, swarm.activeRects(), v.screen, insets);
        if (focus === null) {
          // Between cursors while the swarm runs: hold the current block. Once it is quiet, pull back to wide.
          if (swarm.busy) cam.idleAt = null;
          else {
            if (cam.idleAt === null) cam.idleAt = now;
            if (cam.focus !== null && now - cam.idleAt >= WIDE_AFTER_MS) {
              cam.focus = null;
              d.setTarget(swarmFrame(null, v.screen, insets));
            }
          }
        } else {
          cam.idleAt = null;
          if (focus !== cam.focus) {
            const prev = cam.focus;
            cam.focus = focus;
            if (prev && centreDistance(prev, focus) > FAR_BLOCK) {
              // A far block: pass through the wide shot, then regroup on the new block.
              d.setTarget(swarmFrame(null, v.screen, insets));
              cam.pending = { rect: focus, at: now };
            } else {
              cam.pending = null;
              d.setTarget(swarmFrame(focus, v.screen, insets));
            }
          }
        }
        if (cam.pending && now - cam.pending.at >= REGROUP_MS) {
          d.setTarget(swarmFrame(cam.pending.rect, v.screen, insets));
          cam.pending = null;
        }
        const view = d.step(dt);
        if (!viewsEqual(view, getViewport())) setViewport(view, { duration: 0 });
      }
      if (swarm.busy || cam.pending || cam.focus !== null || (cam.dir && !cam.dir.settled())) cam.loop = requestAnimationFrame(frame);
    };
    cam.loop = requestAnimationFrame(frame);
  }, [swarm, readView, getViewport, setViewport]);
  // Camera direction. The AI Teacher's camera works like a film director: each batch becomes a shot list
  // (a wide establishing shot, a push-in on what was written, an eased pan, a pull-back to the wide view).
  // Full slide mode keeps the wide shot and moves only the pointer and the spotlight. Camera moves never touch
  // board data or the undo history. A member's own move stops the tour at once.
  const cameraModeRef = useRef<CameraMode>('cinematic');
  const aiOpenRef = useRef(false);
  const cancelTourRef = useRef<(() => void) | null>(null);
  const lastBatchRef = useRef<BatchInfo | null>(null);
  const boardTracker = useRef(new BoardTracker());
  const [player, dispatchPlayer] = useReducer(reducePlayer, initialPlayer);
  const playerRef = useRef(player);
  playerRef.current = player;
  const replayRef = useRef<ReplayPlan | null>(null);
  const clockRef = useRef<{ startedAt: number; from: number; speed: number } | null>(null);
  const resumeMsRef = useRef(0);

  const boardRoot = (): HTMLElement | null => document.querySelector('.react-flow') as HTMLElement | null;
  function replayPosition(): number {
    const c = clockRef.current;
    return c ? c.from + (performance.now() - c.startedAt) * c.speed : resumeMsRef.current;
  }
  const tourHooks = useCallback(() => ({
    read: () => getViewport(),
    apply: (v: Viewport) => setViewport(v, { duration: 0 }),
    pointer: (f: { x: number; y: number }, v: Viewport, ms: number) => { const el = boardRoot(); if (el) movePointer(el, f, v, ms); },
    pointerOff: () => { const el = boardRoot(); if (el) hidePointer(el); },
    isBlocked: () => userIsMoving(lastUserMoveAt.current, Date.now()),
  }), [getViewport, setViewport]);
  const stopTour = useCallback(() => {
    cancelTourRef.current?.();
    cancelTourRef.current = null;
    clockRef.current = null;
    const el = boardRoot();
    if (el) { setSpotlight(el, null); hidePointer(el); }
  }, []);
  const pauseReplay = useCallback(() => {
    if (!clockRef.current) return;
    resumeMsRef.current = replayPosition();
    stopTour();
    dispatchPlayer({ type: 'pause' });
  }, [stopTour]);
  pauseReplayRef.current = pauseReplay;

  // After a chat turn or a lesson page is written: the camera tours what is new.
  const runCamera = useCallback((steps: CameraStep[]) => {
    const batch = lastBatchRef.current;
    lastBatchRef.current = null;
    pauseReplay();
    stopTour();
    if (steps.length === 0 || userIsMoving(lastUserMoveAt.current, Date.now())) return;
    lastTourSteps.current = steps;
    // Plain block writes are followed by the swarm camera; explicit zoom or pan steps keep the shot list.
    if (swarmOnRef.current && cameraModeRef.current === 'cinematic' && !prefersReducedMotion() && steps.every((s) => s.kind !== 'zoom' && s.kind !== 'pan')) return;
    const v = readView();
    if (!v) return;
    const shots = planTour({
      steps,
      start: v.viewport,
      screen: v.screen,
      insets: insetsFor(v.screen, aiOpenRef.current),
      establish: !!batch?.startsPage,
      cinematic: cameraModeRef.current === 'cinematic',
      reduced: prefersReducedMotion(),
    });
    if (shots.length === 0) return;
    cancelTourRef.current = runShots(shots, { ...tourHooks(), speed: 1 });
  }, [readView, pauseReplay, stopTour, tourHooks]);

  // After a lesson is built: the camera visits each section in order, then a wide shot of the page.
  // A press on the board, a scroll or Escape skips the rest and lands on the wide shot.
  const startSectionTour = useCallback(() => {
    const v = readView();
    if (!v) return;
    const rects = getNodes().map((n) => {
      const style = (n.style ?? {}) as { width?: number; height?: number };
      return { x: n.position.x, y: n.position.y, w: n.width ?? style.width ?? 200, h: n.height ?? style.height ?? 120 };
    });
    const rtl = /[\u0600-\u06FF]/.test(document.body.innerText || '');
    const insets = insetsFor(v.screen, aiOpenRef.current);
    const shots = planSectionTour({
      sections: sectionsOfPage(rects, rtl),
      start: v.viewport,
      screen: v.screen,
      insets,
      reduced: prefersReducedMotion(),
      narrow: isNarrowBoard(),
    });
    if (shots.length === 0) return;
    stopTour();
    const hooks = tourHooks();
    const onPress = (): void => skipTour();
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') skipTour(); };
    // A visible Skip button for the tour (small, top-left, removed when the tour ends).
    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.id = 'tour-skip';
    skipBtn.textContent = 'تخطي الجولة';
    skipBtn.setAttribute('aria-label', 'تخطي الجولة');
    skipBtn.style.cssText = 'position:fixed;top:64px;left:12px;z-index:60;padding:6px 14px;border-radius:999px;border:1px solid #0F766E;background:#ffffff;color:#0F766E;font:600 14px system-ui,sans-serif;box-shadow:0 2px 8px rgba(15,23,42,0.18);cursor:pointer';
    skipBtn.addEventListener('click', (e) => { e.stopPropagation(); skipTour(); });
    document.body.appendChild(skipBtn);
    function finishTour(): void {
      skipBtn.remove();
      window.removeEventListener('pointerdown', onPress, true);
      window.removeEventListener('wheel', onPress, true);
      window.removeEventListener('keydown', onKey, true);
    }
    function skipTour(): void {
      cancelTourRef.current?.();
      cancelTourRef.current = null;
      finishTour();
      hooks.apply(wideFrame(v.screen, insets));
    }
    window.addEventListener('pointerdown', onPress, true);
    window.addEventListener('wheel', onPress, true);
    window.addEventListener('keydown', onKey, true);
    cancelTourRef.current = runShots(shots, { ...hooks, speed: 1, onEnd: finishTour });
  }, [readView, getNodes, stopTour, tourHooks]);

  // Lesson replay (Run Board): the current page's cards, in card order, are replayed with the same camera.
  function loadPlan(plan: ReplayPlan, beat: number): void {
    replayRef.current = plan;
    dispatchPlayer({ type: 'load', beatMs: plan.beatMs });
    dispatchPlayer({ type: 'seek', beat });
  }
  const buildReplay = useCallback((): ReplayPlan | null => {
    const v = readView();
    if (!v) return null;
    const items = getNodes().map((n) => {
      const data = n.data as { type?: unknown } | undefined;
      const style = (n.style ?? {}) as { width?: number; height?: number };
      return {
        id: n.id,
        kind: typeof data?.type === 'string' ? data.type : undefined,
        rect: { x: n.position.x, y: n.position.y, w: n.width ?? style.width ?? 200, h: n.height ?? style.height ?? 120 },
      };
    });
    return planReplay({
      items,
      start: v.viewport,
      screen: v.screen,
      insets: insetsFor(v.screen, aiOpenRef.current),
      cinematic: cameraModeRef.current === 'cinematic',
      reduced: prefersReducedMotion(),
    });
  }, [readView, getNodes]);
  const startReplay = useCallback((fromMs: number, speed: number) => {
    const plan = replayRef.current;
    if (!plan) return;
    stopTour();
    clockRef.current = { startedAt: performance.now(), from: fromMs, speed };
    dispatchPlayer({ type: 'play' });
    cancelTourRef.current = runShots(plan.shots, {
      ...tourHooks(),
      speed,
      fromMs,
      onShot: (index) => {
        const beat = plan.shotBeat[index];
        dispatchPlayer({ type: 'seek', beat });
        const el = boardRoot();
        if (el) {
          setSpotlight(el, plan.beatIds[beat] ?? null);
          const id = plan.shotId[index];
          if (id) pulseNode(el, id);
        }
      },
      onEnd: () => {
        clockRef.current = null;
        cancelTourRef.current = null;
        resumeMsRef.current = 0;
        const el = boardRoot();
        if (el) { setSpotlight(el, null); hidePointer(el); }
        dispatchPlayer({ type: 'end' });
      },
    });
  }, [stopTour, tourHooks]);
  const togglePlay = useCallback(() => {
    const status = playerRef.current.status;
    if (status === 'playing') { pauseReplay(); return; }
    if (replayRef.current && status !== 'ended') { startReplay(resumeMsRef.current, playerRef.current.speed); return; }
    const plan = buildReplay();
    if (!plan || plan.shots.length === 0) return;
    loadPlan(plan, 0);
    resumeMsRef.current = 0;
    startReplay(0, playerRef.current.speed);
  }, [pauseReplay, startReplay, buildReplay]);
  const skipBeat = useCallback((by: 1 | -1) => {
    const plan = replayRef.current;
    if (!plan) return;
    const target = Math.min(plan.beatStart.length - 1, Math.max(0, playerRef.current.beat + by));
    const at = plan.beatStart[target] ?? 0;
    resumeMsRef.current = at;
    if (playerRef.current.status === 'playing') startReplay(at, playerRef.current.speed);
    else dispatchPlayer({ type: 'seek', beat: target });
  }, [startReplay]);
  const restartReplay = useCallback(() => {
    const plan = buildReplay();
    if (!plan || plan.shots.length === 0) return;
    stopTour();
    loadPlan(plan, 0);
    resumeMsRef.current = 0;
    startReplay(0, playerRef.current.speed);
  }, [buildReplay, stopTour, startReplay]);
  const setCameraMode = useCallback((mode: CameraMode) => {
    cameraModeRef.current = mode;
    dispatchPlayer({ type: 'setCamera', mode });
    if (!replayRef.current) return;
    const wasPlaying = playerRef.current.status === 'playing';
    const beat = playerRef.current.beat;
    const plan = buildReplay();
    if (!plan) return;
    pauseReplay();
    loadPlan(plan, beat);
    resumeMsRef.current = plan.beatStart[beat] ?? 0;
    if (wasPlaying) startReplay(resumeMsRef.current, playerRef.current.speed);
  }, [buildReplay, pauseReplay, startReplay]);
  const cycleSpeed = useCallback(() => {
    const next = nextSpeed(playerRef.current.speed);
    dispatchPlayer({ type: 'setSpeed', speed: next });
    if (clockRef.current) startReplay(replayPosition(), next);
  }, [startReplay]);
  // The member asked to go back: replay the last tour from where they are now.
  const returnToAgent = useCallback(() => {
    lastUserMoveAt.current = null;
    runCamera(lastTourSteps.current);
  }, [runCamera]);
  // One scheduler for each turn: camera, effects beats and mograph motions all go through it (see effectsScheduler.ts).
  const fxScheduler = useMemo(() => createEffectsScheduler({
    reduced: () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  }), []);
  const playTurnFx = useCallback((turn: { camera?: CameraStep[]; beats?: FxBeat[]; motions?: MotionRequest[] }, newIds: string[]) => {
    fxScheduler.play({
      camera: turn.camera?.length ? () => { runCamera(turn.camera!); return null; } : undefined,
      beats: turn.beats,
      motions: turn.motions?.length ? (reduced) => {
        const board = document.querySelector('.react-flow') as HTMLElement | null;
        return board ? playMotions(turn.motions!, board, { reducedMotion: reduced }) : null;
      } : undefined,
    }, newIds);
  }, [fxScheduler, runCamera]);

  // App State
  const [activeTool, setActiveTool] = useState<ToolType>('pointer');
  const [view, setView] = useState<'home' | 'language-select' | 'board'>(() => {
    try {
      if (new URLSearchParams(window.location.search).get('studio') === '1') return 'board';
      if (localStorage.getItem('smartboard:return-to-board') === '1') {
        localStorage.removeItem('smartboard:return-to-board');
        return 'board';
      }
    } catch {
      // Storage may be unavailable; the home screen remains usable.
    }
    return 'home';
  });
  const [settings, setSettings] = useState<TeacherPersona>({ name: 'المعلّم الذكي', language: 'Arabic', aiLanguage: 'Arabic', subject: 'معلومات عامة', personality: 'Encouraging', voice: 'female', ttsMode: 'gemini' });
  const settingsHydrated = useRef(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem('smartboard_settings');
      if (saved) setSettings(prev => ({ ...prev, ...JSON.parse(saved) }));
    } catch (e) { console.warn('Settings restore failed', e); }
    settingsHydrated.current = true;
  }, []);
  useEffect(() => {
    if (!settingsHydrated.current) return;
    try { localStorage.setItem('smartboard_settings', JSON.stringify(settings)); }
    catch (e) { console.warn('Settings save failed', e); }
  }, [settings]);
  const isAr = settings.language.toLowerCase().startsWith('ar');
  const aiLang = aiLangOf(settings); // Language used by the AI Teacher (may differ from UI language)
  const aiIsAr = aiLang.toLowerCase().startsWith('ar');
  const [isMuted, setIsMuted] = useState(false);
  useEffect(() => { setTtsMode(settings.ttsMode || 'gemini'); }, [settings.ttsMode]);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isBillingOpen, setIsBillingOpen] = useState(false);
  const [isVisualizeModalOpen, setIsVisualizeModalOpen] = useState(false);
  const [isPdfOpen, setIsPdfOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  // While a whole lesson is built the chat folds to a strip (desktop) or a low peek (phone), so the board gets the height.
  const [isLessonBuilding, setIsLessonBuilding] = useState(false);
  const [chatExpanded, setChatExpanded] = useState(false);
  const chatCollapsed = isChatOpen && isLessonBuilding && !chatExpanded;
  aiOpenRef.current = isChatOpen;
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const closeChat = useCallback(() => setIsChatOpen(false), []);
  const [agentWidth, setAgentWidth] = useState(AGENT_DEFAULT_WIDTH);
  const [isPhone, setIsPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    const onChange = () => setIsPhone(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  // A docked panel takes its width from the board box; on phones the panel is a bottom sheet over the board.
  const sideWidth = isChatOpen && !isPhone ? agentWidth : 0;
  const [sheetFolded, setSheetFolded] = useState(false);
  useEffect(() => {
    setShellLayout({
      rtl: settings.language !== 'English',
      agentPlacement: !isChatOpen ? 'hidden' : isPhone ? 'bottom' : chatCollapsed ? 'hidden' : 'side',
      agentSize: agentWidth,
      sheetHeight: sheetFolded && isPhone ? 96 : Math.round(window.innerHeight * (isPhone ? 0.55 : 0.8)),
    });
  }, [isChatOpen, isPhone, agentWidth, settings.language, sheetFolded]);
  const [isCloudOpen, setIsCloudOpen] = useState(false);
  const [cloudBinding, setCloudBinding] = useState<CloudBinding | null>(null);
  const [cloudStatus, setCloudStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [isRunning, setIsRunning] = useState(false);
  // Leaving Run Board stops any lesson replay and clears the spotlight.
  useEffect(() => {
    if (!isRunning) { pauseReplayRef.current(); stopTour(); }
  }, [isRunning, stopTour]);

  // Setup Screen State
  const [customSubjects, setCustomSubjects] = useState<string[]>(['Mathematics', 'Physics', 'History', 'Biology', 'Literature', 'Programming']);
  const [newSubjectInput, setNewSubjectInput] = useState('');

  // AI & Chat State
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [lessonMode, setLessonMode] = useState<LessonMode>('full-lesson');
  const [durationMinutes, setDurationMinutes] = useState(10);
  const [audience, setAudience] = useState<'student' | 'class'>('class');
  const [aiSources, setAiSources] = useState<SearchSource[]>([]);
  const [aiProgress, setAiProgress] = useState('');
  const aiAbortRef = useRef<AbortController | null>(null);
  const [knowledgeDocs, setKnowledgeDocs] = useState<KnowledgeDoc[]>([]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem('smartboard_knowledge_docs');
      if (saved) setKnowledgeDocs(JSON.parse(saved));
    } catch (e) { console.warn('Knowledge restore failed', e); }
  }, []);
  useEffect(() => {
    try { localStorage.setItem('smartboard_knowledge_docs', JSON.stringify(knowledgeDocs)); }
    catch (e) { console.warn('Knowledge save failed', e); }
  }, [knowledgeDocs]);
  const [chatPrefill, setChatPrefill] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    { role: 'model', text: 'Welcome! I am your visual teaching assistant. What would you like to learn today?', timestamp: Date.now() }
  ]);

  // New Features State
  const [lessonDetail, setLessonDetail] = useState<LessonDetail>('brief');
  const [toolbarPosition, setToolbarPosition] = useState<ToolbarPosition>('top');
  const [isToolbarHidden, setIsToolbarHidden] = useState(false);
  
  // Pen Options
  const [penColor, setPenColor] = useState('#000000');
  const [penSize, setPenSize] = useState(6);

  // Board theme + shape + classroom panels
  const [boardTheme, setBoardTheme] = useState<BoardTheme>('white');
  const [activeShape, setActiveShape] = useState('rectangle');
  const [isAtlasOpen, setIsAtlasOpen] = useState(false);
  const [isLabOpen, setIsLabOpen] = useState(false);
  const [isWheelOpen, setIsWheelOpen] = useState(false);
  const [isGeometryOpen, setIsGeometryOpen] = useState(false);
  const [isCalcOpen, setIsCalcOpen] = useState(false);

  // Undo/Redo: one step per settled change to the board (see services/boardHistory.ts)
  const [history, setHistory] = useState<BoardHistory<BoardSnapshot>>(emptyHistory);
  const historyPending = history.present === null;

  // Slides / Board mode
  const [boardMode, setBoardMode] = useState<BoardMode>('infinite');
  const [slides, setSlides] = useState<Slide[]>([]);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const slideSyncLock = useRef(false);
  const boardHydrated = useRef(false);
  const [isOffline, setIsOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);

  // Follow the chosen language: Arabic is RTL, English is LTR.
  useEffect(() => {
    const isArabic = (settings.language || '').toLowerCase().startsWith('ar');
    document.documentElement.lang = isArabic ? 'ar' : 'en';
    document.documentElement.dir = isArabic ? 'rtl' : 'ltr';
  }, [settings.language]);
  // Toasts, command palette, shortcuts sheet, and the light/dark choice (stored; follows the device until chosen).
  const { toasts, push: pushToast, dismiss: dismissToast } = useToasts();
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>(() => {
    try { return readThemeChoice(localStorage.getItem(THEME_STORAGE_KEY)); } catch { return 'system'; }
  });
  const [systemDark, setSystemDark] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  const resolvedTheme = resolveTheme(themeChoice, systemDark);
  const toggleTheme = useCallback(() => {
    const next = toggledChoice(resolvedTheme);
    setThemeChoice(next);
    try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch (e) { console.warn('Theme save failed', e); }
  }, [resolvedTheme]);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const onChange = () => setSystemDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  // Ctrl/Cmd+K opens the command list; "?" opens the shortcuts sheet (not while typing).
  // Only on the board: the palette is not rendered on the start and onboarding screens,
  // so a toggle there would leave it open the moment the board appears.
  useEffect(() => {
    if (view !== 'board') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPaletteOpen(v => !v);
        return;
      }
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (e.key === '?' && !typing && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setIsShortcutsOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view]);

  // Follow the chosen language: Arabic is RTL, English is LTR.
  useEffect(() => {
    const isArabic = (settings.language || '').toLowerCase().startsWith('ar');
    document.documentElement.lang = isArabic ? 'ar' : 'en';
    document.documentElement.dir = isArabic ? 'rtl' : 'ltr';
  }, [settings.language]);

  useEffect(() => {
    const goOnline = () => { setIsOffline(false); pushToast('success', isAr ? 'رجع الاتصال بالإنترنت' : 'Back online'); };
    const goOffline = () => { setIsOffline(true); pushToast('error', isAr ? 'انقطع الاتصال بالإنترنت' : 'You are offline'); };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => { window.removeEventListener('online', goOnline); window.removeEventListener('offline', goOffline); };
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('smartboard_board_snapshot');
      if (saved) {
        const snapshot = JSON.parse(saved);
        if (Array.isArray(snapshot.nodes)) setNodes(snapshot.nodes);
        if (Array.isArray(snapshot.edges)) setEdges(snapshot.edges);
      }
    } catch (e) { console.warn('Offline board restore failed', e); }
    // The restored board is the starting point, not something to undo back to.
    setHistory(emptyHistory());
    boardHydrated.current = true;
  }, [setNodes, setEdges]);

  useEffect(() => {
    if (!boardHydrated.current) return;
    try { localStorage.setItem('smartboard_board_snapshot', JSON.stringify({ nodes, edges, savedAt: Date.now() })); }
    catch (e) { console.warn('Offline board save failed', e); }
  }, [nodes, edges]);

  // Record each settled change to the board as one undo step. A drag in progress is
  // recorded once, when it ends. Undo/redo set the board to a recorded state, which
  // then matches `present` and is not recorded again.
  useEffect(() => {
    if (nodes.some((node) => node.dragging)) return;
    setHistory((h) => recordHistory(h, { nodes, edges }, (a, b) => boardKey(a.nodes, a.edges) === boardKey(b.nodes, b.edges)));
  }, [nodes, edges, historyPending]);

  const handleUndo = useCallback(() => {
    const next = undoHistory(history);
    if (next === history || next.present === null) return;
    setHistory(next);
    setNodes(next.present.nodes);
    setEdges(next.present.edges);
  }, [history, setNodes, setEdges]);

  const handleRedo = useCallback(() => {
    const next = redoHistory(history);
    if (next === history || next.present === null) return;
    setHistory(next);
    setNodes(next.present.nodes);
    setEdges(next.present.edges);
  }, [history, setNodes, setEdges]);
  
  // Set language and direction on root element
  useEffect(() => {
    const lang = settings.language.toLowerCase();
    if (lang.startsWith('ar')) {
        document.documentElement.lang = 'ar';
        document.documentElement.dir = 'rtl';
    } else {
        document.documentElement.lang = lang;
        document.documentElement.dir = 'ltr';
    }
  }, [settings.language]);

  // Load board preferences (theme, shape) from LocalStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('smartboard_prefs');
      if (saved) {
        const prefs = JSON.parse(saved);
        if (THEME_IDS.includes(prefs.theme)) setBoardTheme(prefs.theme);
        if (typeof prefs.shape === 'string') {
          const known = ['rectangle','ellipse','circle','triangle','diamond','hexagon','line','arrow'];
          if (known.includes(prefs.shape)) setActiveShape(prefs.shape);
        }
        if (typeof prefs.penColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(prefs.penColor)) setPenColor(prefs.penColor);
        if (typeof prefs.penSize === 'number' && prefs.penSize >= 2 && prefs.penSize <= 24) setPenSize(prefs.penSize);
      }
    } catch (e) { console.error('Failed to load board prefs', e); }
  }, []);

  // Persist board preferences
  useEffect(() => {
    try { localStorage.setItem('smartboard_prefs', JSON.stringify({ theme: boardTheme, shape: activeShape, penColor, penSize })); }
    catch (e) { /* ignore */ }
  }, [boardTheme, activeShape, penColor, penSize]);

  // Load Custom Subjects from LocalStorage
  useEffect(() => {
    const saved = localStorage.getItem('smartboard_subjects');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setCustomSubjects(prev => Array.from(new Set([...prev, ...parsed])));
      } catch (e) {
        console.error("Failed to load custom subjects", e);
      }
    }
  }, []);

  const handleAddSubject = () => {
    if (newSubjectInput.trim()) {
      const updatedSubjects = [...customSubjects, newSubjectInput.trim()];
      // Remove duplicates
      const uniqueSubjects = Array.from(new Set(updatedSubjects));
      setCustomSubjects(uniqueSubjects);
      setSettings(s => ({ ...s, subject: newSubjectInput.trim() }));
      localStorage.setItem('smartboard_subjects', JSON.stringify(uniqueSubjects));
      setNewSubjectInput('');
    }
  };

  // --- Core Handlers ---
  const onConnect = useCallback((params: Connection | Edge) => setEdges((eds) => addEdge(params, eds)), [setEdges]);
  const handleDeleteNode = useCallback((id: string) => { setNodes((nds) => nds.filter((n) => n.id !== id)); setEdges((eds) => eds.filter((e) => e.source !== id && e.target !== id)); }, [setNodes, setEdges]);
  const handleEditNode = useCallback((id: string, newData: Partial<ElementData>) => {
      setNodes((nds) => nds.map(n => n.id === id ? { ...n, data: { ...n.data, ...newData } } : n));
  }, [setNodes]);
  const onAddSketch = useCallback((sketchNode: Node) => setNodes((nds) => [...nds, sketchNode]), [setNodes]);
  const handleClearBoard = useCallback(() => {
    if (window.confirm("Are you sure you want to clear the entire board? This action cannot be undone.")) {
      setNodes([]);
      setEdges([]);
    }
  }, [setNodes, setEdges]);

  // --- Slides / Board Mode ---
  const currentSlide = slides.length > 0 && boardMode === 'slides'
    ? slides[Math.min(Math.max(currentSlideIndex, 0), slides.length - 1)]
    : undefined;

  // When in slides mode, edit ops should target the active slide's stored content.
  const switchBoardMode = useCallback((mode: BoardMode) => {
    if (mode === boardMode) return;
    if (mode === 'slides') {
      // Seed slide 0 from current board if no slides yet.
      setSlides(prev => {
        if (prev.length > 0) return prev;
        return [{
          id: 'slide-' + Date.now(),
          name: 'الشريحة 1 / Slide 1',
          nodes: [...nodes],
          edges: [...edges],
        }];
      });
      setCurrentSlideIndex(0);
    } else {
      // Going back to infinite
    }
    setBoardMode(mode);
  }, [boardMode, nodes, edges]);

  // A page switch fits the whole page: every block is in view, clear of the toolbar and the chat dock.
  const frameOnSwitch = useCallback((ns: Node<ElementData>[]) => {
    const ids = new Set(ns.map((n) => n.id));
    // A page switch ends any camera tour and the swarm's running shot, so nothing pulls the view back.
    stopTour();
    const cam = swarmCamRef.current;
    cam.dir = null;
    cam.focus = null;
    cam.pending = null;
    cam.idleAt = null;
    const fit = (): void => {
      const v = readView();
      const live = getNodes().filter((n) => ids.has(n.id));
      if (!v || live.length === 0) return;
      const rects = live.map((n) => {
        const st = (n.style ?? {}) as { width?: number; height?: number };
        return { x: n.position.x, y: n.position.y, w: n.width ?? st.width ?? 240, h: n.height ?? st.height ?? 140 };
      });
      const ins = insetsFor(v.screen, aiOpenRef.current);
      const vp = fitContentFrame(rects, v.screen, { ...ins, bottom: Math.max(ins.bottom, 140) });
      if (vp) setViewport(vp, { duration: 0 });
    };
    // Wait for the flow to measure the new nodes, then fit their real sizes; fit again once the layout settles.
    window.setTimeout(fit, 160);
    window.setTimeout(fit, 600);
  }, [readView, getNodes, setViewport, stopTour]);

  // Load slide content when switching slides in slides mode.
  const loadSlide = useCallback((index: number) => {
    if (index < 0 || index >= slides.length) return;
    const target = slides[index];
    slideSyncLock.current = true;
    setNodes(target.nodes);
    setEdges(target.edges);
    setCurrentSlideIndex(index);
    setHistory(emptyHistory());
    frameOnSwitch(target.nodes as unknown as Node<ElementData>[]);
    setTimeout(() => { slideSyncLock.current = false; }, 0);
  }, [slides, setNodes, setEdges, frameOnSwitch]);

  const addSlide = useCallback(() => {
    const next: Slide[] = [...slides, {
      id: 'slide-' + Date.now(),
      name: `الشريحة ${slides.length + 1} / Slide ${slides.length + 1}`,
      nodes: [],
      edges: [],
    }];
    setSlides(next);
    slideSyncLock.current = true;
    setNodes([]);
    setEdges([]);
    setCurrentSlideIndex(next.length - 1);
    setHistory(emptyHistory());
    setTimeout(() => { slideSyncLock.current = false; }, 0);
  }, [slides, setNodes, setEdges]);

  const deleteSlide = useCallback((index: number) => {
    if (slides.length <= 1) {
      alert(isAr ? 'يبقى على الأقل شريحة واحدة' : 'Keep at least one slide');
      return;
    }
    const next = slides.filter((_, i) => i !== index);
    setSlides(next);
    if (index === currentSlideIndex) {
      const targetIndex = Math.min(index, next.length - 1);
      const target = next[targetIndex];
      slideSyncLock.current = true;
      setNodes(target.nodes);
      setEdges(target.edges);
      setCurrentSlideIndex(targetIndex);
      setHistory(emptyHistory());
      setTimeout(() => { slideSyncLock.current = false; }, 0);
    } else if (index < currentSlideIndex) {
      setCurrentSlideIndex(i => i - 1);
    }
  }, [slides, currentSlideIndex, setNodes, setEdges, isAr]);


  // Persist live board edits into the active slide while in slides mode.
  useEffect(() => {
    if (boardMode !== 'slides' || slideSyncLock.current) return;
    if (slides.length === 0) return;
    const index = Math.min(Math.max(currentSlideIndex, 0), slides.length - 1);
    setSlides(prev => {
      const cur = prev[index];
      if (!cur) return prev;
      return prev.map((s, i) =>
        i === index ? { ...s, nodes: [...nodes], edges: [...edges] } : s
      );
    });
  }, [nodes, edges, boardMode, currentSlideIndex, slides.length]);


  useEffect(() => { 
      (window as any).deleteNode = handleDeleteNode; 
      (window as any).updateNodeData = handleEditNode;
      (window as any).isPointerTool = () => activeTool === 'pointer';
  }, [handleDeleteNode, handleEditNode, activeTool]);
  
  // --- UI Handlers ---
  const handlePaneClick = useCallback((event: React.MouseEvent) => {
      if (['add-note', 'add-text', 'add-shape', 'add-ruler'].includes(activeTool)) {
          const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
          const id = `manual-${Date.now()}`;
          const typeMap: { [key: string]: 'note' | 'text' | 'shape' | 'ruler' } = { 
              'add-note': 'note', 
              'add-text': 'text', 
              'add-shape': 'shape',
              'add-ruler': 'ruler',
          };
          // A drag-draw just committed inside Board (avoid double-add)
          const lastDrag: number = (window as any).__lastShapeDragCommit || 0;
          const isShapeDragTick = Date.now() - lastDrag < 600;
          if (activeTool === 'add-shape' && isShapeDragTick) return;

          const dataMap: any = {
            'add-note': { content: 'New Note', color: '#fff740' },
            'add-text': { text: 'Type something...', color: '#333' },
            'add-shape': (() => {
              if (activeShape === 'line' || activeShape === 'arrow') return null;
              return { shapeType: activeShape, color: penColor || '#a8e6cf', width: 150, height: 110 };
            })(),
            'add-ruler': { width: 400, height: 50, rotation: 0 },
          };
          if (activeTool === 'add-shape' && !dataMap['add-shape']) return;
          const newNode: Node = { id, type: typeMap[activeTool], position, data: { id, type: typeMap[activeTool], ...dataMap[activeTool] }};
          setNodes((nds) => [...nds, newNode]);
      }
  }, [activeTool, activeShape, penColor, screenToFlowPosition, setNodes]);
  
  const handleToolCall = useCallback(async (name: string, args: any, originalMessage: string) => {
      const id = args.id;
      if (!id && !['connect', 'newBoard', 'setTheme', 'openPdf', 'openScience', 'openAtlas'].includes(name)) {
        console.error("Tool call received without an ID:", name, args);
        return;
      }

      const defaultPos = { x: 800 + Math.random() * 200 - 100, y: 450 + Math.random() * 100 - 50};
      let textToSpeak = "";

      switch (name) {
        case 'newBoard':
            textToSpeak = String(args.title || '');
            setNodes([]);
            setEdges([]);
            setSlides([]);
            setCurrentSlideIndex(0);
            setBoardMode('infinite');
            if (args.title) setSettings(prev => ({ ...prev, topic: String(args.title) }));
            break;

        case 'setTheme':
            if (THEME_IDS.includes(String(args.theme) as BoardTheme)) setBoardTheme(String(args.theme) as BoardTheme);
            break;

        case 'openPdf':
            setIsPdfOpen(true);
            break;

        case 'openScience':
            setIsLabOpen(true);
            break;

        case 'openAtlas':
            setIsAtlasOpen(true);
            break;

        case 'duplicate': {
            const source = getNodes().find(n => n.id === args.id);
            if (!source) break;
            const newId = `copy-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            const copy = structuredClone(source);
            copy.id = newId;
            copy.position = {
                x: typeof args.x === 'number' ? args.x : source.position.x + 32,
                y: typeof args.y === 'number' ? args.y : source.position.y + 32,
            };
            copy.data = { ...(source.data as Record<string, unknown>), id: newId };
            setNodes(nds => [...nds, copy]);
            textToSpeak = isAr ? 'تم نسخ العنصر.' : 'Element copied.';
            break;
        }

        case 'connect':
            setEdges(eds => addEdge({
                id: `edge-${args.from}-${args.to}-${Math.random()}`,
                source: args.from,
                target: args.to,
                type: 'smoothstep',
                animated: true,
                label: args.label,
                style: { strokeWidth: 2 }
            }, eds));
            break;

        case 'addComparison':
            textToSpeak = args.title;
            setNodes(nds => [...nds, { id, type: 'comparison', position: { x: args.x || defaultPos.x, y: args.y || defaultPos.y }, data: { ...args, type: 'comparison' } }]);
            break;

        case 'addMindMap': {
          textToSpeak = args.title;
          const { title, nodes: mindMapNodes, x, y } = args;
          const centerX = x || defaultPos.x;
          const centerY = y || defaultPos.y;
          const rootId = id;

          const newFlowNodes: Node[] = [];
          const newFlowEdges: Edge[] = [];
          
          newFlowNodes.push({
            id: rootId,
            type: 'note',
            position: { x: centerX - 112, y: centerY - 70 },
            data: { id: rootId, type: 'note', content: title, color: '#d1c4e9', style: 'bold' }
          });
          
          if (mindMapNodes && mindMapNodes.length > 0) {
              const childCount = mindMapNodes.length;
              const radius = Math.max(250, childCount * 45);
              const angleStep = (2 * Math.PI) / childCount;

              mindMapNodes.forEach((node: { id: string, label: string }, index: number) => {
                  const angle = index * angleStep - (Math.PI / 2);
                  const nodeX = centerX + radius * Math.cos(angle) - 112; 
                  const nodeY = centerY + radius * Math.sin(angle) - 70;
                  const nodeId = `${rootId}-${node.id}`;
                  newFlowNodes.push({
                      id: nodeId,
                      type: 'note',
                      position: { x: nodeX, y: nodeY },
                      data: { id: nodeId, type: 'note', content: node.label, color: '#c5cae9' }
                  });
                  newFlowEdges.push({
                      id: `edge-${rootId}-${nodeId}`,
                      source: rootId,
                      target: nodeId,
                      type: 'smoothstep',
                      animated: true,
                  });
              });
          }
          
          setNodes(nds => [...nds, ...newFlowNodes]);
          setEdges(eds => [...eds, ...newFlowEdges]);
          break;
        }
        case 'addNote':
            textToSpeak = args.content;
            setNodes(nds => [...nds, { id, type: 'note', position: { x: args.x || defaultPos.x, y: args.y || defaultPos.y }, data: { ...args, type: 'note' } }]);
            break;
        case 'addText':
            textToSpeak = args.text;
            setNodes(nds => [...nds, { id, type: 'text', position: { x: args.x || defaultPos.x, y: args.y || defaultPos.y }, data: { ...args, type: 'text' } }]);
            break;
        case 'update': {
            const patch: Record<string, unknown> = {};
            if (args.text != null) patch.text = args.text;
            if (args.content != null) patch.content = args.content;
            if (args.title != null) patch.title = args.title;
            if (args.color != null) patch.color = args.color;
            if (Array.isArray(args.items)) patch.items = args.items;
            textToSpeak = String(patch.text || patch.content || patch.title || 'Updated');
            const hasX = typeof args.x === 'number';
            const hasY = typeof args.y === 'number';
            setNodes(nds => nds.map(n =>
                n.id === args.id ? {
                    ...n,
                    position: hasX || hasY ? { x: hasX ? args.x : n.position.x, y: hasY ? args.y : n.position.y } : n.position,
                    data: { ...(n.data as any), ...patch },
                } : n
            ));
            break;
        }
        case 'remove':
            textToSpeak = 'Removed'.split(' ')[0];
            setNodes(nds => nds.filter(n => n.id !== args.id));
            setEdges(eds => eds.filter(e => e.source !== args.id && e.target !== args.id));
            break;
        case 'addImage':
            const imageUrl = generateImageWithPollinations(args.description);
            const imageNode: Node<ElementData> = {
                id,
                type: 'image',
                position: { x: args.x || defaultPos.x, y: args.y || defaultPos.y },
                data: { ...args, type: 'image', url: imageUrl }
            };
            setNodes(nds => [...nds, imageNode]);
            break;
        default: {
             const typeMap: { [key: string]: string } = {
                 'addList': 'list',
                 'addWordArt': 'wordArt',
                 'addShape': 'shape',
                 'addCode': 'code',
                 'addEquation': 'equation',
                 'addTable': 'table',
                 'addSticky': 'sticky',
                 'addArrow': 'arrow',
                 'addLine': 'line',
                 'addDiagram': 'diagram',
                 'addFlowchart': 'flowchart',
                 'addTimeline': 'timeline',
                 'addAtlas': 'atlas',
                 'addPeriodic': 'periodic',
             };
             const nodeType = typeMap[name];
             if(nodeType) {
                const data: Record<string, unknown> = { ...args, type: nodeType };
                if ((name === 'addFlowchart' || name === 'addDiagram') && Array.isArray(args.nodes)) {
                  data.graphNodes = args.nodes;
                }
                if (name === 'addFlowchart' && Array.isArray(args.edges)) {
                  data.graphEdges = args.edges;
                }
                if (name === 'addTimeline') {
                  data.graphNodes = Array.isArray(args.events) ? args.events : args.graphNodes;
                }
                if (name === 'addArrow') {
                  data.points = [
                    { x: args.x1 ?? 0, y: args.y1 ?? 0 },
                    { x: args.x2 ?? 120, y: args.y2 ?? 0 },
                  ];
                }
                if (name === 'addLine') {
                  data.x1 = args.x1 ?? 0; data.y1 = args.y1 ?? 0;
                  data.x2 = args.x2 ?? 120; data.y2 = args.y2 ?? 0;
                }
                if (name === 'addPeriodic') {
                  const el = typeof args.elementNumber === 'number'
                    ? ELEMENT_BY_NUMBER[Number(args.elementNumber)]
                    : ELEMENT_BY_SYMBOL[String(args.symbol || '').trim().replace(/[0-9]/g, '')];
                  data.elementNumber = el ? el.n : 1;
                  data.title = el ? (aiIsAr ? el.ar : el.name) : args.title;
                  data.language = aiLang;
                }
                if (name === 'addAtlas' && args.regionId) {
                  data.regionId = String(args.regionId);
                  if (!data.title) data.title = args.regionId;
                }
                setNodes(nds => [...nds, { id, type: nodeType, position: { x: args.x || defaultPos.x, y: args.y || defaultPos.y }, data }]);
                if (args.content) textToSpeak = args.content;
                if (args.text) textToSpeak = args.text;
                if (args.title) textToSpeak = args.title;
             } else {
                console.warn(`Unhandled tool call: ${name}`);
             }
             break;
        }
      }

      if (textToSpeak) {
        speakText(textToSpeak, aiLang, isMuted);
      }
  }, [setNodes, setEdges, getNodes, settings, aiLang, isMuted]);

  const handlePdfDocAdded = useCallback((doc: KnowledgeDoc) => {
    setKnowledgeDocs(prev => [...prev.filter(d => d.id !== doc.id), doc]);
    (window as any).__smartboardPdfText = doc.text;
    (window as any).__smartboardPdfPages = Array.from({ length: doc.pages || 0 }, (_, i) => i + 1);
  }, []);

  const handlePdfSendPage = useCallback((url: string, title: string, x?: number, y?: number) => {
    const id = 'pdf-' + Date.now();
    setNodes(nds => [...nds, {
      id,
      type: 'image',
      position: { x: x || 200, y: y || 150 },
      data: { id, type: 'image', url, title, width: 540, height: 380 },
    }]);
    setIsPdfOpen(false);
  }, [setNodes]);

  // --- Atlas: place a region map on the board ---
  const handleAtlasPlace = useCallback((regionId: string, title: string, opts?: { pins?: string[]; countries?: string[] }) => {
    const id = 'atlas-' + Date.now();
    setNodes(nds => [...nds, {
      id,
      type: 'atlas',
      position: { x: 200, y: 150 },
      data: {
        id,
        type: 'atlas',
          regionId,
          title,
          selectedCountries: opts?.countries,
        description: opts?.pins?.length
          ? (isAr ? 'المناطق المحددة: ' : 'Selected: ') + opts.pins.map(p => {
              const pin = PIN_BY_ID[p];
              return pin ? (isAr ? pin.nameAr : pin.nameEn) : p;
            }).join('، ')
          : undefined,
      },
    }]);
    setIsAtlasOpen(false);
  }, [setNodes, isAr]);

  // --- Smart Lab: place element card ---
  const handlePlaceElement = useCallback((el: ElementInfo) => {
    const id = 'el-' + Date.now();
    setNodes(nds => [...nds, {
      id,
      type: 'periodic',
      position: { x: 150 + Math.random() * 60, y: 120 + Math.random() * 60 },
      data: {
        id,
        type: 'periodic',
        elementNumber: el.n,
        language: aiLang,
      },
    }]);
  }, [setNodes, aiLang]);

  // --- Smart Lab: place balanced reaction (as an equation node) ---
  const handlePlaceReaction = useCallback((title: string, lhs: string[], rhs: string[]) => {
    const id = 'eq-' + Date.now();
    const lhsStr = lhs.join(' + ');
    const rhsStr = rhs.join(' + ');
    setNodes(nds => [...nds, {
      id,
      type: 'equation',
      position: { x: 180, y: 160 },
      data: {
        id,
        type: 'equation',
        latex: `${lhsStr} \\rightarrow ${rhsStr}`,
        title,
      },
    }]);
    setIsLabOpen(false);
  }, [setNodes]);

  // --- Smart Lab: place a text list ---
  const handlePlaceLabText = useCallback((title: string, items: string[]) => {
    const id = 'list-' + Date.now();
    setNodes(nds => [...nds, {
      id,
      type: 'list',
      position: { x: 160, y: 160 },
      data: { id, type: 'list', title, items, color: '#EDE7F6' },
    }]);
  }, [setNodes]);

const submitPromptToAI = useCallback(async (prompt: string, mode?: LessonMode) => {
    const nextMode = mode || lessonMode;
    cancelSpeech();
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    const userMsg: ChatMessage = { role: 'user', text: prompt, timestamp: Date.now() };
    setChatMessages(prev => [...prev, userMsg]);
    setIsAiLoading(true);
    setAiProgress('');

    try {
      const selected = nodes.filter((n: Node) => (n as any).selected).map((n: Node) => {
        const d = (n.data as any) || {};
        return {
          id: n.id,
          type: String(d?.type || 'note'),
          text: d?.text as string | undefined,
          title: d?.title as string | undefined,
          items: d?.items as string[] | undefined,
          content: d?.content as string | undefined,
          hasMapStrokes: (d?.type === 'atlas' && Array.isArray(d?.sketches) && d.sketches.length > 0) ? d.sketches.length : undefined,
        };
      });

      const allNodes = nodes.map((n: Node) => {
        const d = (n.data as any) || {};
        let out = d.text || d.title || d.content || '';
        if (d.type === 'atlas' && Array.isArray(d?.sketches) && d.sketches.length > 0) {
          out = `${out} (map has ${d.sketches.length} teacher annotation stroke(s) drawn on it — be aware when guiding)`;
        }
        return out;
      }).filter(Boolean);
      const boardSummary = allNodes.length > 0 ? allNodes.slice(0, 8).join(' | ') : undefined;

      const pdfText = (window as any).__smartboardPdfText as string | undefined;
      const pdfPages = (window as any).__smartboardPdfPages as number[] | undefined;

      const searchable = new Set<LessonMode>(['full-lesson', 'full-board', 'revision', 'activities', 'explain', 'simplify', 'expand', 'summarize', 'questions', 'solve']);
      const sources = searchable.has(nextMode) ? await searchWikipedia(prompt, aiLang) : [];
      setAiSources(sources);

      const responseText = await generateLesson({
        mode: nextMode,
        prompt,
        settings,
        detail: lessonDetail,
        knowledgeDocs,
        boardSummary,
        selectedElements: selected.length > 0 ? selected : undefined,
        pdfText,
        pdfPages,
        durationMinutes,
        audience,
        sources,
      }, handleToolCall, (speech: string) => speakText(speech, aiLang, isMuted), {
        signal: controller.signal,
        onProgress: (text) => setAiProgress(text),
      });

      if (responseText) {
        const aiMsg: ChatMessage = { role: 'model', text: responseText, timestamp: Date.now() };
        setChatMessages(prev => [...prev, aiMsg]);
      } else {
        const aiMsg: ChatMessage = { role: 'model', text: aiIsAr ? 'تم.' : 'Done.', timestamp: Date.now() };
        setChatMessages(prev => [...prev, aiMsg]);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setChatMessages(prev => [...prev, { role: 'model', text: aiIsAr ? 'تم إيقاف الوكيل. ما تم رسمه محفوظ.' : 'Agent stopped. Everything drawn so far is kept.', timestamp: Date.now() }]);
        return;
      }
      pushToast('error', aiIsAr ? 'تعذّر الرد من المعلم الذكي. حاول مرة أخرى.' : 'The AI teacher could not reply. Try again.');
      const errorMsg: ChatMessage = { role: 'model', text: `An error occurred: ${err.message || 'Please try again.'}`, timestamp: Date.now() };
      setChatMessages(prev => [...prev, errorMsg]);
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
        setIsAiLoading(false);
        setAiProgress('');
      }
    }
  }, [lessonMode, settings, aiLang, aiIsAr, lessonDetail, knowledgeDocs, nodes, handleToolCall, durationMinutes, audience, isMuted]);

  const handleStopAI = useCallback(() => {
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    cancelSpeech();
    setIsAiLoading(false);
    setAiProgress('');
  }, []);

  // --- AI Teacher agent: board operator (see services/ai/teacherAgent) ---
  const buildAgentBoard = useCallback((): AgentBoard => {
    if (boardMode === 'slides' && slides.length > 0) {
      const active = Math.min(Math.max(currentSlideIndex, 0), slides.length - 1);
      return {
        active,
        pages: slides.map((s, i) => ({
          id: s.id,
          name: s.name,
          nodes: (i === active ? nodes : s.nodes) as unknown as AgentNode[],
          edges: (i === active ? edges : s.edges) as unknown as AgentEdge[],
        })),
      };
    }
    return {
      active: 0,
      pages: [{
        id: 'page-1',
        name: aiIsAr ? 'الصفحة 1' : 'Page 1',
        nodes: nodes as unknown as AgentNode[],
        edges: edges as unknown as AgentEdge[],
      }],
    };
  }, [boardMode, slides, currentSlideIndex, nodes, edges, aiIsAr]);

  // Latest board nodes for diffing a batch (the batch callbacks run between renders).
  const agentNodesRef = useRef<Node<ElementData>[]>(nodes);
  agentNodesRef.current = nodes;

  // Cursor swarm for the nodes a batch added. Called after the state commit, so the nodes exist in the DOM by then.
  swarmOnRef.current = settings.swarmEffect !== false;
  const swarmBatch = useCallback((prevIds: Set<string>, pageNodes: Node<ElementData>[]) => {
    if (settings.swarmEffect === false) return;
    const establish = !!lastBatchRef.current?.startsPage;
    const added = pageNodes.filter((n) => !prevIds.has(n.id)).slice(0, 80);
    if (added.length === 0) return;
    const items: SwarmItem[] = added.map((n) => {
      const kind = kindOf((n as { type?: string }).type);
      const rect = nodeBoardRect(n as unknown as { position: { x: number; y: number }; width?: number | null; height?: number | null; data?: unknown });
      const pts = (n.data as unknown as { points?: { x: number; y: number }[] }).points;
      const path = kind === 'connector' && pts ? pts.map((p) => ({ x: n.position.x + p.x, y: n.position.y + p.y })) : null;
      return { id: n.id, kind, rect, path };
    });
    const view = readView();
    if (view && cameraModeRef.current === 'cinematic' && !prefersReducedMotion()) {
      const cam = swarmCamRef.current;
      if (!cam.dir) cam.dir = new SwarmDirector(view.viewport);
      if (!cam.loop) cam.dir.sync(view.viewport);
      // Anticipation: the camera starts toward the first block before its first cursor arrives.
      cam.focus = establish ? null : items[0].rect;
      cam.idleAt = null;
      cam.pending = null;
      cam.last = 0;
      cam.dir.setTarget(swarmFrame(cam.focus, view.screen, insetsFor(view.screen, aiOpenRef.current)));
      startSwarmLoop();
    }
    requestAnimationFrame(() => requestAnimationFrame(() => swarm.build(items)));
  }, [settings.swarmEffect, swarm, readView, startSwarmLoop]);

  // One batch = one setNodes + one setEdges in the same tick, so undo reverts the whole batch.
  // A batch that adds pages turns the board into slides; undo history restarts there (stated limitation).
  const applyAgentBoard = useCallback((next: AgentBoard) => {
    // What is new on this page animates in; the camera that follows opens on a wide shot when a page starts.
    const batch = boardTracker.current.take(next, getNodes().map((n) => n.id));
    lastBatchRef.current = batch;
    requestAnimationFrame(() => { const el = boardRoot(); if (el && batch.fresh.length) markEntrance(el, batch.fresh); });
    const active = next.pages[next.active];
    const previousPageCount = boardMode === 'slides' && slides.length > 0 ? slides.length : 1;
    const prevIds = new Set(agentNodesRef.current.map((n) => n.id));
    if (next.pages.length === previousPageCount) {
      setNodes(active.nodes as unknown as Node<ElementData>[]);
      setEdges(active.edges as unknown as Edge[]);
      swarmBatch(prevIds, active.nodes as unknown as Node<ElementData>[]);
      return;
    }
    slideSyncLock.current = true;
    setSlides(next.pages.map((p) => ({
      id: p.id,
      name: p.name,
      nodes: p.nodes as unknown as Node<ElementData>[],
      edges: p.edges as unknown as Edge[],
    })));
    setBoardMode('slides');
    setCurrentSlideIndex(next.active);
    setNodes(active.nodes as unknown as Node<ElementData>[]);
    setEdges(active.edges as unknown as Edge[]);
    setHistory(emptyHistory());
    swarmBatch(prevIds, active.nodes as unknown as Node<ElementData>[]);
    setTimeout(() => { slideSyncLock.current = false; }, 0);
  }, [boardMode, slides, setNodes, setEdges, swarmBatch]);

  const submitAgentPrompt = useCallback(async (prompt: string, kind: 'chat' | 'lesson' = 'chat') => {
    cancelSpeech();
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    setChatMessages(prev => [...prev, { role: 'user', text: prompt, timestamp: Date.now() }]);
    setIsAiLoading(true);
    setIsLessonBuilding(kind === 'lesson');
    setChatExpanded(false);
    setAiProgress(kind === 'lesson'
      ? (aiIsAr ? 'جاري تجهيز الدرس...' : 'Preparing the lesson...')
      : (aiIsAr ? 'المعلم يعمل على اللوحة...' : 'The AI Teacher is working on the board...'));

    try {
      const input: AgentTurnInput = {
        message: prompt,
        context: {
          subject: settings.subject || '',
          language: aiLang,
          topic: settings.topic || undefined,
          durationMinutes,
          audience,
          teachingMode: lessonMode,
        },
        board: buildAgentBoard(),
        view: readView(),
        signal: controller.signal,
        knowledgeDocs,
        resolveImage: resolveTeacherImage,
      };
      // A lesson is applied page by page as each page finishes, so the member sees the board
      // and the camera tour follow along; a single turn is applied once at the end.
      const result = kind === 'lesson'
        ? await runLessonPlan(input, (done, total) => {
          setAiProgress(aiIsAr ? `الصفحة ${Math.min(done + 1, total)} من ${total}` : `Page ${Math.min(done + 1, total)} of ${total}`);
        }, (page) => {
          const before = new Set(getNodes().map((n) => n.id));
          if (page.applied > 0) applyAgentBoard(page.board);
          const fresh = (page.board.pages[page.board.active]?.nodes ?? []).map((n) => n.id).filter((id) => !before.has(id));
          playTurnFx({ camera: page.camera, beats: page.applied > 0 ? page.beats : undefined, motions: page.motions }, fresh);
        })
        : await runAgentTurn(input);

      if (kind !== 'lesson') {
        const before = new Set(getNodes().map((n) => n.id));
        if (result.ok && result.applied > 0) applyAgentBoard(result.board);
        const fresh = result.ok && result.applied > 0 ? (result.board.pages[result.board.active]?.nodes ?? []).map((n) => n.id).filter((id) => !before.has(id)) : [];
        playTurnFx({ camera: result.ok ? result.camera : undefined, beats: result.ok && result.applied > 0 ? result.beats : undefined, motions: result.ok ? result.motions : undefined }, fresh);
      }
      if (kind === 'lesson' && result.ok && result.applied > 0) startSectionTour();
      const text = result.explanation || (aiIsAr ? 'تم.' : 'Done.');
      setChatMessages(prev => [...prev, { role: 'model', text, timestamp: Date.now() }]);
      if (result.ok) speakText(text, aiLang, isMuted);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setChatMessages(prev => [...prev, { role: 'model', text: aiIsAr ? 'تم إيقاف المعلم. ما تم رسمه قبل الإيقاف لم يُضف للوحة.' : 'Stopped. Nothing from this request was added to the board.', timestamp: Date.now() }]);
        return;
      }
      pushToast('error', aiIsAr ? 'تعذّر تنفيذ الطلب، واللوحة لم تتغير.' : 'The request failed and the board was not changed.');
      setChatMessages(prev => [...prev, { role: 'model', text: aiIsAr ? 'حدث خطأ، ولم تتغير اللوحة. حاول مرة أخرى.' : 'Something went wrong and the board was not changed. Please try again.', timestamp: Date.now() }]);
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
        setIsAiLoading(false);
        setIsLessonBuilding(false);
        setAiProgress('');
      }
    }
  }, [aiLang, aiIsAr, settings, durationMinutes, audience, isMuted, buildAgentBoard, applyAgentBoard, readView, runCamera, playTurnFx, getNodes, knowledgeDocs, lessonMode]);

  const handleNewBoard = useCallback(() => {
    handleStopAI();
    setNodes([]);
    setEdges([]);
    setSlides([]);
    setCurrentSlideIndex(0);
    setBoardMode('infinite');
    setAiSources([]);
    setChatMessages(prev => [...prev, { role: 'model', text: isAr ? 'فتحت سبورة جديدة جاهزة للدرس.' : 'A new board is ready for the lesson.', timestamp: Date.now() }]);
  }, [handleStopAI, isAr, setNodes, setEdges]);

  const buildProjectSnapshot = useCallback((): ProjectData => ({
    version: 1,
    savedAt: Date.now(),
    settings,
    nodes,
    edges,
    chatMessages,
    slides,
    currentSlideIndex,
    boardMode,
    boardTheme,
    penColor,
    penSize,
    activeShape,
    knowledgeDocs,
  }), [settings, nodes, edges, chatMessages, slides, currentSlideIndex, boardMode, boardTheme, penColor, penSize, activeShape, knowledgeDocs]);

  useEffect(() => {
    if (!cloudBinding) return;
    const timer = window.setTimeout(() => {
      void (async () => {
        const token = await readCloudToken();
        if (!token) return;
        setCloudStatus('saving');
        try {
          await saveLegacyBoard(
            token,
            cloudBinding.orgId,
            cloudBinding.projectId,
            buildProjectSnapshot(),
            settings.topic || settings.subject || settings.name || 'سبورة TAB',
            cloudBinding.boardId,
          );
          setCloudStatus('saved');
        } catch {
          setCloudStatus('error');
        }
      })();
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [cloudBinding, buildProjectSnapshot, settings.topic, settings.subject, settings.name]);

  const handleLoadCloudSnapshot = useCallback((snapshot: ProjectData) => {
    setNodes(Array.isArray(snapshot.nodes) ? snapshot.nodes as Node<ElementData>[] : []);
    setEdges(Array.isArray(snapshot.edges) ? snapshot.edges as Edge[] : []);
    if (snapshot.settings && typeof snapshot.settings === 'object') {
      setSettings(prev => ({ ...prev, ...snapshot.settings }));
    }
    if (Array.isArray(snapshot.chatMessages)) setChatMessages(snapshot.chatMessages);
    if (Array.isArray(snapshot.slides)) setSlides(snapshot.slides as Slide[]);
    if (typeof snapshot.currentSlideIndex === 'number') setCurrentSlideIndex(snapshot.currentSlideIndex);
    if (snapshot.boardMode === 'slides' || snapshot.boardMode === 'infinite') setBoardMode(snapshot.boardMode);
    if (snapshot.boardTheme && THEME_IDS.includes(snapshot.boardTheme)) setBoardTheme(snapshot.boardTheme);
    if (typeof snapshot.penColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(snapshot.penColor)) setPenColor(snapshot.penColor);
    if (typeof snapshot.penSize === 'number' && snapshot.penSize >= 2 && snapshot.penSize <= 24) setPenSize(snapshot.penSize);
    if (typeof snapshot.activeShape === 'string') setActiveShape(snapshot.activeShape);
    if (Array.isArray(snapshot.knowledgeDocs)) setKnowledgeDocs(snapshot.knowledgeDocs);
    setHistory(emptyHistory());
    setView('board');
  }, [setNodes, setEdges]);

  const handleContinue = useCallback(() => {
    submitPromptToAI(
      isAr ? 'أكمل الدرس من حالة السبورة الحالية، ولا تكرر ما هو موجود بالفعل.' : 'Continue the lesson from the current board state; do not repeat what is already there.',
      'continue',
    );
  }, [submitPromptToAI, isAr]);

  const handlePdfAsk = useCallback((prompt: string, mode?: string) => {
    setIsPdfOpen(false);
    submitPromptToAI(prompt, (mode as LessonMode) || 'explain');
  }, [submitPromptToAI]);

  const handleModeSelect = useCallback((mode: LessonMode) => {
    setLessonMode(mode);
    const isAr = settings.language.toLowerCase().startsWith('ar');
    const presets: Record<LessonMode, string> = isAr ? {
      'continue': 'أكمل الدرس من حالة السبورة الحالية',
      'new-board': 'افتح سبورة جديدة',
      'full-lesson': 'حضّر درسًا كاملًا عن:',
      'full-board': 'ابنِ لوحة كاملة حول:',
      'revision': 'راجع ولخّص:',
      'activities': 'أنشئ أنشطة وتمارين حول:',
      'explain': 'اشرح:',
      'simplify': 'بسّط:',
      'expand': 'وسّع شرح:',
      'summarize': 'لخّص:',
      'questions': 'وجّه أسئلة حول:',
      'translate': 'ترجم:',
      'solve': 'حل:',
      'visualize': 'صوّر على السبورة:',
      'arrange': 'أعد ترتيب المحدد:',
      'pdf-to-board': 'انقل صفحة PDF إلى السبورة:',
    } : {
      'continue': 'Continue the lesson from the current board state',
      'new-board': 'Open a new board',
      'full-lesson': 'Prepare a complete lesson on:',
      'full-board': 'Build a full board about:',
      'revision': 'Revise and summarize:',
      'activities': 'Create practice activities on:',
      'explain': 'Explain:',
      'simplify': 'Simplify:',
      'expand': 'Expand on:',
      'summarize': 'Summarize:',
      'questions': 'Ask questions about:',
      'translate': 'Translate:',
      'solve': 'Solve:',
      'visualize': 'Visualize on the board:',
      'arrange': 'Rearrange the selection:',
      'pdf-to-board': 'Place this PDF page on the board:',
    };
    setChatPrefill(presets[mode] || '');
  }, [settings.language]);

  const handleVisualizeText = useCallback((textToVisualize: string) => {
    setIsVisualizeModalOpen(false);
    submitPromptToAI(`Visualize this content on the board: ${textToVisualize}`, 'visualize');
  }, [submitPromptToAI]);


  // --- RENDER LOGIC ---

  useEffect(() => {
    if (view !== 'board') {
      setIsChatOpen(false);
      setIsRunning(false);
      setIsPdfOpen(false);
    }
  }, [view]);

  if (view === 'home') {
    return <HomeScreen language={settings.language} onStart={() => setView('language-select')} />;
  }

  if (view === 'language-select') {
    return (
      <SmartOnboarding
        language={settings.language}
        subject={settings.subject}
        customSubjects={customSubjects}
        newSubjectInput={newSubjectInput}
        onSubjectChange={(s) => setSettings(prev => ({ ...prev, subject: s }))}
        onLanguageChange={(lang) => setSettings(prev => ({ ...prev, language: lang, aiLanguage: lang }))}
        onNewSubjectInput={setNewSubjectInput}
        onAddSubject={handleAddSubject}
        onStart={(data) => {
          if (data.file) handlePdfDocAdded(data.file);
          setSettings(prev => ({ ...prev, name: data.name.trim() || prev.name, mode: data.mode, topic: data.topic.trim() || prev.topic, aiLanguage: prev.language }));
          setChatPrefill(data.topic.trim()
            ? (settings.language.toLowerCase().startsWith('ar') ? `حضّر درسًا كاملًا عن: ${data.topic.trim()}` : `Prepare a complete lesson on: ${data.topic.trim()}`)
            : (settings.language.toLowerCase().startsWith('ar') ? 'حضّر درسًا كاملًا' : 'Prepare a complete lesson'));
          setView('board');
        }}
      />
    );
  }

  const paletteActions: PaletteAction[] = [
    { id: 'pen', label: isAr ? 'القلم' : 'Pen', hint: isAr ? 'ارسم على اللوحة' : 'Draw on the board', keywords: 'draw رسم قلم', run: () => setActiveTool('pen') },
    { id: 'ai', label: isAr ? 'اسأل المعلم الذكي' : 'Ask the AI teacher', keywords: 'chat assistant معلم ذكي', run: () => setIsChatOpen(true) },
    { id: 'pdf', label: isAr ? 'ارفع ملف PDF أو صدّره' : 'Upload or export a PDF', keywords: 'pdf export upload ملف تصدير رفع', run: () => setIsPdfOpen(true) },
    { id: 'undo', label: isAr ? 'تراجع' : 'Undo', shortcut: 'Ctrl+Z', keywords: 'undo تراجع', run: () => handleUndo() },
    { id: 'boards', label: isAr ? 'اللوحات المحفوظة والقوالب' : 'Saved boards and templates', keywords: 'templates cloud قوالب محفوظة', run: () => setIsCloudOpen(true) },
    { id: 'settings', label: isAr ? 'الإعدادات' : 'Settings', run: () => setIsSettingsOpen(true) },
    { id: 'theme', label: resolvedTheme === 'dark' ? (isAr ? 'الوضع الفاتح' : 'Light mode') : (isAr ? 'الوضع الداكن' : 'Dark mode'), keywords: 'dark light theme داكن فاتح', run: toggleTheme },
    { id: 'shortcuts', label: isAr ? 'اختصارات لوحة المفاتيح' : 'Keyboard shortcuts', shortcut: '?', run: () => setIsShortcutsOpen(true) },
  ];

  return (
    <div className="w-screen h-screen bg-board overflow-hidden flex flex-col">
      {/* Minimal top bar: title, share, export, menu */}
      {!isRunning && (
        <ShellTopBar
          title={settings.topic || settings.subject || ''}
          onTitleChange={(t) => setSettings(prev => ({ ...prev, topic: t }))}
          isAr={isAr}
          isDark={resolvedTheme === 'dark'}
          onToggleTheme={toggleTheme}
          onShare={() => setIsCloudOpen(true)}
          onExport={() => setIsPdfOpen(true)}
          onOpenMenu={() => setIsPaletteOpen(true)}
        />
      )}
      {isOffline && (
        <div className="sb-banner sb-banner-warn" role="status">
          {isAr ? 'أنت غير متصل بالإنترنت. المعلم الذكي لن يرد لحد ما الاتصال يرجع.' : 'You are offline. The AI teacher cannot reply until you reconnect.'}
        </div>
      )}

      {/* Board canvas */}
      <div ref={boardBoxRef} className="flex-1 min-h-0 min-w-0 overflow-hidden relative transition-[margin] duration-300 ease-out" style={{ marginInlineEnd: sideWidth }} onPointerDownCapture={() => swarm.skip()}>
        <canvas ref={swarmCanvasRef} aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 60 }} />
        <AgentFxLayer />
        <AgentReturnChip visible={returnChip} label={aiIsAr ? 'رجوع للمعلم' : 'Back to the teacher'} onReturn={returnToAgent} />
        <SmartBoard
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          activeTool={activeTool}
          onAddSketch={onAddSketch}
          setNodes={setNodes}
          onUserViewportMove={handleUserViewportMove}
          onPaneClick={handlePaneClick}
          penColor={penColor}
          penSize={penSize}
          onDeleteNode={handleDeleteNode}
          mode={boardMode}
          theme={boardTheme}
          activeShape={activeShape}
          smartShapes={true}
        />
        {!isRunning && nodes.length === 0 && !isChatOpen && (
          <StartScreen
            isAr={isAr}
            onDraw={() => setActiveTool('pen')}
            onAskAI={() => setIsChatOpen(true)}
            onUploadPdf={() => setIsPdfOpen(true)}
            onTemplates={() => setIsCloudOpen(true)}
            onSearch={() => setIsPaletteOpen(true)}
          />
        )}
      </div>

      <ToastRegion toasts={toasts} onDismiss={dismissToast} isAr={isAr} />
      <CommandPalette open={isPaletteOpen} onClose={() => setIsPaletteOpen(false)} actions={paletteActions} isAr={isAr} />
      <ShortcutsSheet open={isShortcutsOpen} onClose={() => setIsShortcutsOpen(false)} isAr={isAr} />


      {/* Bottom toolbar */}
      {!isRunning && (
        <div className="absolute bottom-0 z-50 pointer-events-none pb-3 px-2 flex flex-col items-center gap-2 transition-[inset] duration-300" style={{ insetInlineStart: 0, insetInlineEnd: sideWidth }}>
          {boardMode === 'slides' && (
            <SlideRail
              mode={boardMode}
              slides={slides}
              currentIndex={currentSlideIndex}
              onSwitchMode={switchBoardMode}
              onSelect={loadSlide}
              onAdd={addSlide}
              onDelete={deleteSlide}
              language={settings.language}
            />
          )}
          <BottomToolbar
            onOpenBoards={() => setIsCloudOpen(true)}
            boardMode={boardMode}
            onSwitchBoardMode={switchBoardMode}
            activeTool={activeTool}
            setActiveTool={setActiveTool}
            isRunning={false}
            onToggleRun={() => setIsRunning(true)}
            onToggleChat={() => setIsChatOpen(v => !v)}
            onTogglePdf={() => setIsPdfOpen(true)}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onClearBoard={handleClearBoard}
            onUndo={handleUndo}
            onRedo={handleRedo}
            canUndo={canUndo(history)}
            canRedo={canRedo(history)}
            language={settings.language}
            isMuted={isMuted}
            onToggleMute={() => setIsMuted(m => !m)}
            onAddNote={() => setActiveTool('add-note')}
            onAddText={() => setActiveTool('add-text')}
            onOpenAtlas={() => setIsAtlasOpen(true)}
            onOpenLab={() => setIsLabOpen(true)}
            onOpenWheel={() => setIsWheelOpen(true)}
            onOpenGeometry={() => setIsGeometryOpen(true)}
            onOpenCalculator={() => setIsCalcOpen(true)}
            boardTheme={boardTheme}
            onSelectTheme={(t) => {
              setBoardTheme(t);
              setPenColor(defaultInk(t));
            }}
            activeShape={activeShape}
            onSelectShape={setActiveShape}
            penColor={penColor}
          />
        </div>
      )}

      {/* Run Board overlay controls */}
      {isRunning && (
        <>
          <div className="absolute top-4 left-4 z-50">
            <div className="bg-white/90 backdrop-blur rounded-full shadow-elev-2 border border-black/5 px-4 py-2 flex items-center gap-3">
              <Icon name="radio_button_checked" className="text-red-500 ms-fill" />
              <span className="text-sm font-semibold text-on-surface">{settings.topic || settings.subject || 'Board'}</span>
            </div>
          </div>
          <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-50">
            <PlaybackBar
              status={player.status}
              beat={player.beat}
              beatCount={player.beatMs.length}
              speed={player.speed}
              camera={player.camera}
              isAr={isAr}
              onToggle={togglePlay}
              onSkip={skipBeat}
              onRestart={restartReplay}
              onCycleSpeed={cycleSpeed}
              onSetCamera={setCameraMode}
            />
          </div>
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3">
            {boardMode === 'slides' && slides.length > 1 && (
              <div className="bg-white/90 backdrop-blur rounded-full shadow-elev-2 border border-black/10 px-2 py-1.5 flex items-center gap-1">
                <button
                  onClick={() => loadSlide(Math.max(currentSlideIndex - 1, 0))}
                  disabled={currentSlideIndex <= 0}
                  className="mat-btn p-1.5 rounded-full text-on-surface/80 hover:bg-surface-variant disabled:opacity-30"
                  title={isAr ? 'الشريحة السابقة' : 'Previous slide'}
                >
                  <Icon name={isAr ? 'chevron_right' : 'chevron_left'} className="text-xl" />
                </button>
                <span className="text-xs font-semibold text-on-surface/80 tabular-nums min-w-[3rem] text-center">
                  {currentSlideIndex + 1} / {slides.length}
                </span>
                <button
                  onClick={() => loadSlide(Math.min(currentSlideIndex + 1, slides.length - 1))}
                  disabled={currentSlideIndex >= slides.length - 1}
                  className="mat-btn p-1.5 rounded-full text-on-surface/80 hover:bg-surface-variant disabled:opacity-30"
                  title={isAr ? 'الشريحة التالية' : 'Next slide'}
                >
                  <Icon name={isAr ? 'chevron_left' : 'chevron_right'} className="text-xl" />
                </button>
              </div>
            )}
            <button
              onClick={() => setIsRunning(false)}
              className="mat-btn bg-white/90 backdrop-blur border border-black/10 rounded-full px-4 py-2 flex items-center gap-2 text-sm font-medium text-on-surface shadow-elev-2 hover:bg-white"
            >
              <Icon name="fullscreen_exit" className="" />
              {isAr ? 'إنهاء العرض' : 'Exit run'}
            </button>
            <button
              onClick={() => setIsChatOpen(v => !v)}
              className="mat-btn bg-primary text-white rounded-full px-5 py-2 flex items-center gap-2 text-sm font-semibold shadow-elev-2"
            >
              <Icon name="smart_toy" className="ms-fill" />
              {isAr ? 'المعلم الذكي' : 'AI Teacher'}
            </button>
          </div>
        </>
      )}

      {/* Studio: summary, quiz, flashcards, audio overview, guide, mind map */}
      {isStudioOpen && (
        <StudioSheet
          language={settings.language}
          docs={knowledgeDocs}
          getBoardText={() => summarizeBoard(buildAgentBoard(), aiIsAr)}
          onAddActions={(actions) => {
            const result = applyStudioActions(buildAgentBoard(), actions, aiIsAr);
            if (result.applied > 0) applyAgentBoard(result.board);
            return result.applied;
          }}
          onClose={() => setIsStudioOpen(false)}
        />
      )}

      {/* AI Teacher bottom sheet */}
      <AgentDock
        open={isChatOpen}
        onClose={closeChat}
        width={agentWidth}
        onWidthChange={setAgentWidth}
        rtl={settings.language !== 'English'}
        phone={isPhone}
        title={settings.language !== 'English' ? 'المعلّم الذكي' : 'AI Teacher'}
        busy={isAiLoading}
        onCollapsedChange={setSheetFolded}
      >
            <AISheet
              variant={isPhone ? 'sheet' : 'panel'}
              onClose={closeChat}
              messages={chatMessages}
              onSendMessage={(prompt, m) => (m ? submitPromptToAI(prompt, m) : submitAgentPrompt(prompt))}
              onPrepareLesson={(topic) => submitAgentPrompt(topic, 'lesson')}
              isLoading={isAiLoading}
              prefill={chatPrefill}
              onPrefillConsumed={() => setChatPrefill('')}
              onModeSelect={handleModeSelect}
              mode={lessonMode}
              language={settings.language}
              isMuted={isMuted}
              docs={knowledgeDocs}
              onOpenPdf={() => setIsPdfOpen(true)}
              onOpenStudio={() => setIsStudioOpen(true)}
              onStop={handleStopAI}
              onNewBoard={handleNewBoard}
              onContinue={handleContinue}
              sources={aiSources}
              durationMinutes={durationMinutes}
              onDurationChange={setDurationMinutes}
              audience={audience}
              onAudienceChange={setAudience}
              progress={aiProgress}
            />
      </AgentDock>

      {/* Pen options */}
      {!isRunning && (activeTool === 'pen' || activeTool === 'highlighter') && (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-40">
          <div className="bg-white/95 backdrop-blur shadow-elev-2 rounded-2xl px-4 py-2.5 flex items-center gap-3 border border-black/5 animate-fade-in">
            <div className="flex gap-1.5">
              {['#000000', '#ef4444', '#22c55e', '#3b82f6', '#eab308', '#a855f7'].map(c => (
                <button
                  key={c}
                  onClick={() => setPenColor(c)}
                  className={`w-7 h-7 rounded-full border-2 transition-transform ${penColor === c ? 'ring-2 ring-primary scale-110' : 'border-black/10 hover:scale-110'}`}
                  style={{ backgroundColor: c }}
                  aria-label={`Color ${c}`}
                />
              ))}
            </div>
            <div className="w-px h-6 bg-black/10" />
            <div className="flex items-center gap-2">
              <Icon name="line_weight" className="text-sm text-on-surface/50" />
              <input type="range" min="2" max="24" value={penSize} onChange={(e) => setPenSize(parseInt(e.target.value, 10))} className="w-24 accent-primary" />
              <span className="text-xs font-mono text-on-surface/50 w-5 text-right">{penSize}</span>
            </div>
          </div>
        </div>
      )}

      {isBillingOpen && (
        <BillingModal
          open={isBillingOpen}
          onClose={() => setIsBillingOpen(false)}
          language={settings.language}
        />
      )}

      {isSettingsOpen && (
        <SettingsModal
          settings={settings}
          onClose={() => setIsSettingsOpen(false)}
          onSave={(newSettings) => setSettings(newSettings)}
        />
      )}

      {isVisualizeModalOpen && (
        <VisualizeTextModal
          isOpen={isVisualizeModalOpen}
          onClose={() => setIsVisualizeModalOpen(false)}
          onVisualize={handleVisualizeText}
        />
      )}

      <CloudBoardModal
        open={isCloudOpen}
        onClose={() => setIsCloudOpen(false)}
        language={settings.language}
        getSnapshot={buildProjectSnapshot}
        onLoad={handleLoadCloudSnapshot}
        onNew={handleNewBoard}
        onBind={(binding) => { setCloudBinding(binding); setCloudStatus('saved'); }}
      />

      <PdfWorkspace
        isOpen={isPdfOpen}
        onClose={() => setIsPdfOpen(false)}
        language={settings.language}
        docs={knowledgeDocs}
        onDocAdded={handlePdfDocAdded}
        onAsk={handlePdfAsk}
        onSendPage={handlePdfSendPage}
      />

      <AtlasPanel
        open={isAtlasOpen}
        onClose={() => setIsAtlasOpen(false)}
        language={settings.language}
        onPlace={handleAtlasPlace}
      />
      <SmartLabPanel
        open={isLabOpen}
        onClose={() => setIsLabOpen(false)}
        language={settings.language}
        onPlaceElement={handlePlaceElement}
        onPlaceReaction={handlePlaceReaction}
        onPlaceText={handlePlaceLabText}
      />

      <StudentPickerModal
        isOpen={isWheelOpen}
        onClose={() => setIsWheelOpen(false)}
        language={settings.language}
      />

      <GeometryToolsOverlay
        isOpen={isGeometryOpen}
        onClose={() => setIsGeometryOpen(false)}
        language={settings.language}
      />

      <ScientificCalcModal
        isOpen={isCalcOpen}
        onClose={() => setIsCalcOpen(false)}
        language={settings.language}
      />
    </div>
  );
};

import { ErrorBoundary } from './components/ui';

const App: React.FC = () => (
  <ErrorBoundary>
    <ReactFlowProvider>
      <AppContent />
    </ReactFlowProvider>
  </ErrorBoundary>
);

export default App;
