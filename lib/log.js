// Tiny ANSI logger — no dependency. Colors are gated on isTTY so piping
// to a log file produces clean text instead of escape soup.

import { networkInterfaces } from 'node:os';

const TTY = process.stdout.isTTY;
const wrap = (code) => (s) => TTY ? `\x1b[${code}m${s}\x1b[0m` : String(s);

export const dim     = wrap('2');
export const bold    = wrap('1');
export const red     = wrap('31');
export const green   = wrap('32');
export const yellow  = wrap('33');
export const blue    = wrap('34');
export const magenta = wrap('35');
export const cyan    = wrap('36');
export const gray    = wrap('90');

function ts() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return gray(`${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`);
}

export const log  = (...a) => console.log(ts(), gray('·'), ...a);
export const ok   = (...a) => console.log(ts(), green('✓'), ...a);
export const info = (...a) => console.log(ts(), cyan('→'),  ...a);
export const warn = (...a) => console.log(ts(), yellow('!'), ...a);
export const err  = (...a) => console.log(ts(), red('✗'),    ...a);

// Find a non-internal IPv4 address (e.g. LAN) so users can preview overlays
// from a phone on the same network.
export function lanAddress() {
  const ifaces = networkInterfaces();
  for (const list of Object.values(ifaces)) {
    for (const i of list || []) {
      if (i.family === 'IPv4' && !i.internal) return i.address;
    }
  }
  return null;
}

const OVERLAYS = ['chat', 'gifts', 'events', 'stats', 'goal', 'marquee', 'voice'];

export function startupBanner({ port, version }) {
  const local = `http://localhost:${port}`;
  const lan   = lanAddress();
  const lines = [];

  lines.push('');
  lines.push(`  ${bold(magenta('VLR'))} ${magenta('//')} ${bold(magenta('FEED'))}  ${dim(`v${version}`)}`);
  lines.push(`  ${dim('TikTok Live overlay studio')}`);
  lines.push('');
  lines.push(`  ${green('➜')}  ${bold('Dashboard')}   ${cyan(local + '/')}`);
  if (lan) {
    lines.push(`  ${green('➜')}  ${bold('Network')}     ${cyan(`http://${lan}:${port}/`)}`);
  }
  lines.push('');
  lines.push(`  ${dim('Overlays')}`);
  for (const name of OVERLAYS) {
    lines.push(`    ${gray('▸')} ${name.padEnd(8)} ${cyan(`${local}/overlay/${name}`)}`);
  }
  lines.push('');
  lines.push(`  ${dim('Ready. Press')} ${bold('Ctrl+C')} ${dim('to stop.')}`);
  lines.push('');

  return lines.join('\n');
}
