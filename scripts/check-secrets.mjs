#!/usr/bin/env node
// 零依赖密钥扫描：检查 git 可见文件（已跟踪 + 未忽略的新文件）里是否混入了密钥/私钥。
// 用法：node scripts/check-secrets.mjs   退出码 0 = 干净，1 = 命中。
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SKIP_DIRS = ['node_modules/', 'release/', 'data/', '.git/', 'dist/', 'out/'];
const SKIP_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.woff', '.woff2', '.ttf', '.asar', '.exe', '.dll', '.zip', '.pdf', '.mp3', '.mp4']);
const SENSITIVE_NAME = /(\.pfx|\.p12|\.key|\.pem|\.env(\.|$)|id_rsa|id_ed25519)$/i;
const PATTERNS = [
  ['私钥块', /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/],
  ['OpenAI/Stripe 风格密钥', /\b(?:sk|pk|rk)[-_](?:live_|test_)?[A-Za-z0-9_-]{20,}/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{30,})/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['硬编码凭据赋值', /\b(?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|password|passwd|pwd)\b\s*[:=]\s*['"`][^'"`\s]{8,}['"`]/i],
  ['Bearer token', /\bBearer\s+[A-Za-z0-9._~+/-]{20,}/],
];

let files;
try {
  const out = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
  files = out.toString('utf8').split('\0').filter(Boolean);
} catch {
  console.error('无法执行 git ls-files，请确认在仓库根目录且已安装 Git。');
  process.exit(2);
}

const hits = [];
for (const rel of files) {
  if (SKIP_DIRS.some((d) => rel.startsWith(d))) continue;
  const ext = path.extname(rel).toLowerCase();
  if (SKIP_EXT.has(ext)) continue;
  if (SENSITIVE_NAME.test(path.basename(rel))) { hits.push({ rel, line: 0, kind: '敏感文件名被 git 跟踪' }); continue; }
  let buf;
  try {
    const st = statSync(path.join(ROOT, rel));
    if (!st.isFile() || st.size > 2 * 1024 * 1024) continue;
    buf = readFileSync(path.join(ROOT, rel));
  } catch { continue; }
  if (buf.includes(0)) continue; // 二进制
  const lines = buf.toString('utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > 4000) continue;
    for (const [kind, re] of PATTERNS) {
      if (re.test(line)) hits.push({ rel, line: i + 1, kind });
    }
  }
}

if (hits.length) {
  console.error(`密钥扫描：${hits.length} 处可疑命中`);
  for (const h of hits) console.error(`  ${h.rel}:${h.line}  [${h.kind}]`);
  console.error('确认是误报后调整 scripts/check-secrets.mjs 的规则；是真实密钥请立刻轮换并移出版本库。');
  process.exit(1);
}
console.log(`密钥扫描通过（${files.length} 个 git 可见文件）。`);
