import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RouteScroll,
  routeDistance,
  CHAPTER_SPAN,
} from '../games/knockdown/assets/scripts/core/RouteScroll';

test('route is continuous across eleven chapters and all 99 nodes remain reachable', () => {
  for (let i = 1; i < 99; i++) assert.ok(routeDistance(i) > routeDistance(i - 1));
  assert.equal(routeDistance(9) - routeDistance(0), CHAPTER_SPAN);
  const height = 700,
    scroll = new RouteScroll(routeDistance(98) + 100 - height);
  scroll.jump(Infinity);
  assert.ok(routeDistance(98) >= scroll.offset && routeDistance(98) < scroll.offset + height);
});
test('touch slop selects a node but dragging never becomes a tap', () => {
  const s = new RouteScroll(2000);
  s.jump(200);
  s.begin(0, 300, 0);
  s.move(2, 296, 20);
  assert.equal(s.offset, 200);
  assert.equal(s.end(30), true);
  s.begin(0, 300, 50);
  s.move(0, 420, 100);
  assert.equal(s.offset, 320);
  assert.equal(s.end(110), false);
  s.tick(0.016);
  assert.ok(s.offset > 320);
});
test('inertia settles, clamps at both ends, and cancels when leaving the map', () => {
  const s = new RouteScroll(900);
  s.begin(0, 300, 0);
  s.move(0, 1500, 20);
  s.end(30);
  s.tick(0.05);
  assert.equal(s.offset, 900);
  assert.equal(s.velocity, 0);
  s.begin(0, 0, 40);
  s.move(0, -1200, 60);
  s.end(70);
  s.tick(0.05);
  assert.equal(s.offset, 0);
  s.jump(300);
  s.begin(0, 300, 100);
  s.move(0, 360, 130);
  s.end(140);
  for (let i = 0; i < 180; i++) s.tick(1 / 60);
  assert.ok(Math.abs(s.velocity) < 8);
  s.begin(0, 300, 4000);
  s.move(0, 320, 4030);
  s.end(4040);
  s.cancel();
  const offset = s.offset;
  s.tick(10);
  assert.equal(s.offset, offset);
  assert.equal(s.velocity, 0);
});
test('horizontal drags do not select a level and a held stop suppresses flinging', () => {
  const s = new RouteScroll(2000);
  s.jump(500);
  s.begin(0, 300, 0);
  s.move(80, 300, 20);
  assert.equal(s.end(40), false);
  assert.equal(s.offset, 500);
  s.begin(0, 300, 100);
  s.move(0, 400, 150);
  s.end(500);
  assert.equal(s.velocity, 0);
});
