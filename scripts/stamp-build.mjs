import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const repoUrl = process.env.REPO_URL || 'https://github.com/cwmoriarty/diskprices';
const htmlPath = path.resolve(process.cwd(), 'public', 'index.html');
const appJsPath = path.resolve(process.cwd(), 'public', 'app.js');
const scatterJsPath = path.resolve(process.cwd(), 'public', 'scatter.mjs');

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
const shortSha = sha.slice(0, 7);
const updated = gitValue('git log -1 --format="%cd" --date=format:"%Y-%m-%d %H:%M"', nowStamp());

let html = fs.readFileSync(htmlPath, 'utf8');
html = html.replace(
  /(<a class="libleft-updated" href=")[^"]+("[^>]*><span>Updated<\/span><span class="tabular">)[^<]+(<\/span><\/a>)/,
  `$1${repoUrl}/commit/${sha}$2${updated}$3`
);
html = html.replace(/href="\/styles\.css(?:\?v=[^"]*)?"/, `href="/styles.css?v=${shortSha}"`);
html = html.replace(/href="\/app\.js(?:\?v=[^"]*)?"/, `href="/app.js?v=${shortSha}"`);
html = html.replace(/href="\/planner\.mjs(?:\?v=[^"]*)?"/, `href="/planner.mjs?v=${shortSha}"`);
html = html.replace(/href="\/affiliate\.mjs(?:\?v=[^"]*)?"/, `href="/affiliate.mjs?v=${shortSha}"`);
html = html.replace(/href="\/scatter\.mjs(?:\?v=[^"]*)?"/, `href="/scatter.mjs?v=${shortSha}"`);
html = html.replace(/href="\/fast-catalog\.mjs(?:\?v=[^"]*)?"/, `href="/fast-catalog.mjs?v=${shortSha}"`);
html = html.replace(/src="\/app\.js(?:\?v=[^"]*)?"/, `src="/app.js?v=${shortSha}"`);
fs.writeFileSync(htmlPath, html, 'utf8');

let appJs = fs.readFileSync(appJsPath, 'utf8');
appJs = appJs.replace(/from '\.\/planner\.mjs(?:\?v=[^']*)?'/, `from './planner.mjs?v=${shortSha}'`);
appJs = appJs.replace(/from '\.\/affiliate\.mjs(?:\?v=[^']*)?'/, `from './affiliate.mjs?v=${shortSha}'`);
appJs = appJs.replace(/from '\.\/scatter\.mjs(?:\?v=[^']*)?'/, `from './scatter.mjs?v=${shortSha}'`);
appJs = appJs.replace(/from '\.\/fast-catalog\.mjs(?:\?v=[^']*)?'/, `from './fast-catalog.mjs?v=${shortSha}'`);
fs.writeFileSync(appJsPath, appJs, 'utf8');

let scatterJs = fs.readFileSync(scatterJsPath, 'utf8');
scatterJs = scatterJs.replace(/from '\.\/planner\.mjs(?:\?v=[^']*)?'/, `from './planner.mjs?v=${shortSha}'`);
fs.writeFileSync(scatterJsPath, scatterJs, 'utf8');

console.log(`[stamp] Updated .libleft & asset versions -> ${shortSha} (${updated})`);
