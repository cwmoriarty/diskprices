import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const repoUrl = process.env.REPO_URL || 'https://github.com/cwmoriarty/diskprices';
const htmlPath = path.resolve(process.cwd(), 'public', 'index.html');

function gitValue(cmd, fallback) {
  try {
    const out = execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return out || fallback;
  } catch {
    return fallback;
  }
}

function nowStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const sha = process.env.GITHUB_SHA || gitValue('git log -1 --format="%H"', 'main');
const updated = gitValue('git log -1 --format="%cd" --date=format:"%Y-%m-%d %H:%M"', nowStamp());

let html = fs.readFileSync(htmlPath, 'utf8');
html = html.replace(
  /(<a class="libleft-updated" href=")[^"]+("[^>]*><span>Updated<\/span><span class="tabular">)[^<]+(<\/span><\/a>)/,
  `$1${repoUrl}/commit/${sha}$2${updated}$3`
);
fs.writeFileSync(htmlPath, html, 'utf8');
console.log(`[stamp] Updated .libleft -> ${sha.slice(0, 7)} (${updated})`);
