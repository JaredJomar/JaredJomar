import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRoute, renderSnake } from './contribution-snake.mjs';

test('daily routes make varied turns without leaving or repeating cells', () => {
  const seen = new Set();
  for (let day = 1; day <= 31; day++) {
    const seed = `2026-12-${String(day).padStart(2, '0')}`;
    const route = buildRoute(seed);
    assert.deepEqual(route, buildRoute(seed));
    assert.equal(route.length, 52 * 7);
    assert.equal(new Set(route.map(String)).size, route.length);
    let turns = 0;
    for (const [i, [x, y]] of route.entries()) {
      assert.ok(x >= 0 && x < 52 && y >= 0 && y < 7);
      const [nextX, nextY] = route[(i + 1) % route.length];
      assert.equal(Math.abs(nextX - x) + Math.abs(nextY - y), 1);
      const [prevX, prevY] = route.at(i - 1);
      if (prevX !== nextX && prevY !== nextY) turns++;
    }
    assert.ok(turns > 130, `Expected an irregular route for ${seed}, got ${turns} turns`);
    seen.add(route.toString());
  }
  assert.equal(seen.size, 31);
});

test('both palettes keep the whole animated stroke within a transparent canvas', () => {
  const weeks = Array.from({ length: 53 }, () => ({ contributionDays: [] }));
  weeks.at(-1).contributionDays.push({ date: '2026-12-08', weekday: 2, contributionLevel: 'FIRST_QUARTILE' });
  for (const theme of ['light', 'dark']) {
    const svg = renderSnake(weeks, theme);
    const [, width, height] = svg.match(/viewBox="0 0 (\d+) (\d+)"/).map(Number);
    const paths = [...svg.matchAll(/<path d="([^"]+)"[^>]+stroke-width="(\d+)"/g)];
    assert.equal(new Set(paths.map(([, data]) => data)).size, 12);
    for (const [, data, strokeWidth] of paths) {
      const radius = Number(strokeWidth) / 2;
      const points = [...data.matchAll(/(\d+) (\d+)/g)];
      assert.equal(points.length, 52 * 7);
      assert.equal(new Set(points.map(([xy]) => xy)).size, 52 * 7);
      for (const [, x, y] of points.map((point) => point.map(Number))) {
        assert.ok(x - radius >= 0 && x + radius <= width);
        assert.ok(y - radius >= 0 && y + radius <= height);
      }
    }
    assert.equal((svg.match(/<animate attributeName="visibility"/g) ?? []).length, 12);
    const timelines = [...svg.matchAll(/<animate attributeName="opacity" values="([01;]+)" keyTimes="([0-9.;]+)" calcMode="discrete" dur="384s"/g)];
    assert.equal(timelines.length, 12);
    for (const [index, [, opacity, keyTimes]] of timelines.entries()) {
      const frames = opacity.split(';').map(Number);
      assert.deepEqual(frames, Array.from({ length: 13 }, (_, t) => Number(t % 12 === index)));
      assert.deepEqual(keyTimes.split(';').map(Number), Array.from({ length: 13 }, (_, t) => Number((t / 12).toFixed(6))));
    }
    assert.match(svg, /<animate attributeName="stroke-dashoffset" from="64" to="-5760"[^>]*repeatCount="indefinite"/);
    assert.doesNotMatch(svg, /stroke-dashoffset\s*:[^;}]*!important/);
  }
  const path = (theme) => [...renderSnake(weeks, theme).matchAll(/<path d="([^"]+)"/g)].map(([, d]) => d);
  assert.deepEqual(path('light'), path('dark'));
  const today = path('light');
  weeks.at(-1).contributionDays[0].date = '2026-12-09';
  assert.notDeepEqual(path('light'), today);
});
