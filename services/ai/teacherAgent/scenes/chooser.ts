import type { AgentAction } from '../schema';
import { matchSceneFromText, sceneSpec, sceneSummaryForPrompt } from './registry';

/** Prompt lines for the agent: the scene ids with their parameters, and the rules for drawn figures. */
export function scenePromptLines(): string[] {
  return [
    `scene {scene, params, caption} draws a ready animated illustration. Scenes: ${sceneSummaryForPrompt()}`,
    'svg {svg, preset, caption} draws a small custom figure: one svg with shapes, text and gradients only (no images, links, scripts or comments). preset: none|drawOn|float|pulse|popIn. Prefer a scene when one fits.',
  ];
}

/** When the model drew no picture at all, add the scene whose keywords match the lesson text. */
export function fallbackSceneAction(actions: AgentAction[], text: string, isAr: boolean): AgentAction[] {
  if (actions.some((a) => a.type === 'scene' || a.type === 'svg')) return actions;
  const id = matchSceneFromText(text);
  if (!id) return actions;
  const spec = sceneSpec(id);
  const caption = spec ? spec.title[isAr ? 0 : 1] : undefined;
  const scene = { type: 'scene', scene: id, caption, region: 'right' } as AgentAction;
  return [...actions, scene];
}
