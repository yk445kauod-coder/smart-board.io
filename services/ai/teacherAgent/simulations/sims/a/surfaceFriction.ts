import type { Bar, DrawCtx, Params, Readout, SimModel } from '../../types';
import { num } from '../util';
import { BLUE, GREEN, MUTED, ORANGE, L, blockSq, clamp, ground, label, paper, vec } from './kit';

interface FrModel extends SimModel {
  x: number;
  v: number;
  moving: boolean;
  push: number;
  fr: number;
  acc: number;
  normal: number;
  muS: number;
  muK: number;
  bars(): Bar[];
}

function create(p: Params): SimModel {
  const mass = Math.max(0.5, num(p, 'mass', 5));
  const muS = clamp(num(p, 'muS', 0.5), 0, 1);
  const m: FrModel = {
    x: 0,
    v: 0,
    moving: false,
    push: clamp(num(p, 'push', 30), 0, 100),
    fr: 0,
    acc: 0,
    normal: mass * 9.8,
    muS,
    muK: clamp(num(p, 'muK', 0.3), 0, muS),
    step(dt: number) {
      if (!m.moving) {
        if (m.push <= m.muS * m.normal) {
          m.v = 0;
          m.acc = 0;
          m.fr = m.push;
          return;
        }
        m.moving = true;
      }
      const a0 = (m.push - m.muK * m.normal) / mass;
      m.acc = a0;
      m.fr = m.muK * m.normal;
      const vNew = m.v + a0 * dt;
      if (vNew <= 0 && a0 <= 0) {
        m.v = 0;
        m.acc = 0;
        m.moving = false;
        m.fr = m.push;
        return;
      }
      m.x += ((m.v + vNew) / 2) * dt;
      m.v = vNew;
    },
    readouts(): Readout[] {
      return [
        { key: 'push', label: { ar: 'القوة المطبقة', en: 'Applied force' }, value: m.push, unit: 'N', digits: 1 },
        { key: 'fr', label: { ar: 'قوة الاحتكاك الحالية', en: 'Friction now' }, value: m.fr, unit: 'N', digits: 1 },
        { key: 'smax', label: { ar: 'أقصى احتكاك ساكن', en: 'Max static friction' }, value: m.muS * m.normal, unit: 'N', digits: 1 },
        { key: 'kin', label: { ar: 'احتكاك حركي', en: 'Kinetic friction' }, value: m.muK * m.normal, unit: 'N', digits: 1 },
        { key: 'a', label: { ar: 'التسارع', en: 'Acceleration' }, value: m.acc, unit: 'm/s²', digits: 2 },
        { key: 'v', label: { ar: 'السرعة', en: 'Speed' }, value: m.v, unit: 'm/s', digits: 2 },
      ];
    },
    bars(): Bar[] {
      const top = Math.max(1, m.push, m.muS * m.normal);
      return [
        { key: 'push', label: { ar: 'المطبقة', en: 'Applied' }, value: m.push, max: top, color: BLUE },
        { key: 'fr', label: { ar: 'الاحتكاك', en: 'Friction' }, value: m.fr, max: top, color: ORANGE },
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as FrModel;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const gy = h * 0.7;
    const x0 = w * 0.06;
    const x1 = w * 0.94;
    ground(ctx, x0, x1, gy);
    const pos = ((m.x % 12) + 12) % 12;
    const bx = x0 + 40 + (pos / 12) * (x1 - x0 - 80);
    const sc = (w * 0.22) / 100;
    blockSq(ctx, bx, gy - 30, 60, BLUE, 'm');
    vec(ctx, bx + 34, gy - 30, m.push * sc, 0, BLUE, L(isAr, 'F', 'F'));
    vec(ctx, bx - 34, gy - 30, -m.fr * sc, 0, ORANGE, L(isAr, 'احتكاك', 'f'));
    const status = m.moving ? L(isAr, 'الجسم يتحرك', 'Moving') : L(isAr, 'الجسم ساكن', 'At rest');
    label(ctx, status, w / 2, 20, { size: 15, align: 'center', color: m.moving ? GREEN : MUTED });
    label(ctx, L(isAr, 'سطح خشن (الاحتكاك يعاكس الحركة)', 'Rough surface (friction opposes motion)'), w / 2, gy + 24, { size: 12, color: MUTED, align: 'center' });
    label(ctx, L(isAr, 'القوة (نيوتن)', 'Force (N)'), w * 0.06, h * 0.9, { size: 12, color: MUTED });
  },
};
