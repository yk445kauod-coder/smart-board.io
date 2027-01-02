import { describe, it, expect, beforeEach } from 'vitest';
import {
  AGENT_MAX_WIDTH,
  AGENT_MIN_WIDTH,
  TOOLBAR_HEIGHT,
  clampAgentWidth,
  getBoardSafeInsets,
  setShellLayout,
} from '../../components/shell/boardInsets';
import { DARK, LIGHT, TEXT_PAIRS, contrastRatio } from '../../components/shell/tokens';
import { viewportFor, zoomAroundCentre } from '../../services/ai/teacherAgent/camera';

describe('board safe insets', () => {
  beforeEach(() => {
    setShellLayout({ rtl: true, agentPlacement: 'hidden', agentSize: 380, sheetHeight: 0, toolbarHeight: TOOLBAR_HEIGHT });
  });

  it('reserves the toolbar strip at the bottom by default', () => {
    expect(getBoardSafeInsets()).toEqual({ top: 0, right: 0, left: 0, bottom: TOOLBAR_HEIGHT });
  });

  it('adds no side inset for a docked panel, because the board box already shrinks', () => {
    setShellLayout({ agentPlacement: 'side', agentSize: 420 });
    expect(getBoardSafeInsets()).toEqual({ top: 0, right: 0, left: 0, bottom: TOOLBAR_HEIGHT });
  });

  it('uses the sheet height when the agent is a phone bottom sheet', () => {
    setShellLayout({ agentPlacement: 'bottom', sheetHeight: 640 });
    expect(getBoardSafeInsets().bottom).toBe(640);
  });

  it('clamps the panel width to the allowed range and to half the window', () => {
    expect(clampAgentWidth(100, 1440)).toBe(AGENT_MIN_WIDTH);
    expect(clampAgentWidth(900, 1440)).toBe(AGENT_MAX_WIDTH);
    expect(clampAgentWidth(400, 1000)).toBe(400);
    expect(clampAgentWidth(500, 800)).toBe(400);
  });
});

describe('camera respects insets', () => {
  const screen = { w: 1000, h: 800 };
  const rect = { x: 0, y: 0, w: 100, h: 100 };

  it('centres the board in the visible area when a side panel covers the right', () => {
    const v = viewportFor(rect, { ...screen, insets: { right: 380 } });
    expect(v.zoom).toBe(2);
    expect(v.x).toBeCloseTo(310 - 100);
    expect(v.y).toBeCloseTo(400 - 100);
  });

  it('keeps the old centring when there are no insets', () => {
    const v = viewportFor(rect, screen);
    expect(v.x).toBeCloseTo(500 - 100);
    expect(v.y).toBeCloseTo(400 - 100);
  });

  it('a bottom inset moves the centre up', () => {
    const v = viewportFor(rect, { ...screen, insets: { bottom: 72 } });
    expect(v.y).toBeCloseTo(364 - 100);
  });

  it('zoom keeps the visible centre fixed on the same board point', () => {
    const sized = { ...screen, insets: { right: 380 } };
    const start = viewportFor(rect, sized);
    const zoomed = zoomAroundCentre(start, 1, sized);
    const before = (310 - start.x) / start.zoom;
    const after = (310 - zoomed.x) / zoomed.zoom;
    expect(after).toBeCloseTo(before);
  });
});

describe('colour tokens', () => {
  for (const [name, tokens] of Object.entries({ light: LIGHT, dark: DARK })) {
    it(`text pairs reach 4.5:1 contrast in the ${name} theme`, () => {
      for (const [fg, bg] of TEXT_PAIRS) {
        expect(contrastRatio(tokens[fg], tokens[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
