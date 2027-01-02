export type Language = string;
export type LayoutMode = 'freestyle' | 'diagram' | 'timeline';
export type TeachingMode = 'classroom' | 'online' | 'self-study';
export type ToolType =
  | 'pointer'
  | 'pan'
  | 'pen'
  | 'highlighter'
  | 'eraser'
  // Manual Creation Tools
  | 'add-note'
  | 'add-text'
  | 'add-image'
  | 'add-shape'
  | 'add-ruler'
  // Advanced creation tools
  | 'add-arrow'
  | 'add-line'
  | 'add-equation'
  | 'add-table'
  | 'add-diagram'
  | 'add-mindmap'
  | 'add-flowchart'
  | 'add-timeline'
  | 'add-sticky'
  // Classroom panels
  | 'atlas'
  | 'lab';

export type BoardTheme = 'white' | 'chalk' | 'black' | 'cream';

export type LessonDetail = 'brief' | 'detailed';
export type ToolbarPosition = 'top' | 'left';
export type LessonMode =
  | 'continue'
  | 'new-board'
  | 'full-lesson'
  | 'full-board'
  | 'revision'
  | 'activities'
  | 'explain'
  | 'simplify'
  | 'expand'
  | 'summarize'
  | 'visualize'
  | 'arrange'
  | 'questions'
  | 'translate'
  | 'solve'
  | 'pdf-to-board';

export interface TeacherPersona {
  name: string;
  language: Language;
  /** Language used by the AI Teacher for replies/speech (defaults to `language` when unset). */
  aiLanguage?: Language;
  subject: string;
  personality: string;
  voice: 'male' | 'female';
  ttsMode?: 'gemini' | 'browser' | 'off';
  mode?: TeachingMode;
  topic?: string;
  /** Cursor swarm effect for AI Teacher edits. Undefined or true means on; manual drawing never uses it. */
  swarmEffect?: boolean;
}

export const aiLangOf = (s: Pick<TeacherPersona, 'language' | 'aiLanguage'>): Language =>
  s.aiLanguage || s.language;

export type KnowledgeKind = 'pdf' | 'text' | 'notes';

export interface KnowledgeDoc {
  id: string;
  name: string;
  kind: KnowledgeKind;
  text: string;
  pages?: number;
  addedAt: number;
}

export interface PDFPageAnnotation {
  id: string;
  kind: 'pen' | 'note' | 'eraser';
  points?: { x: number; y: number }[];
  color?: string;
  strokeWidth?: number;
  text?: string;
  x?: number;
  y?: number;
}

export interface PDFAnnotation {
  id: string;
  page: number;
  items: PDFPageAnnotation[];
}

export type ElementType =
  | 'note'
  | 'list'
  | 'image'
  | 'wordArt'
  | 'shape'
  | 'sketch'
  | 'code'
  | 'comparison'
  | 'text'
  | 'ruler'
  | 'arrow'
  | 'line'
  | 'equation'
  | 'table'
  | 'diagram'
  | 'mindmap'
  | 'flowchart'
  | 'timeline'
  | 'sticky'
  | 'atlas'
  | 'periodic'
  | 'simulation'
  | 'model3d'
  | 'r3dfr';

// React Flow Data Interface
export interface ElementData {
  id: string;
  type: ElementType;
  content?: string;
  items?: string[];
  title?: string;
  url?: string;
  /** Pseudo-3D model: model id, optional clip, label and highlight settings. */
  modelId?: string;
  modelClip?: string;
  modelLabels?: boolean;
  modelHighlight?: string;
  libraryEdits?: unknown;
  /** r3Dfr (Realtime 3D Frame-by-Frame Rendering): 3D look laid over the source element. The source element itself is never changed. */
  sourceId?: string;
  r3dfr?: { points: [number, number][]; depth: number; material: string; color: string; spin: boolean };
  description?: string;
  text?: string;
  shapeType?: 'rectangle' | 'circle' | 'ellipse' | 'triangle' | 'diamond' | 'hexagon';
  code?: string;
  language?: string;
  style?: 'normal' | 'bold' | 'highlight';
  color?: string;
  borderColor?: string;
  rotation?: number;
  simId?: string;
  simParams?: Record<string, number | boolean>;
  simAutoplay?: boolean;
  simIsAr?: boolean;
  width?: number;
  height?: number;

  // For sketches
  points?: {x: number, y: number}[];
  strokeColor?: string;
  strokeWidth?: number;
  isHighlighter?: boolean;
  svgPath?: string;
  isFilled?: boolean;

  // Freehand strokes drawn over a node (e.g. an atlas map)
  sketches?: { color: string; width: number; points: { x: number; y: number }[] }[];

  // For comparison/table
  columns?: { title: string; items: string[] }[];
  rows?: { cells: string[] }[];

  // For equation
  latex?: string;
  displayLatex?: boolean;

  // For arrow/line
  arrowStyle?: string;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;

  // For diagram/mindmap/flowchart/timeline (structured graph)
  graphNodes?: { id: string; label: string; color?: string; level?: number }[];
  graphEdges?: { from: string; to: string; label?: string }[];
  direction?: 'LR' | 'TB';

  // For mind map
  centerLabel?: string;

  // For arrow/labeled nodes
  label?: string;

  // Lesson design fields (AI Teacher): corner radius, soft shadow, frameless picture or icon
  radius?: number;
  shadow?: boolean;
  bare?: boolean;

  // For atlas/periodic nodes
  regionId?: string;
  pins?: Record<string, string>;
  elementNumber?: number;
}

export interface ChatMessage {
  role: 'user' | 'model' | 'assistant';
  text: string;
  timestamp: number;
}

// Structured board command schema (the single contract between AI and board renderer)
export type BoardAction =
  | { action: 'addWordArt'; text: string; x?: number; y?: number; color?: string }
  | { action: 'addList'; title: string; items: string[]; x?: number; y?: number; color?: string }
  | { action: 'addComparison'; title: string; columns: { title: string; items: string[] }[]; x?: number; y?: number }
  | { action: 'addNote'; content: string; x?: number; y?: number; color?: string }
  | { action: 'addText'; text: string; x?: number; y?: number; color?: string }
  | { action: 'addImage'; description: string; x?: number; y?: number }
  | { action: 'addShape'; shapeType?: string; color?: string; x?: number; y?: number; width?: number; height?: number }
  | { action: 'addEquation'; latex: string; x?: number; y?: number; color?: string }
  | { action: 'addTable'; title: string; rows:(string[])[ ]; x?: number; y?: number; color?: string }
  | { action: 'addArrow'; from: string; to: string; label?: string; x?: number; y?: number; color?: string; anchor?: string }
  | { action: 'addLine'; x1: number; y1: number; x2: number; y2: number; color?: string; anchor?: string }
  | { action: 'addMindMap'; title: string; nodes: { id: string; label: string; color?: string }[]; x?: number; y?: number; centerLabel?: string }
  | { action: 'addFlowchart'; title: string; nodes: { id: string; label: string; color?: string }[]; edges: { from: string; to: string; label?: string }[]; x?: number; y?: number }
  | { action: 'addTimeline'; title: string; events: { label: string; description?: string; date?: string }[]; x?: number; y?: number }
  | { action: 'addDiagram'; title: string; items: { label: string; type?: 'node' | 'leaf'; color?: string }[]; x?: number; y?: number }
  | { action: 'addSticky'; content: string; x?: number; y?: number; color?: string }
  | { action: 'addCode'; code: string; language?: string; x?: number; y?: number }
  | { action: 'connect'; from: string; to: string; label?: string }
  | { action: 'update'; id: string; text?: string; content?: string; title?: string; color?: string; items?: string[]; x?: number; y?: number }
  | { action: 'remove'; id: string }
  | { action: 'duplicate'; id: string; x?: number; y?: number }
  | { action: 'openPdf' }
  | { action: 'openScience' }
  | { action: 'openAtlas' }
  | { action: 'newBoard'; title?: string }
  | { action: 'setTheme'; theme: BoardTheme };

export interface BoardCommand {
  action: string;
  [key: string]: unknown;
}

export interface SearchSource {
  title: string;
  url: string;
  snippet?: string;
}

export interface LessonRequest {
  mode: LessonMode;
  prompt: string;
  language: string;
  subject: string;
  detail: LessonDetail;
  durationMinutes?: number;
  audience?: 'student' | 'class';
  sources?: SearchSource[];
  context?: BoardContext;
}

export interface BoardContext {
  selectedElements?: { id: string; type: string; text?: string; title?: string; items?: string[]; content?: string; hasMapStrokes?: number }[];
  pdfText?: string;
  pdfPages?: number[];
  previousActions?: string[];
  boardSummary?: string;
}

export interface AICacheEntry {
  key: string;
  response: string;
  model: string;
  createdAt: number;
}

export interface ProjectData {
  version: 1;
  savedAt: number;
  settings: TeacherPersona;
  nodes: unknown[];
  edges: unknown[];
  annotations?: unknown[];
  pdf?: { name: string; dataUrl: string; annotations: unknown[] };
  pdfAnnotations?: unknown[];
  chatMessages: ChatMessage[];
  /** Original-engine extras persisted with the board. */
  slides?: unknown[];
  currentSlideIndex?: number;
  boardMode?: BoardMode;
  boardTheme?: BoardTheme;
  penColor?: string;
  penSize?: number;
  activeShape?: string;
  knowledgeDocs?: KnowledgeDoc[];
}

export type BoardMode = 'slides' | 'infinite';

export interface SlideData< TNode = unknown, TEdge = unknown> {
  id: string;
  name: string;
  nodes: TNode[];
  edges: TEdge[];
  viewport?: { x: number; y: number; zoom: number };
}
