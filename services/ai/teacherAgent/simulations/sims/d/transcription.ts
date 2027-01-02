import type { Bar, DrawCtx, Params, SimModel, SimModule } from '../../types';
import { K, box, card, clamp, label, ro, tr } from './kit';
import { flag, num } from '../util';

/** Coding strand of a short made-up gene: Met-Ala-Lys-Val-Pro-Gly-Trp-Asp-stop. */
const GENE = 'ATGGCCAAAGTTCCCGGGTGGGATTAA';
/** Standard genetic code, bases in T, C, A, G order (index = 16·first + 4·second + third). */
const CODE = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
const BASE = 'TCAG';
const BASE_COLOR: Record<string, string> = { A: '#16a34a', T: '#dc2626', G: '#d97706', C: '#2563eb', U: '#7c3aed' };

/** One-letter amino acid (or '*' for stop) for a DNA-style codon. */
function aminoOf(codon: string): string {
  const i = BASE.indexOf(codon[0] ?? '') * 16 + BASE.indexOf(codon[1] ?? '') * 4 + BASE.indexOf(codon[2] ?? '');
  return CODE[i] ?? '?';
}

interface TX extends SimModel {
  t: number;
  speed: number;
  seq: string;
  mrna: string;
  aaList: string[];
  stopAt: number;
  period: number;
}

/** Progress at time t: bases copied, codons read by the ribosome, and whether it reached stop. */
function state(m: TX): { tb: number; cod: number; total: number; peptide: number; stopped: boolean } {
  const L = m.seq.length;
  const tau = m.t % m.period;
  const tb = Math.min(L, m.speed * tau);
  const total = m.stopAt >= 0 ? m.stopAt + 1 : Math.floor(L / 3);
  // The ribosome starts after 6 bases are copied and reads one codon per 3 bases.
  const cod = Math.min(total, Math.max(0, Math.floor((m.speed * tau - 6) / 3)));
  return {
    tb,
    cod,
    total,
    peptide: Math.min(cod, m.aaList.length),
    stopped: m.stopAt >= 0 && cod > m.stopAt,
  };
}

function create(p: Params): SimModel {
  const speed = clamp(num(p, 'speed', 8), 2, 30);
  const mut = flag(p, 'mutation', false);
  const seq = mut ? `${GENE.slice(0, 6)}T${GENE.slice(7)}` : GENE;
  const mrna = seq.replace(/T/g, 'U');
  const aaList: string[] = [];
  let stopAt = -1;
  for (let i = 0; i + 2 < seq.length; i += 3) {
    const a = aminoOf(mrna.slice(i, i + 3).replace(/U/g, 'T'));
    if (a === '*') {
      stopAt = aaList.length;
      break;
    }
    aaList.push(a);
  }
  const period = seq.length / speed + 2.5;
  const m: TX = {
    t: 0,
    speed,
    seq,
    mrna,
    aaList,
    stopAt,
    period,
    step(dt: number) {
      m.t += clamp(dt, 0, 0.1);
    },
    readouts() {
      const s = state(m);
      return [
        ro('tb', 'القواعد المنسوخة', 'Bases copied', s.tb, '', 0),
        ro('codons', 'الكودونات المقروءة', 'Codons read', s.cod, '', 0),
        ro('peptide', 'طول البروتين (حمض أميني)', 'Protein length (amino acids)', s.peptide, '', 0),
        ro('stop', 'وصل لكودون التوقف (1 = نعم)', 'Reached stop codon (1 = yes)', s.stopped ? 1 : 0, '', 0),
      ];
    },
    bars(): Bar[] {
      const s = state(m);
      return [
        { key: 'copy', label: { ar: 'النسخ', en: 'Transcription' }, value: s.tb, max: seq.length, color: K.blue },
        { key: 'read', label: { ar: 'الترجمة', en: 'Translation' }, value: s.cod, max: Math.max(1, s.total), color: K.violet },
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as TX;
    const { ctx, w, h } = d;
    card(d, tr(d, 'من الحمض النووي إلى البروتين', 'From DNA to protein'));
    const s = state(m);
    const L = m.seq.length;
    const x0 = 92;
    const cw = Math.max(6, Math.min(15, (w - x0 - 24) / L));
    const rowY = { dna: h * 0.25, tpl: h * 0.35, mrna: h * 0.55, aa: h * 0.8 };
    const rowLabel = (y: number, ar: string, en: string) => label(ctx, tr(d, ar, en), 14, y, { size: 11, color: K.sub, weight: 700 });
    rowLabel(rowY.dna, 'الحمض النووي', 'DNA (coding)');
    rowLabel(rowY.tpl, 'الشريط الناسخ', 'Template strand');
    rowLabel(rowY.mrna, 'RNA المرسال', 'mRNA');
    rowLabel(rowY.aa, 'البروتين', 'Protein');
    const complement: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' };
    for (let i = 0; i < L; i++) {
      const cx = x0 + i * cw + cw / 2;
      const base = m.seq[i] ?? 'A';
      const copied = i < s.tb;
      label(ctx, base, cx, rowY.dna, { size: Math.min(14, cw), color: BASE_COLOR[base] ?? K.ink, align: 'center', weight: 700 });
      label(ctx, complement[base] ?? 'A', cx, rowY.tpl, { size: Math.min(13, cw), color: K.faint, align: 'center', weight: 600 });
      const rb = m.mrna[i] ?? 'A';
      label(ctx, rb, cx, rowY.mrna, { size: Math.min(14, cw), color: copied ? BASE_COLOR[rb] ?? K.ink : '#cbd5e1', align: 'center', weight: 700 });
    }
    // Ribosome: box around the codon being read now.
    if (s.cod < s.total) {
      const bx = x0 + s.cod * 3 * cw;
      ctx.save();
      ctx.strokeStyle = K.violet;
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 1, rowY.mrna - cw * 0.9, cw * 3 - 2, cw * 1.8);
      ctx.restore();
    }
    // Protein: one box per codon read.
    m.aaList.forEach((a, k) => {
      if (k >= s.peptide) return;
      const cx = x0 + k * 3 * cw + (3 * cw) / 2;
      box(ctx, cx - 11, rowY.aa - 11, 22, 22, 6, '#ede9fe', K.violet);
      label(ctx, a, cx, rowY.aa, { size: 13, color: K.violet, align: 'center', weight: 800 });
    });
    if (s.stopped && m.stopAt >= 0) {
      const cx = x0 + m.stopAt * 3 * cw + (3 * cw) / 2;
      label(ctx, tr(d, 'توقف', 'STOP'), cx, rowY.aa, { size: 11, color: K.red, align: 'center', weight: 800 });
    }
    label(ctx, tr(d, 'الشريط الناسخ مكمل للحمض النووي (A↔T، G↔C)', 'Template is the complement of the coding strand (A↔T, G↔C)'), w / 2, h - 16, { size: 11, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
