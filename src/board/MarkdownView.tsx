import { useEffect, useMemo, useRef, useState } from 'react';
import { marked } from 'marked';
import markedKatex from 'marked-katex-extension';
import DOMPurify from 'dompurify';
import { renderDiagram } from './diagrams';

marked.use(markedKatex({ throwOnError: false, nonStandard: true }));

function renderMarkdown(markdown: string): string {
  const raw = marked.parse(markdown, { gfm: true, breaks: true }) as string;
  return DOMPurify.sanitize(raw, {
    USE_PROFILES: { html: true, svg: true },
    ADD_ATTR: ['style', 'class', 'aria-hidden'],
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

export function MarkdownView({ markdown, timeline = false, live = false }: { markdown: string; timeline?: boolean; live?: boolean }) {
  const visible = useTypewriter(markdown, live);
  const html = useMemo(() => renderMarkdown(visible), [visible]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    let active = true;
    const blocks = [...root.querySelectorAll('pre > code.language-mermaid')];
    void (async () => {
      for (const block of blocks) {
        const code = block.textContent ?? '';
        try {
          const rendered = await renderDiagram('mermaid', code);
          if (!active) return;
          const image = document.createElement('img');
          image.src = rendered.src;
          image.alt = 'Mermaid diagram';
          image.className = 'md-mermaid';
          block.parentElement?.replaceWith(image);
        } catch {
          // Keep the code block if Mermaid cannot render it.
        }
      }
    })();
    return () => { active = false; };
  }, [html]);

  return (
    <div
      ref={containerRef}
      className={`markdown-body${timeline ? ' markdown-timeline' : ''}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
