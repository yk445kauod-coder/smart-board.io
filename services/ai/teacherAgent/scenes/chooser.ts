import type { AgentAction } from '../schema';
import { matchSceneFromText, sceneSpec, sceneSummaryForPrompt } from './registry';

/** The scene used on a lesson page when no keyword matches: a labelled figure that fits any topic. */
export const GENERIC_SCENE_ID = 'labeled_figure';

/** Prompt lines for the agent: the scene ids with their parameters, and the rules for drawn figures. */
/** The scene list is wrapped over two lines so no prompt line is longer than the test allows. */
function sceneLines(): string[] {
  const summary = sceneSummaryForPrompt();
  const cut = summary.lastIndexOf('; ', Math.floor(summary.length / 2));
  return [
    `scene {scene, params, caption} draws a ready animated illustration. Scenes: ${summary.slice(0, cut)};`,
    `  ${summary.slice(cut + 2)}`,
  ];
}

export function scenePromptLines(): string[] {
  return [
    ...sceneLines(),
    'svg {svg, preset, caption} draws a small custom figure: one svg with shapes, text and gradients only (no images, links, scripts or comments). preset: none|drawOn|float|pulse|popIn. Prefer a scene when one fits.',
  ];
}

/**
 * When the model drew no picture, add a scene: the one whose keywords match the lesson text.
 * On a lesson page (guarantee=true) a generic labelled figure is used when no keyword matches,
 * so every page carries at least one picture.
 */
export function fallbackSceneAction(actions: AgentAction[], text: string, isAr: boolean, guarantee = false): AgentAction[] {
  if (actions.some((a) => a.type === 'scene' || a.type === 'svg')) return actions;
  const id = matchSceneFromText(text) ?? (guarantee ? GENERIC_SCENE_ID : null);
  if (!id) return actions;
  const spec = sceneSpec(id);
  const caption = spec ? spec.title[isAr ? 0 : 1] : undefined;
  const scene = { type: 'scene', scene: id, caption, region: 'right' } as AgentAction;
  return [...actions, scene];
}
