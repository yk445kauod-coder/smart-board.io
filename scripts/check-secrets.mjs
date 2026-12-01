#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
const mustIgnore = ['.env', '.env.local', '.dev.vars'];
const tracked = new Set(files);
const failures = [];

for (const name of mustIgnore) {
  if (tracked.has(name)) failures.push(`${name}: tracked by git`);
  try {
    execFileSync('git', ['check-ignore', '--quiet', name], { stdio: 'ignore' });
  } catch {
    failures.push(`${name}: not matched by .gitignore`);
  }
}

const patterns = [
  { name: 'OpenRouter key', re: /sk-or-v1-[A-Za-z0-9]{16,}/ },
  { name: 'Cloudflare API token', re: /cfut_[A-Za-z0-9]{20,}/ },
  { name: 'CodeCraft key', re: /cc_[A-Za-z0-9]{20,}/ },
  { name: 'Google/Gemini key', re: /AQ\.Ab[A-Za-z0-9_-]{10,}/ },
  { name: 'private key block', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'connection string with password', re: /postgres(?:ql)?:\/\/[^:\s/]+:[^@\s]{8,}@/i },
];

const skip = /\.(?:png|jpe?g|webp|gif|ico|pdf|woff2?|ttf|eot|map|zip)$/i;
const skipFiles = new Set(['scripts/check-secrets.mjs']);
for (const file of files) {
  if (skip.test(file) || skipFiles.has(file)) continue;
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    continue;
  }
  for (const pattern of patterns) {
    if (pattern.re.test(text)) failures.push(`${file}: matched ${pattern.name}`);
  }
}

if (failures.length > 0) {
  console.error('secret check failed (values are not printed):');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log(`secret check passed: ${files.length} tracked files, no keys or tracked env files`);
