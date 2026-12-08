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

// Reserve the top row for the return trip. An even number of columns
// lets the snake visit every cell and close the loop without leaving the board.
export function buildRoute() {
  const route = [[0, 0]];
  for (let x = 0; x < columns; x++) {
    for (let i = 1; i < rows; i++) route.push([x, x % 2 ? rows - i : i]);
  }
  for (let x = columns - 1; x > 0; x--) route.push([x, 0]);
  return route;
}

export function renderSnake(weeks, theme) {
  const colors = palettes[theme];
  const calendar = weeks.slice(-columns);
  const firstWeek = columns - calendar.length;
  const route = buildRoute();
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
      dots.push(`<rect ${box} class="day" fill="${colors[level]}"><animate attributeName="visibility" values="visible;hidden;visible" keyTimes="0;${eatenAt};1" calcMode="discrete" dur="${duration}s" repeatCount="indefinite"/></rect>`);
    }
  }

  const width = columns * step;
  const height = rows * step;
  const snakeColor = theme === 'dark' ? '#bd93f9' : '#8250df';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">
<title>GitHub contribution snake</title>
<style>@media (prefers-reduced-motion:reduce){.snake{stroke-dashoffset:0!important}.day{visibility:visible!important}}</style>
<g fill="${colors[0]}">${empty.join('')}</g>
${dots.join('\n')}
<path d="${path}" class="snake" fill="none" stroke="${snakeColor}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${snakeLength} ${length - snakeLength}" stroke-dashoffset="${snakeLength}">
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
    writeFileSync(join(outputDir, `github-contribution-grid-snake${suffix}.svg`), renderSnake(calendar.weeks, theme));
  }
}
