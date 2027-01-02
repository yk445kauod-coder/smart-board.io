/**
 * Four designs written by hand as tool calls (not model output). They are used by the
 * unit tests and by the smoke run. Each design ends with a place call, made by placeCall().
 */
import type { ToolCall } from './registry';

export interface HandDesign {
  id: string;
  title: string;
  calls: ToolCall[];
  place: { x: number; y: number; w: number; h: number };
}

type V3 = [number, number, number];
const tool = (name: string, args: Record<string, unknown>): ToolCall => ({ name, arguments: args });
const part = (design: string, id: string, kind: string, position: V3, scale: V3, color: string, rotation: V3 = [0, 0, 0], label?: string): ToolCall =>
  tool('model.add_part', { design, id, kind, position, rotation, scale, color, ...(label ? { label } : {}) });

export const placeCall = (d: HandDesign): ToolCall => tool('model.place_on_board', { design: d.id, ...d.place, title: d.title });

const WATER: HandDesign = {
  id: 'water',
  title: 'جزيء الماء',
  place: { x: 40, y: 40, w: 520, h: 400 },
  calls: [
    tool('model.create', { id: 'water', name: 'جزيء الماء H2O' }),
    part('water', 'o', 'sphere', [0, 0, 0], [0.9, 0.9, 0.9], '#e53935', [0, 0, 0], 'أكسجين'),
    part('water', 'h1', 'sphere', [0.76, -0.59, 0], [0.5, 0.5, 0.5], '#90caf9', [0, 0, 0], 'هيدروجين'),
    tool('model.mirror', { design: 'water', part: 'h1', axis: 'x', newId: 'h2' }),
    part('water', 'b1', 'cylinder', [0.38, -0.295, 0], [0.12, 0.96, 0.12], '#9e9e9e', [0, 0, -128], 'رابطة'),
    part('water', 'b2', 'cylinder', [-0.38, -0.295, 0], [0.12, 0.96, 0.12], '#9e9e9e', [0, 0, 128], 'رابطة'),
    tool('model.set_material', { design: 'water', part: 'o', metalness: 0.1, roughness: 0.3 }),
    tool('model.group', { design: 'water', group: 'molecule', parts: ['o', 'h1', 'h2', 'b1', 'b2'] }),
    tool('model.animate', { design: 'water', kind: 'spin', target: '', speed: 0.6 }),
    tool('model.preview', { design: 'water' }),
  ],
};

const HOUSE: HandDesign = {
  id: 'house',
  title: 'بيت',
  place: { x: 600, y: 40, w: 520, h: 400 },
  calls: [
    tool('model.create', { id: 'house', name: 'بيت بسيط' }),
    part('house', 'ground', 'box', [0, -0.03, 0], [3.4, 0.06, 2.6], '#7cb342', [0, 0, 0], 'أرض'),
    part('house', 'walls', 'box', [0, 0.65, 0], [2, 1.3, 1.6], '#f5e6c8', [0, 0, 0], 'حوائط'),
    part('house', 'roof', 'cone', [0, 1.8, 0], [1.9, 0.9, 1.9], '#c62828', [0, 0, 0], 'سقف'),
    part('house', 'door', 'box', [0, 0.375, 0.83], [0.36, 0.75, 0.06], '#6d4c41', [0, 0, 0], 'باب'),
    part('house', 'win1', 'box', [-0.6, 0.85, 0.83], [0.38, 0.38, 0.06], '#81d4fa'),
    tool('model.mirror', { design: 'house', part: 'win1', axis: 'x', newId: 'win2' }),
    part('house', 'chimney', 'box', [0.65, 1.9, -0.3], [0.25, 0.6, 0.25], '#8d6e63', [0, 0, 0], 'مدخنة'),
    tool('model.animate', { design: 'house', kind: 'orbit', target: '', speed: 0.35 }),
    tool('model.preview', { design: 'house' }),
  ],
};

const PENDULUM: HandDesign = {
  id: 'pendulum',
  title: 'بندول',
  place: { x: 40, y: 480, w: 520, h: 400 },
  calls: [
    tool('model.create', { id: 'pendulum', name: 'البندول البسيط' }),
    part('pendulum', 'base', 'box', [0, -1.4, 0], [1.8, 0.1, 0.9], '#5d4037', [0, 0, 0], 'قاعدة'),
    part('pendulum', 'postl', 'cylinder', [-0.75, -0.1, 0], [0.07, 2.6, 0.07], '#8d6e63'),
    tool('model.mirror', { design: 'pendulum', part: 'postl', axis: 'x', newId: 'postr' }),
    part('pendulum', 'bar', 'box', [0, 1.2, 0], [1.7, 0.1, 0.4], '#8d6e63'),
    part('pendulum', 'pivot', 'sphere', [0, 1.2, 0], [0.14, 0.14, 0.14], '#ffd54f', [0, 0, 0], 'نقطة التعليق'),
    part('pendulum', 'arm', 'cylinder', [0.338, 0.475, 0], [0.05, 1.6, 0.05], '#bdbdbd', [0, 0, -155]),
    tool('model.set_material', { design: 'pendulum', part: 'arm', metalness: 0.9, roughness: 0.3 }),
    part('pendulum', 'bob', 'sphere', [0.676, -0.25, 0], [0.5, 0.5, 0.5], '#e53935', [0, 0, 0], 'الثقل'),
    tool('model.set_material', { design: 'pendulum', part: 'bob', metalness: 0.8, roughness: 0.2 }),
    tool('model.preview', { design: 'pendulum' }),
  ],
};

const gearCalls = (): ToolCall[] => {
  const calls: ToolCall[] = [tool('model.create', { id: 'gear', name: 'ترس' })];
  calls.push(part('gear', 'body', 'cylinder', [0, 0, 0], [1.7, 0.3, 1.7], '#607d8b', [0, 0, 0], 'جسم الترس'));
  calls.push(tool('model.set_material', { design: 'gear', part: 'body', metalness: 0.6, roughness: 0.35 }));
  for (let k = 0; k < 12; k += 1) {
    const a = k * 30;
    const rad = (a * Math.PI) / 180;
    const pos: V3 = [Number((0.95 * Math.sin(rad)).toFixed(4)), 0, Number((0.95 * Math.cos(rad)).toFixed(4))];
    calls.push(part('gear', `t${k}`, 'box', pos, [0.3, 0.36, 0.46], '#b0bec5', [0, a, 0]));
  }
  calls.push(part('gear', 'axle', 'cylinder', [0, 0, 0], [0.4, 0.34, 0.4], '#263238', [0, 0, 0], 'المحور'));
  calls.push(tool('model.animate', { design: 'gear', kind: 'spin', target: '', speed: 0.5 }));
  calls.push(tool('model.preview', { design: 'gear' }));
  return calls;
};

const GEAR: HandDesign = { id: 'gear', title: 'ترس', place: { x: 600, y: 480, w: 520, h: 400 }, calls: gearCalls() };

/** The four designs, in the order they are placed on the board. */
export const HAND_DESIGNS: HandDesign[] = [WATER, HOUSE, PENDULUM, GEAR];
