import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const columns = 52;
const rows = 7;
const step = 16;
const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
const palettes = {
  light: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'],
  dark: ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'],
};

export function buildRoute(seed = 'contribution-snake') {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.codePointAt(0), 16777619);
  const pick = (count) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 2 ** 32 * count);
  };
  const links = Array.from({ length: columns * rows }, () => new Set());
  const cell = (x, y) => y * columns + x;
  const connect = (a, b) => { links[a].add(b); links[b].add(a); };
  const disconnect = (a, b) => { links[a].delete(b); links[b].delete(a); };

  // Start with a loop around each 2×2 block. Merge neighboring loops along
  // a seeded spanning tree so the result stays one continuous cycle.
  for (let y = 1; y < rows; y += 2) {
    for (let x = 0; x < columns; x += 2) {
      const [a, b, c, d] = [cell(x, y), cell(x + 1, y), cell(x, y + 1), cell(x + 1, y + 1)];
      connect(a, b); connect(b, d); connect(d, c); connect(c, a);
    }
  }
  const visited = new Set();
  function visit(x, y) {
    visited.add(cell(x, y));
    const neighbors = [
      [x - 2, y, x, y, 0, 1], [x + 2, y, x + 1, y, 0, 1],
      [x, y - 2, x, y, 1, 0], [x, y + 2, x, y + 1, 1, 0],
    ];
    while (neighbors.length) {
      const [[nx, ny, ex, ey, dx, dy]] = neighbors.splice(pick(neighbors.length), 1);
      if (nx < 0 || nx >= columns || ny < 1 || ny >= rows || visited.has(cell(nx, ny))) continue;
      const a = cell(ex, ey);
      const b = cell(ex + dx, ey + dy);
      const across = (nx - x) / 2 + (ny - y) / 2 * columns;
      disconnect(a, b);
      disconnect(a + across, b + across);
      connect(a, a + across);
      connect(b, b + across);
      visit(nx, ny);
    }
  }
  visit(2 * pick(columns / 2), 1 + 2 * pick((rows - 1) / 2));

  // Extend each top edge through the last unvisited row.
  for (let x = 0; x < columns; x += 2) {
    disconnect(cell(x, 1), cell(x + 1, 1));
    connect(cell(x, 1), cell(x, 0));
    connect(cell(x, 0), cell(x + 1, 0));
    connect(cell(x + 1, 0), cell(x + 1, 1));
  }

  const route = [];
  const start = pick(links.length);
  let prev = -1;
  let current = start;
  for (let index = 0; index < links.length; index++) {
    route.push([current % columns, Math.floor(current / columns)]);
    const next = [...links[current]].find((neighbor) => neighbor !== prev);
    if (next === undefined || (next === start) !== (index === links.length - 1)) {
      throw new Error('Contribution snake route did not form a single loop');
    }
    [prev, current] = [current, next];
  }
  return route;
}

export function renderSnake(weeks, theme) {
  const colors = palettes[theme];
  const calendar = weeks.slice(-columns);
  const firstWeek = columns - calendar.length;
  const route = buildRoute(calendar.at(-1)?.contributionDays.at(-1)?.date);
  const duration = 32;
  const length = route.length * step;
  const snakeLength = step * 4;
  const center = (position) => position * step + step / 2;
  const path = `M${route.map(([x, y]) => `${center(x)} ${center(y)}`).join('L')}Z`;
  const empty = [];
  const dots = [];

  for (const [index, [x, y]] of route.entries()) {
    const day = calendar[x - firstWeek]?.contributionDays.find((entry) => entry.weekday === y);
    const level = levels.indexOf(day?.contributionLevel);
    const box = `x="${x * step + 2}" y="${y * step + 2}" width="12" height="12" rx="2"`;
    empty.push(`<rect ${box}/>`);
    if (level > 0) {
      const eatenAt = (Math.max(0.01, index) / route.length).toFixed(6);
      dots.push(`<rect ${box} fill="${colors[level]}"><animate attributeName="visibility" values="visible;hidden;visible" keyTimes="0;${eatenAt};1" calcMode="discrete" dur="${duration}s" repeatCount="indefinite"/></rect>`);
    }
  }

  const width = columns * step;
  const height = rows * step;
  const snakeColor = theme === 'dark' ? '#bd93f9' : '#8250df';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">
<title>GitHub contribution snake</title>
<g fill="${colors[0]}">${empty.join('')}</g>
${dots.join('\n')}
<path d="${path}" fill="none" stroke="${snakeColor}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${snakeLength} ${length - snakeLength}" stroke-dashoffset="${snakeLength}">
  <animate attributeName="stroke-dashoffset" from="${snakeLength}" to="${snakeLength - length}" dur="${duration}s" repeatCount="indefinite"/>
</path>
</svg>\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , input, outputDir] = process.argv;
  const calendar = JSON.parse(readFileSync(input, 'utf8')).data?.user?.contributionsCollection?.contributionCalendar;
  if (!calendar?.weeks?.length) throw new Error('GitHub returned no contribution weeks');
  mkdirSync(outputDir, { recursive: true });
  for (const theme of Object.keys(palettes)) {
    const suffix = theme === 'dark' ? '-dark' : '';
    writeFileSync(join(outputDir, `contribution-snake${suffix}.svg`), renderSnake(calendar.weeks, theme));
  }
}
