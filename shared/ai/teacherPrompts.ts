/**
 * Prompt pieces shared by the teacher agent and the compact-provider path.
 * The first words of each system prompt are markers: the compact path keeps a
 * request only when one of its system prompts carries a marker, so a lesson
 * plan or an agent turn is never swapped for the legacy ops prompt.
 */
export const AGENT_SYSTEM_START = 'You are the AI Teacher working as an operator';
export const PLAN_SYSTEM_START = 'You plan a classroom lesson.';

export interface PlanContext {
  subject?: string;
  topic?: string;
  teachingMode?: string;
  durationMinutes?: number;
}

export interface PlanPage {
  title: string;
  points: string[];
}

export interface LessonOutline {
  title: string;
  pages: PlanPage[];
}

export function buildPlanSystem(isAr: boolean): string {
  return [
    `${PLAN_SYSTEM_START} Reply with ONE JSON object and nothing else:`,
    '{"title": "...", "pages": [{"title": "...", "points": ["...", "..."]}]}',
    'Use 3 to 6 pages. Each page has 2 to 6 concrete points (definitions, facts, examples, questions).',
    `Write in ${isAr ? 'Arabic' : 'English'}.`,
  ].join('\n');
}

export function buildPlanUser(message: string, context: PlanContext): string {
  return [
    `Lesson request: ${message}`,
    `Subject: ${context.subject || 'general'}`,
    context.topic ? `Topic: ${context.topic}` : '',
    context.teachingMode ? `Lesson mode: ${context.teachingMode}` : '',
    `Duration: ${context.durationMinutes ?? 10} minutes.`,
  ].filter(Boolean).join('\n');
}

export function buildPageMessage(plan: LessonOutline, index: number): string {
  const page = plan.pages[index] ?? { title: "", points: [] };
  const isLast = index === plan.pages.length - 1;
  return [
    `Lesson "${plan.title}", page ${index + 1} of ${plan.pages.length}.`,
    `Start with an addPage action titled "${page.title}", then build this page with cards:`,
    'a title card for the page, then concept, definition, example, steps or bullets cards for these points, each as its own card.',
    isLast ? 'End this page with a summary card that recaps the lesson.' : '',
    `Cover these points: ${page.points.join('; ')}.`,
    'Include a worked example or question. Add a diagram only when the points describe steps, parts, a sequence or a comparison.',
  ].filter(Boolean).join(' ');
}
