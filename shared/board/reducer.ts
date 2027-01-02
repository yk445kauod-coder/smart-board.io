import {
  BoardCommand,
  BoardDoc,
  BoardElement,
  type BoardSlide,
  BOARD_VERSION,
} from './model';
import { clampElement, nextZ, normalizeZ, translateElement } from './geometry';
import { rebindConnectors } from './engine/connectors';

export class BoardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BoardError';
  }
}

function requireElement(doc: BoardDoc, id: string): BoardElement {
  const el = doc.elements.find((e) => e.id === id);
  if (!el) throw new BoardError(`element not found: ${id}`);
  return el;
}

function newSlideId(): string {
  return `slide-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function currentSlide(doc: BoardDoc): BoardSlide {
  const active = doc.slides[doc.activeSlide];
  return {
    id: active?.id ?? 'slide-1',
    title: active?.title ?? '',
    background: doc.background,
    elements: doc.elements,
    document: doc.document,
    mode: doc.mode === 'infinite' ? 'infinite' : doc.mode === 'canvas' ? 'canvas' : active?.mode ?? 'canvas',
  };
}

function ensureSlides(doc: BoardDoc): BoardSlide[] {
  return doc.slides.length > 0 ? doc.slides : [currentSlide(doc)];
}

/** Mirrors the active page fields into the canonical slide deck. */
function syncActiveSlide(doc: BoardDoc): BoardDoc {
  if (doc.slides.length === 0) return doc;
  const index = Math.min(Math.max(doc.activeSlide, 0), doc.slides.length - 1);
  const page = currentSlide(doc);
  const slides = doc.slides.map((slide, i) =>
    i === index ? { ...slide, ...page, id: slide.id, title: slide.title } : slide,
  );
  return { ...doc, slides, activeSlide: index };
}

function loadSlide(doc: BoardDoc, index: number): BoardDoc {
  const slide = doc.slides[index];
  if (!slide) throw new BoardError(`slide not found: ${index}`);
  return {
    ...doc,
    activeSlide: index,
    elements: slide.elements,
    document: slide.document,
    background: slide.background,
    mode: 'slides',
  };
}

function applyCommandBase(doc: BoardDoc, command: BoardCommand): BoardDoc {
  switch (command.type) {
    case 'element.add': {
      if (doc.elements.some((e) => e.id === command.element.id)) {
        throw new BoardError(`duplicate element id: ${command.element.id}`);
      }
      if (doc.elements.length >= 2000) throw new BoardError('board is full');
      const element = clampElement({ ...command.element, z: command.element.z ?? nextZ(doc) });
      return { ...doc, elements: [...doc.elements, element] };
    }
    case 'element.replace': {
      const existing = requireElement(doc, command.element.id);
      const element = clampElement({ ...command.element, z: command.element.z ?? existing.z });
      return { ...doc, elements: doc.elements.map((e) => (e.id === element.id ? element : e)) };
    }
    case 'element.move': {
      const ids = new Set(command.ids);
      for (const id of ids) requireElement(doc, id);
      return {
        ...doc,
        elements: doc.elements.map((e) =>
          ids.has(e.id) ? clampElement(translateElement(e, command.dx, command.dy)) : e,
        ),
      };
    }
    case 'element.delete': {
      const ids = new Set(command.ids);
      for (const id of ids) requireElement(doc, id);
      return { ...doc, elements: doc.elements.filter((e) => !ids.has(e.id)) };
    }
    case 'element.duplicate': {
      const source = requireElement(doc, command.id);
      if (doc.elements.some((e) => e.id === command.newId)) {
        throw new BoardError(`duplicate element id: ${command.newId}`);
      }
      if (doc.elements.length >= 2000) throw new BoardError('board is full');
      const copy = clampElement({
        ...structuredClone(source),
        id: command.newId,
        z: nextZ(doc),
      });
      const moved = clampElement(translateElement(copy, command.dx ?? 24, command.dy ?? 24));
      return { ...doc, elements: [...doc.elements, moved] };
    }
    case 'element.reorder': {
      const index = doc.elements.findIndex((e) => e.id === command.id);
      if (index < 0) throw new BoardError(`element not found: ${command.id}`);
      const elements = [...doc.elements];
      const [target] = elements.splice(index, 1);
      if (!target) throw new BoardError(`element not found: ${command.id}`);
      if (command.direction === 'front') elements.push(target);
      else if (command.direction === 'back') elements.unshift(target);
      else if (command.direction === 'forward') {
        elements.splice(Math.min(index + 1, elements.length), 0, target);
      } else {
        elements.splice(Math.max(index - 1, 0), 0, target);
      }
      return normalizeZ({ ...doc, elements });
    }
    case 'element.patch': {
      const existing = requireElement(doc, command.id);
      const parsed = BoardElement.safeParse({
        ...existing,
        ...command.patch,
        id: existing.id,
        kind: existing.kind,
      });
      if (!parsed.success) throw new BoardError(`invalid change for element ${command.id}`);
      const next = clampElement({ ...parsed.data, z: existing.z });
      return { ...doc, elements: doc.elements.map((e) => (e.id === command.id ? next : e)) };
    }
    case 'board.clear':
      return { ...doc, elements: [] };
    case 'board.background':
      return { ...doc, background: command.color };
    case 'board.title':
      return { ...doc, title: command.title };
    case 'board.slide.add': {
      const base = syncActiveSlide(doc);
      const slides = ensureSlides(base);
      if (slides.length >= 100) throw new BoardError('slide limit reached');
      const index = base.slides.length > 0 ? base.activeSlide + 1 : 1;
      const next: BoardSlide = {
        id: newSlideId(),
        title: command.title ?? '',
        background: base.background,
        elements: [],
        document: '',
        mode: 'canvas',
      };
      return {
        ...base,
        slides: [...slides.slice(0, index), next, ...slides.slice(index)],
        activeSlide: index,
        elements: [],
        document: '',
        background: next.background,
        mode: 'slides',
      };
    }
    case 'board.slide.duplicate': {
      const base = syncActiveSlide(doc);
      const slides = ensureSlides(base);
      if (slides.length >= 100) throw new BoardError('slide limit reached');
      const source = slides[base.activeSlide];
      if (!source) throw new BoardError(`slide not found: ${base.activeSlide}`);
      const copy: BoardSlide = {
        ...structuredClone(source),
        id: newSlideId(),
        title: source.title,
        elements: structuredClone(source.elements),
      };
      const index = base.activeSlide + 1;
      const next = { ...base, slides: [...slides.slice(0, index), copy, ...slides.slice(index)], activeSlide: index };
      return loadSlide(next, index);
    }
    case 'board.slide.delete': {
      const base = syncActiveSlide(doc);
      const slides = ensureSlides(base);
      if (slides.length <= 1) throw new BoardError('cannot delete the last slide');
      const index = Math.min(base.activeSlide, slides.length - 1);
      const nextSlides = slides.filter((_, i) => i !== index);
      const nextIndex = Math.min(index, nextSlides.length - 1);
      return loadSlide({ ...base, slides: nextSlides, activeSlide: nextIndex }, nextIndex);
    }
    case 'board.slide.select': {
      const base = syncActiveSlide(doc);
      const slides = ensureSlides(base);
      if (command.index >= slides.length) throw new BoardError(`slide not found: ${command.index}`);
      return loadSlide({ ...base, slides }, command.index);
    }
    case 'board.mode': {
      const slides = command.mode === 'slides' && doc.slides.length === 0 ? ensureSlides(doc) : doc.slides;
      return { ...doc, mode: command.mode, slides, activeSlide: slides.length ? Math.min(doc.activeSlide, slides.length - 1) : 0 };
    }
    case 'board.document':
      return { ...doc, document: command.markdown, ...(command.mode ? { mode: command.mode } : {}) };
    case 'board.restore':
      return command.doc;
    case 'board.new':
      return doc;
    default: {
      const exhaustive: never = command;
      throw new BoardError(`unsupported command: ${JSON.stringify(exhaustive)}`);
    }
  }
}

/**
 * The only mutation path for the board. Users, tools and (later) the agent all
 * produce BoardCommand values; undo/redo, autosave and replay derive from here.
 */
export function applyCommand(doc: BoardDoc, command: BoardCommand): BoardDoc {
  return syncActiveSlide(rebindConnectors(applyCommandBase(doc, command)));
}

export interface History {
  past: BoardDoc[];
  present: BoardDoc;
  future: BoardDoc[];
}

export const HISTORY_LIMIT = 100;

export function createHistory(doc: BoardDoc): History {
  return { past: [], present: doc, future: [] };
}

export function commit(history: History, input: unknown): History {
  const command = BoardCommand.parse(input);
  const next = applyCommand(history.present, command);
  const past = [...history.past, history.present].slice(-HISTORY_LIMIT);
  return { past, present: next, future: [] };
}

/** Applies an agent step as one undoable transaction; no partial write on failure. */
export function commitBatch(history: History, inputs: unknown[]): History {
  if (inputs.length === 0) return history;
  let next = history.present;
  for (const input of inputs) {
    next = applyCommand(next, BoardCommand.parse(input));
  }
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
  };
}

export function undo(history: History): History {
  const previous = history.past[history.past.length - 1];
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future].slice(0, HISTORY_LIMIT),
  };
}

export function redo(history: History): History {
  const [next, ...rest] = history.future;
  if (!next) return history;
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: rest,
  };
}

export function canUndo(history: History): boolean {
  return history.past.length > 0;
}

export function canRedo(history: History): boolean {
  return history.future.length > 0;
}

/** Remote/agent sync replaces the present without touching local history. */
export function replacePresent(history: History, doc: BoardDoc): History {
  return { ...history, present: { ...doc, version: BOARD_VERSION } };
}
