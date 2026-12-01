import { describe, expect, it } from 'vitest';
import { LessonStepScanner } from '../../shared/ai/scanner';
import { AiProtocolError } from '../../shared/ai/protocol';

const step = (title: string) => ({
  title,
  say: `شرح ${title}`,
  ops: [{ op: 'write', text: title, x: 80, y: 120 }],
});

describe('LessonStepScanner', () => {
  it('emits only complete steps across arbitrary chunk boundaries', () => {
    const json = JSON.stringify({ title: 'الماء', steps: [step('أولاً'), step('ثانياً')] });
    const scanner = new LessonStepScanner();
    const emitted: string[] = [];
    for (let index = 0; index < json.length; index += 7) {
      emitted.push(...scanner.push(json.slice(index, index + 7)).map((item) => item.title));
    }
    expect(emitted).toEqual(['أولاً', 'ثانياً']);
    expect(scanner.finish(json).steps).toHaveLength(2);
  });

  it('does not count braces inside strings', () => {
    const json = JSON.stringify({
      steps: [{ title: 'شكل { }', say: 'نص فيه } و {', ops: [{ op: 'write', text: '{اختبار}', x: 80, y: 120 }] }],
    });
    const scanner = new LessonStepScanner();
    expect(scanner.push(json)).toHaveLength(1);
  });

  it('throws on an invalid complete step instead of returning an empty lesson', () => {
    const scanner = new LessonStepScanner();
    expect(() => scanner.push('{"steps":[{"title":"x","say":"y","ops":[{"op":"nope"}]},')).toThrow(AiProtocolError);
  });
});
