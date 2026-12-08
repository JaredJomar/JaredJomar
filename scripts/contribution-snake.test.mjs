import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRoute, renderSnake } from './contribution-snake.mjs';

test('the snake visits every cell and loops without stepping outside', () => {
  const route = buildRoute();
  assert.equal(route.length, 52 * 7);
  assert.equal(new Set(route.map(String)).size, route.length);
  for (const [i, [x, y]] of route.entries()) {
    assert.ok(x >= 0 && x < 52 && y >= 0 && y < 7);
    const [nextX, nextY] = route[(i + 1) % route.length];
    assert.equal(Math.abs(nextX - x) + Math.abs(nextY - y), 1);
  }
});

test('both palettes keep the whole animated stroke within a transparent canvas', () => {
  const weeks = Array.from({ length: 53 }, () => ({ contributionDays: [] }));
  weeks.at(-1).contributionDays.push({ weekday: 2, contributionLevel: 'FIRST_QUARTILE' });
  for (const theme of ['light', 'dark']) {
    const svg = renderSnake(weeks, theme);
    const [, width, height] = svg.match(/viewBox="0 0 (\d+) (\d+)"/).map(Number);
    const [, pathData, strokeWidth] = svg.match(/<path d="([^"]+)"[^>]+stroke-width="(\d+)"/);
    const radius = Number(strokeWidth) / 2;
    const points = [...pathData.matchAll(/(\d+) (\d+)/g)];
    assert.equal(points.length, 52 * 7);
    for (const [, x, y] of points.map((point) => point.map(Number))) {
      assert.ok(x - radius >= 0 && x + radius <= width);
      assert.ok(y - radius >= 0 && y + radius <= height);
    }
    assert.equal((svg.match(/<animate attributeName="visibility"/g) ?? []).length, 1);
    assert.match(svg, /<animate attributeName="stroke-dashoffset" from="64" to="-5760"[^>]*repeatCount="indefinite"/);
    assert.doesNotMatch(svg, /stroke-dashoffset\s*:[^;}]*!important/);
  }
  assert.notEqual(renderSnake(weeks, 'light'), renderSnake(weeks, 'dark'));
});
