import { emptyDoc, type BoardDoc } from '../../shared/board/model';
import { applyCommand } from '../../shared/board/reducer';
import { opsToCommands } from '../../shared/ai/protocol';
import type { VisualTemplate } from '../../shared/ai/visuals';

/** Builds a fresh board from a deterministic visual template. */
export function templateBoardDoc(template: VisualTemplate): BoardDoc {
  const base = emptyDoc(template.title);
  const commands = opsToCommands(
    { title: template.title, steps: template.steps },
    base,
    { idPrefix: `tpl-${template.id}` },
  );
  return commands.reduce(applyCommand, base);
}
