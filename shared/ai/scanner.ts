import { AiProtocolError, LessonStep, parseLessonScript, type LessonScript } from './protocol';

/**
 * Extracts complete step objects from a JSON token stream. It only emits a
 * step after its closing brace, so every emitted step has passed Zod.
 */
export class LessonStepScanner {
  private buffer = '';
  private cursor = 0;
  private started = false;
  private depth = 0;
  private objectStart = -1;
  private inString = false;
  private escaped = false;
  private readonly steps: LessonStep[] = [];

  push(chunk: string): LessonStep[] {
    if (!chunk) return [];
    this.buffer += chunk;
    if (!this.started) {
      const match = /"steps"\s*:\s*\[/.exec(this.buffer);
      if (!match) return [];
      this.started = true;
      this.cursor = (match.index ?? 0) + match[0].length;
      this.depth = 0;
      this.objectStart = -1;
      this.inString = false;
      this.escaped = false;
    }

    const emitted: LessonStep[] = [];
    for (; this.cursor < this.buffer.length; this.cursor += 1) {
      const char = this.buffer[this.cursor];
      if (this.inString) {
        if (this.escaped) this.escaped = false;
        else if (char === '\\') this.escaped = true;
        else if (char === '"') this.inString = false;
        continue;
      }
      if (char === '"') {
        this.inString = true;
        continue;
      }
      if (char === '{') {
        if (this.depth === 0) this.objectStart = this.cursor;
        this.depth += 1;
        continue;
      }
      if (char === '}') {
        if (this.depth > 0) {
          this.depth -= 1;
          if (this.depth === 0 && this.objectStart >= 0) {
            const raw = this.buffer.slice(this.objectStart, this.cursor + 1);
            let value: unknown;
            try {
              value = JSON.parse(raw);
            } catch {
              throw new AiProtocolError('streamed step is not valid JSON');
            }
            const parsed = LessonStep.safeParse(value);
            if (!parsed.success) {
              throw new AiProtocolError(
                'streamed step failed validation',
                parsed.error.issues.map((issue) => `${issue.path.join('.') || 'step'}: ${issue.message}`),
              );
            }
            this.steps.push(parsed.data);
            emitted.push(parsed.data);
            this.objectStart = -1;
          }
        }
        continue;
      }
      if (char === ']' && this.depth === 0) {
        this.started = false;
        break;
      }
    }
    return emitted;
  }

  /** Parses the complete response and checks it is a valid lesson. */
  finish(fullText: string): LessonScript {
    return parseLessonScript(fullText);
  }

  get emitted(): LessonStep[] {
    return this.steps;
  }
}
