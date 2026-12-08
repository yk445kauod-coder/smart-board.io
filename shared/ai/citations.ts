import type { BoardCommand, BoardDoc } from '../board/model';
import { findFreeSpot } from '../board/geometry';

export interface Citation {
  title: string;
  url: string;
}

const MAX_SOURCES = 3;

/** Places a compact source line on the board so citations survive export and Live view. */
export function citationCommands(sources: Citation[], base: BoardDoc, idPrefix = 'sources'): BoardCommand[] {
  const usable = sources
    .map((source) => source.title.trim())
    .filter(Boolean)
    .slice(0, MAX_SOURCES);
  if (usable.length === 0) return [];

  const text = `المصادر: ${usable.map((title, index) => `${index + 1}) ${title}`).join(' · ')}`.slice(0, 5000);
  const spot = findFreeSpot(base, 900, 72, { x: 80, y: 820 });
  return [{
    type: 'element.add',
    element: {
      id: `${idPrefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      kind: 'text',
      ...spot,
      w: 900,
      h: 72,
      text,
      color: '#475569',
      fontSize: 16,
      align: 'end',
      bold: false,
    },
  }];
}
