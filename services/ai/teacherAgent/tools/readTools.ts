/** Read-only tools: look at the board, the icons, the scenes and the 3D models. They change nothing. */
import { buildWorldDigest } from '../world';
import { findFreeFootprint } from '../executor';
import { ICON_NAMES, iconForText } from '../icons';
import { scenePromptLines } from '../scenes/chooser';
import { MODELS } from '../model3d/models';
import type { McpTool } from './registry';

const num = (description: string, extra: Record<string, unknown> = {}) => ({ type: 'number', description, ...extra });

export const readTools: McpTool[] = [
  {
    name: 'board.get_world',
    kind: 'read',
    description: 'Read what is on the board now: items, their positions, and free space. Call this before placing things.',
    inputSchema: { type: 'object', properties: {} },
    handler: (_args, ctx) => ({ data: buildWorldDigest(ctx.board) }),
  },
  {
    name: 'board.find_free_space',
    kind: 'read',
    description: 'Find an empty spot on the board for a box of the given width and height.',
    inputSchema: {
      type: 'object',
      properties: { w: num('width', { minimum: 1, maximum: 2000 }), h: num('height', { minimum: 1, maximum: 2000 }) },
      required: ['w', 'h'],
    },
    handler: (args, ctx) => {
      const rect = findFreeFootprint((ctx.board.pages[ctx.board.active ?? 0]?.nodes ?? []), Number(args.w), Number(args.h));
      return { data: { x: rect.x, y: rect.y, w: rect.w, h: rect.h } };
    },
  },
  {
    name: 'assets.search_icons',
    kind: 'read',
    description: 'Find icon names that match a word. Returns up to 12 names.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', maxLength: 80 } }, required: ['query'] },
    handler: (args) => {
      const q = String(args.query).toLowerCase().trim();
      const direct = iconForText(q);
      const names = ICON_NAMES.filter((n) => n.toLowerCase().includes(q)).slice(0, 12);
      return { data: { best: direct, names: direct && !names.includes(direct) ? [direct, ...names].slice(0, 12) : names } };
    },
  },
  {
    name: 'assets.search_scenes',
    kind: 'read',
    description: 'List the ready-made scenes that can be placed on the board.',
    inputSchema: { type: 'object', properties: {} },
    handler: () => ({ data: scenePromptLines() }),
  },
  {
    name: 'models.list',
    kind: 'read',
    description: 'List the built-in 3D models (id and name) that can be placed on the board.',
    inputSchema: { type: 'object', properties: {} },
    handler: () => ({ data: MODELS.map((m) => ({ id: m.id, name: m.en })) }),
  },
];
