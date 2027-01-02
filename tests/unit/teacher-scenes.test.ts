import { describe, expect, it } from 'vitest';
import { sanitizeSvg, svgProblem, SVG_MAX_CHARS } from '../../services/ai/teacherAgent/scenes/sanitize';
import {
  listSceneIds,
  matchSceneFromText,
  parseSceneParams,
  renderScene,
} from '../../services/ai/teacherAgent/scenes/registry';
import { fallbackSceneAction } from '../../services/ai/teacherAgent/scenes/chooser';
import { parseAgentReply, AgentAction } from '../../services/ai/teacherAgent/schema';
import { applyAgentActions, type AgentBoard } from '../../services/ai/teacherAgent/executor';
import { SLIDE_W } from '../../services/ai/teacherAgent/layout';

const GOOD = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#22c55e"/><text x="50" y="90">نبات</text></svg>';

describe('svg sanitizer rejects unsafe markup', () => {
  const bad: Array<[string, string]> = [
    ['script element', '<svg><script>alert(1)</script></svg>'],
    ['event handler', '<svg onload="alert(1)"><rect width="10" height="10"/></svg>'],
    ['foreignObject', '<svg><foreignObject><div>x</div></foreignObject></svg>'],
    ['anchor link', '<svg><a href="https://example.com"><rect width="5" height="5"/></a></svg>'],
    ['image element', '<svg><image href="x.png" width="5" height="5"/></svg>'],
    ['javascript url', '<svg><rect fill="javascript:alert(1)" width="5" height="5"/></svg>'],
    ['external url in fill', '<svg><rect fill="url(https://evil.example/x.svg#a)" width="5" height="5"/></svg>'],
    ['comment', '<svg><!-- x --><rect width="5" height="5"/></svg>'],
    ['cdata', '<svg><![CDATA[x]]></svg>'],
    ['entity in attribute', '<svg><rect fill="&#x6a;" width="5" height="5"/></svg>'],
    ['nested svg', '<svg><svg><rect width="5" height="5"/></svg></svg>'],
    ['root is not svg', '<div><rect width="5" height="5"/></div>'],
    ['text outside labels', '<svg><rect width="5" height="5"/>hello</svg>'],
    ['css import', '<svg><rect fill="red" width="5" height="5" id="a@import"/></svg>'],
    ['namespaced attribute', '<svg><rect xlink:href="x" width="5" height="5"/></svg>'],
    ['unknown element', '<svg><iframe src="x"></iframe></svg>'],
    ['mismatched tags', '<svg><g><rect width="5" height="5"/></svg>'],
  ];
  for (const [name, svg] of bad) {
    it(`rejects ${name}`, () => {
      const r = sanitizeSvg(svg, 't');
      expect(r.ok).toBe(false);
      expect(svgProblem(svg)).not.toBeNull();
    });
  }

  it('rejects oversize input and deep nesting', () => {
    expect(sanitizeSvg('<svg>' + 'a'.repeat(SVG_MAX_CHARS) + '</svg>').ok).toBe(false);
    const deep = '<svg>' + '<g>'.repeat(25) + '<rect width="5" height="5"/>' + '</g>'.repeat(25) + '</svg>';
    expect(sanitizeSvg(deep).ok).toBe(false);
  });

  it('accepts a plain figure and rebuilds it with prefixed ids', () => {
    const r = sanitizeSvg(`<svg viewBox="0 0 100 100"><defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs><rect id="box" width="50" height="50" fill="url(#g)" class="x" style="fill:red"/></svg>`, 'seed1');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.markup).not.toMatch(/<script|onload|foreignObject|href=|class="x"|style="fill:red"/);
    expect(r.markup).toContain(`id="${r.uid}-g"`);
    expect(r.markup).toContain(`url(#${r.uid}-g)`);
  });

  it('accepts a normal labelled svg and applies the preset class', () => {
    const plain = sanitizeSvg(GOOD, 'a');
    expect(plain.ok).toBe(true);
    const drawn = sanitizeSvg(GOOD, 'a', 'drawOn');
    expect(drawn.ok && drawn.markup).toContain('class="draw"');
    const floated = sanitizeSvg(GOOD, 'a', 'float');
    expect(floated.ok && floated.markup).toContain('class="float"');
  });
});

describe('scene registry and parameters', () => {
  it('lists at least twelve scenes including the required subjects', () => {
    const ids = listSceneIds();
    expect(ids.length).toBeGreaterThanOrEqual(12);
    for (const id of ['photosynthesis', 'water_cycle', 'plant_cell', 'animal_cell', 'solar_system', 'day_night', 'seasons', 'atom', 'states_of_matter', 'circuit', 'digestive', 'heart', 'food_chain', 'fractions', 'angle', 'ecosystem', 'magnet', 'labeled_figure']) {
      expect(ids).toContain(id);
    }
  });

  it('renders every scene with parts and no script', () => {
    for (const id of listSceneIds()) {
      const r = renderScene(id, parseSceneParams(id, {}).ok ? (parseSceneParams(id, {}) as { params: Record<string, never> }).params : {}, 'seed-' + id);
      expect(r, id).not.toBeNull();
      expect(r?.markup.startsWith('<svg'), id).toBe(true);
      expect(r?.markup, id).not.toMatch(/<script|foreignObject|on[a-z]+=/i);
      expect(Object.keys(r?.parts ?? {}).length, id).toBeGreaterThan(0);
    }
  });

  it('clamps numbers, rejects unknown scenes and bad booleans, defaults bad enums', () => {
    const f = parseSceneParams('fractions', { numerator: 99, denominator: 4 });
    expect(f.ok && f.params.numerator).toBe(12);
    expect(parseSceneParams('no_such_scene', {}).ok).toBe(false);
    expect(parseSceneParams('circuit', { closed: 'maybe' }).ok).toBe(false);
    const lang = parseSceneParams('photosynthesis', { lang: 'fr' });
    expect(lang.ok && lang.params.lang).toBe('ar');
  });

  it('matches a scene from lesson words', () => {
    expect(matchSceneFromText('درس عن البناء الضوئي للصف الخامس')).toBe('photosynthesis');
    expect(matchSceneFromText('the water cycle and evaporation')).toBe('water_cycle');
    expect(matchSceneFromText('the number line from 0 to 10')).toBe('number_line');
    expect(matchSceneFromText('قوانين نيوتن والقوة')).toBe('forces');
    expect(matchSceneFromText('الهرم الأكبر')).toBe('pyramid');
    expect(matchSceneFromText('zzz')).toBeNull();
  });

  it('adds a fallback scene only when the reply has no picture', () => {
    const none = fallbackSceneAction([], 'درس عن البناء الضوئي', true);
    expect(none.map((a) => a.type)).toEqual(['scene']);
    const withSvg = fallbackSceneAction([AgentAction.parse({ type: 'svg', svg: GOOD })], 'درس عن البناء الضوئي', true);
    expect(withSvg.map((a) => a.type)).toEqual(['svg']);
  });
});

describe('schema and executor for scenes', () => {
  it('keeps valid scene and svg actions and drops unsafe ones', () => {
    const reply = parseAgentReply(JSON.stringify({
      explanation: 'x',
      actions: [
        { type: 'scene', scene: 'photosynthesis', region: 'right' },
        { type: 'scene', scene: 'unknown_scene' },
        { type: 'svg', svg: '<svg><script>alert(1)</script></svg>' },
        { type: 'svg', svg: GOOD, preset: 'float' },
      ],
    }));
    expect(reply.actions.map((a) => a.type)).toEqual(['scene', 'svg']);
    expect(reply.dropped).toBe(2);
  });

  it('places scenes on the slide without overlap and inside the slide', () => {
    const board = { pages: [], active: 0 } as unknown as AgentBoard;
    const actions = [
      AgentAction.parse({ type: 'scene', scene: 'photosynthesis', region: 'left', caption: 'البناء الضوئي' }),
      AgentAction.parse({ type: 'scene', scene: 'heart', region: 'right' }),
    ];
    const result = applyAgentActions(board, actions, { isAr: true });
    expect(result.applied).toBe(2);
    const nodes = result.board.pages[0].nodes.filter((n) => n.type === 'scene');
    expect(nodes.length).toBe(2);
    const [a, b] = nodes.map((n) => ({ x: n.position.x, y: n.position.y, w: Number(n.data.width), h: Number(n.data.height) }));
    for (const r of [a, b]) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(SLIDE_W);
    }
    const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    expect(overlap).toBe(false);
    expect(nodes[0].data.sceneId).toBe('photosynthesis');
    expect(nodes[0].data.caption).toBe('البناء الضوئي');
  });

  it('skips a scene whose parameters are invalid', () => {
    const board = { pages: [], active: 0 } as unknown as AgentBoard;
    const result = applyAgentActions(board, [AgentAction.parse({ type: 'scene', scene: 'circuit', params: { closed: 'maybe' } })], { isAr: false });
    expect(result.applied).toBe(0);
    expect(result.board.pages[0]?.nodes.filter((n) => n.type === 'scene').length ?? 0).toBe(0);
  });
});
