import { useEffect, useMemo, useRef, useState } from 'react';
import { marked } from 'marked';
import markedKatex from 'marked-katex-extension';
import DOMPurify from 'dompurify';
import { renderDiagram } from './diagrams';

marked.use(markedKatex({ throwOnError: false, nonStandard: true }));

function prepareMarkdown(markdown: string): string {
  return markdown.replace(/```mermaid\s*\n(mindmap[\s\S]*?)```/gi, (_match, code: string) =>
    `<div data-mindmap="${encodeURIComponent(code)}"></div>`);
}

function renderMarkdown(markdown: string): string {
  const raw = marked.parse(prepareMarkdown(markdown), { gfm: true, breaks: true }) as string;
  return DOMPurify.sanitize(raw, {
    USE_PROFILES: { html: true, svg: true },
    ADD_ATTR: ['style', 'class', 'aria-hidden', 'data-mindmap'],
  });
}

function useTypewriter(text: string, enabled: boolean): string {
  const [shown, setShown] = useState(0);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    if (!enabled || reduced) return;
    let index = 0;
    const step = Math.max(2, Math.ceil(text.length / 500));
    const id = window.setInterval(() => {
      index = Math.min(text.length, index + step);
      setShown(index);
      if (index >= text.length) window.clearInterval(id);
    }, 16);
    return () => window.clearInterval(id);
  }, [text, enabled, reduced]);
  return !enabled || reduced ? text : text.slice(0, shown);
}

function mindmapNode(code: string): HTMLElement {
  const all = code.split(/\r?\n/);
  const start = all.findIndex((line) => /^\s*mindmap\b/i.test(line));
  const lines = all.slice(start + 1).map((line) => line.trim()).filter(Boolean);
  const rootLine = lines.shift() ?? 'الموضوع';
  const root = rootLine.match(/^(.+?)\(\((.*)\)\)$/) ?? rootLine.match(/^\(\((.*)\)\)$/);
  const label = (root?.[2] ?? root?.[1] ?? rootLine).replace(/[()]/g, '').trim() || 'الموضوع';
  const wrap = document.createElement('div');
  wrap.className = 'md-mindmap';
  const center = document.createElement('div');
  center.className = 'md-mindmap-root';
  center.textContent = label;
  const branches = document.createElement('div');
  branches.className = 'md-mindmap-branches';
  for (const line of lines) {
    const branch = document.createElement('span');
    branch.className = 'md-mindmap-branch';
    branch.textContent = line.replace(/^[-*]\s*/, '');
    branches.appendChild(branch);
  }
  wrap.append(center, branches);
  return wrap;
}

export function MarkdownView({ markdown, timeline = false, visual = false, live = false }: { markdown: string; timeline?: boolean; visual?: boolean; live?: boolean }) {
  const visible = useTypewriter(markdown, live);
  const html = useMemo(() => renderMarkdown(visible), [visible]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    let active = true;
    for (const node of root.querySelectorAll('[data-mindmap]')) {
      const code = decodeURIComponent(node.getAttribute('data-mindmap') ?? '');
      node.replaceWith(mindmapNode(code));
    }
    const blocks = [...root.querySelectorAll('pre > code.language-mermaid')];
    void (async () => {
      for (const block of blocks) {
        const code = block.textContent ?? '';
        if (/^\s*mindmap\b/i.test(code)) {
          block.parentElement?.replaceWith(mindmapNode(code));
          continue;
        }
        try {
          const rendered = await renderDiagram('mermaid', code);
          if (!active) return;
          const image = document.createElement('img');
          image.src = rendered.src;
          image.alt = 'Mermaid diagram';
          image.className = 'md-mermaid';
          block.parentElement?.replaceWith(image);
        } catch {
          if (!active) return;
          const fallback = document.createElement('div');
          fallback.className = 'md-diagram-fallback';
          fallback.textContent = 'تعذّر رسم المخطط. جرّب إعادة توليده بصيغة flowchart.';
          block.parentElement?.replaceWith(fallback);
        }
      }
    })();
    const removeMermaidErrors = () => {
      for (const node of document.body.querySelectorAll('div, svg')) {
        if (root.contains(node)) continue;
        if (/Syntax error in text|mermaid version/i.test(node.textContent ?? '')) node.remove();
      }
    };
    removeMermaidErrors();
    const cleanup = window.setTimeout(removeMermaidErrors, 150);
    return () => { active = false; window.clearTimeout(cleanup); };
  }, [html]);

  return (
    <div
      ref={containerRef}
      className={`markdown-body${timeline ? ' markdown-timeline' : ''}${visual ? ' markdown-visuals' : ''}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
