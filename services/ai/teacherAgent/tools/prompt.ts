/**
 * The compact tool list the model sees. It is generated from the registry, so the prompt and
 * the tools cannot drift apart. Grouped: board, visuals, models, read tools. Each entry shows
 * the tool name and its required arguments only, to keep the prompt short for small models.
 */
import { agentRegistry } from './index';

const READ = new Set(['board.get_world', 'board.find_free_space', 'assets.search_icons', 'assets.search_scenes', 'models.list']);
const VISUAL = new Set([
  'card', 'mindMap', 'flow', 'process', 'timeline', 'cycle', 'comparison', 'kanban', 'canvas', 'numberLine', 'formula',
  'solve', 'plot', 'graph', 'chart', 'fraction', 'geometry', 'venn', 'quiz', 'infographic', 'image', 'scene', 'svg', 'simulation', 'motion',
]);

const short = (name: string): string => name.replace(/^board\./, '');

/** One or more lines per group, each at most `chunk` characters. */
export function toolPromptLines(chunk = 380): string[] {
  const groups: Record<'Board' | 'Visuals' | 'Models' | 'Read', string[]> = { Board: [], Visuals: [], Models: [], Read: [] };
  for (const tool of agentRegistry().list()) {
    if (tool.name === 'board.convert_to_3d') continue;
    const required = tool.inputSchema.required ?? [];
    const entry = `${tool.name}(${required.join(',')})`;
    if (READ.has(tool.name)) groups.Read.push(entry);
    else if (tool.name.startsWith('model.')) groups.Models.push(entry);
    else if (VISUAL.has(short(tool.name))) groups.Visuals.push(entry);
    else groups.Board.push(entry);
  }
  const out: string[] = [];
  for (const [label, entries] of Object.entries(groups)) {
    let line = `${label}:`;
    for (const entry of entries) {
      if (line.length + entry.length + 2 > chunk) {
        out.push(line);
        line = `${label} (more):`;
      }
      line += `${line.endsWith(':') ? ' ' : '; '}${entry}`;
    }
    out.push(line);
  }
  return out;
}
