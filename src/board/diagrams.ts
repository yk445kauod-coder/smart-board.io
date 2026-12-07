import type { BoardCommand, BoardDoc } from '../../shared/board/model';
import type { LessonScript } from '../../shared/ai/protocol';
import { applyCommand } from '../../shared/board/reducer';
import { findFreeSpot } from '../../shared/board/geometry';

export type DiagramKind = 'mermaid' | 'latex';

export interface RenderedDiagram {
  src: string;
  w: number;
  h: number;
}

let mermaidReady: Promise<typeof import('mermaid').default> | null = null;

async function getMermaid() {
  if (!mermaidReady) {
    mermaidReady = import('mermaid').then(({ default: mermaid }) => {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'neutral',
        fontFamily: 'Tajawal, system-ui, sans-serif',
        flowchart: { htmlLabels: false, curve: 'basis' },
      });
      return mermaid;
    });
  }
  return mermaidReady;
}

function normalizeMindmap(code: string): string {
  if (!/^\s*mindmap\b/i.test(code)) return code;
  const all = code.split(/\r?\n/);
  const start = all.findIndex((line) => /^\s*mindmap\b/i.test(line));
  const lines = all.slice(start + 1).map((line) => line.trim()).filter(Boolean);
  const rootLine = lines.shift() ?? '';
  const root = rootLine.match(/^\((.*)\)$|^\(\((.*)\)\)$|^(.+?)\(\((.*)\)\)$/);
  const label = (root?.[1] ?? root?.[2] ?? root?.[4] ?? root?.[3] ?? rootLine).replace(/[()]/g, '').trim() || 'الموضوع';
  const safe = (value: string) => value.replace(/"/g, '"');
  const nodes = lines.map((line, index) => `  n${index + 1}["${safe(line.replace(/^[-*]\s*/, ''))}"]`).join('\n');
  const edges = lines.map((_, index) => `  root --> n${index + 1}`).join('\n');
  return `flowchart TD\n  root["${safe(label)}"]\n${nodes}\n${edges}`;
}

async function renderMermaid(code: string): Promise<RenderedDiagram> {
  const mermaid = await getMermaid();
  const id = `smartboard-mermaid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const { svg } = await mermaid.render(id, normalizeMindmap(code));
  if (/syntax error/i.test(svg)) throw new Error('mermaid syntax error');
  return {
    src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    w: 680,
    h: 420,
  };
}

async function renderLatex(latex: string): Promise<RenderedDiagram> {
  const [{ default: katex }, { toPng }] = await Promise.all([
    import('katex'),
    import('html-to-image'),
  ]);
  const host = document.createElement('div');
  host.style.cssText = [
    'position:fixed',
    'left:0',
    'top:0',
    'z-index:-1',
    'display:inline-block',
    'padding:18px 24px',
    'background:#ffffff',
    'color:#0f172a',
    'font-size:44px',
    'line-height:1.25',
    'direction:ltr',
  ].join(';');
  host.innerHTML = katex.renderToString(latex, {
    displayMode: true,
    throwOnError: true,
    strict: 'ignore',
    trust: false,
  });
  document.body.appendChild(host);
  try {
    const rect = host.getBoundingClientRect();
    const src = await toPng(host, { pixelRatio: 2, backgroundColor: '#ffffff', cacheBust: true, skipFonts: true });
    return { src, w: Math.max(160, Math.round(rect.width)), h: Math.max(80, Math.round(rect.height)) };
  } finally {
    host.remove();
  }
}

export async function renderDiagram(kind: DiagramKind, source: string): Promise<RenderedDiagram> {
  return kind === 'mermaid' ? renderMermaid(source) : renderLatex(source);
}

/**
 * Diagram ops are rendered in the browser because Mermaid and KaTeX need a DOM.
 * The server validates their source and never executes it.
 */
export async function diagramCommands(script: LessonScript, base: BoardDoc): Promise<BoardCommand[]> {
  const commands: BoardCommand[] = [];
  let working = base;
  for (const [stepIndex, step] of script.steps.entries()) {
    for (const [opIndex, op] of step.ops.entries()) {
      if (op.op !== 'mermaid' && op.op !== 'latex') continue;
      const kind: DiagramKind = op.op === 'mermaid' ? 'mermaid' : 'latex';
      let rendered: RenderedDiagram;
      try {
        rendered = op.op === 'mermaid'
          ? await renderDiagram('mermaid', op.code)
          : await renderDiagram('latex', op.latex);
      } catch {
        continue;
      }
      const w = Math.min(1000, Math.max(160, op.w ?? rendered.w));
      const h = Math.min(700, Math.max(80, op.h ?? Math.round((rendered.h / rendered.w) * w)));
      const spot = findFreeSpot(working, w, h, { x: op.x ?? 900, y: op.y ?? 240 });
      const command: BoardCommand = {
        type: 'element.add',
        element: {
          id: `diagram-${stepIndex + 1}-${opIndex + 1}`,
          kind: 'image',
          ...spot,
          w,
          h,
          src: rendered.src,
          alt: kind === 'mermaid' ? 'Mermaid diagram' : 'LaTeX formula',
        },
      };
      working = applyCommand(working, command);
      commands.push(command);
    }
  }
  return commands;
}
