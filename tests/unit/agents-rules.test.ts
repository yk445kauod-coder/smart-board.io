// AGENTS.md rules as a check: no Web Speech API anywhere in shipped code, and Gemini only for TTS.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const SKIP = new Set(['node_modules', 'dist', '.git', 'docs', 'tests', 'LICENSES', 'coverage']);
const EXT = /\.(ts|tsx|js|mjs|cjs|html)$/;

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (EXT.test(name)) out.push(full);
  }
  return out;
}

const files = sourceFiles(ROOT).map((f) => ({ rel: relative(ROOT, f), text: readFileSync(f, 'utf8') }));

describe('AGENTS.md rules', () => {
  it('has source files to check', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('uses no Web Speech API (no speech recognition and no speech synthesis)', () => {
    const hits = files.filter((f) => /speechSynthesis|SpeechRecognition|webkitSpeech|SpeechSynthesisUtterance/.test(f.text)).map((f) => f.rel);
    expect(hits).toEqual([]);
  });

  it('calls Gemini only from the TTS function', () => {
    const hits = files.filter((f) => /generativelanguage\.googleapis\.com/.test(f.text)).map((f) => f.rel);
    expect(hits).toEqual(['functions/api/tts.ts']);
  });
});
