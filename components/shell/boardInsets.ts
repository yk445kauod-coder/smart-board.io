/**
 * Shell geometry shared by the board camera and the layout. One function, getBoardSafeInsets(),
 * decides how much of the board the overlays cover, so the camera frames only the visible part.
 */
export interface BoardSafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type AgentPlacement = 'side' | 'bottom' | 'hidden';

export interface ShellLayout {
  /** Right-to-left layout (Arabic). The side panel then sits on the left. */
  rtl: boolean;
  agentPlacement: AgentPlacement;
  /** Width of the docked side panel, in pixels. */
  agentSize: number;
  /** Height of the phone bottom sheet, in pixels. Used only when agentPlacement is 'bottom'. */
  sheetHeight: number;
  /** Phone only: the sheet is folded to a low peek while a lesson builds, so the board gets most of the height. */
  sheetPeek?: boolean;
  toolbarHeight: number;
  topBarHeight: number;
}

export const AGENT_MIN_WIDTH = 320;
export const AGENT_MAX_WIDTH = 560;
export const AGENT_DEFAULT_WIDTH = 380;
export const TOOLBAR_HEIGHT = 72;
export const TOP_BAR_HEIGHT = 56;

let layout: ShellLayout = {
  rtl: true,
  agentPlacement: 'hidden',
  agentSize: AGENT_DEFAULT_WIDTH,
  sheetHeight: 0,
  toolbarHeight: TOOLBAR_HEIGHT,
  topBarHeight: TOP_BAR_HEIGHT,
};

export function setShellLayout(patch: Partial<ShellLayout>): void {
  layout = { ...layout, ...patch };
}

export function getShellLayout(): ShellLayout {
  return layout;
}

/** Keeps the panel between its minimum and half the window (never more than the maximum). */
export function clampAgentWidth(width: number, viewportWidth: number): number {
  const cap = Math.max(AGENT_MIN_WIDTH, Math.min(AGENT_MAX_WIDTH, Math.floor(viewportWidth * 0.5)));
  return Math.round(Math.min(cap, Math.max(AGENT_MIN_WIDTH, width)));
}

/**
 * The parts of the board that overlays cover. A docked side panel already shrinks the board box
 * (the camera reads that box), so it adds no side inset. The bottom toolbar, or the phone sheet, does.
 */
export function getBoardSafeInsets(l: ShellLayout = layout): BoardSafeInsets {
  const bottom = l.agentPlacement === 'bottom' ? l.sheetHeight : l.toolbarHeight;
  return { top: 0, right: 0, bottom, left: 0 };
}
