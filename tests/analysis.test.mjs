import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart } from '../public/js/manseryeok.js';
import { analyzeFree } from '../public/js/analysis.js';
import { buildDeepReport } from '../functions/_lib/deep.js';
import { TYPES } from '../public/js/content.js';
import { Y2027 } from '../public/js/constants.js';

function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

test('무료 분석 기본 필드 — 1995-03-14 08:00', () => {
  const chart = buildChart({ cal: 'solar', y: 1995, m: 3, d: 14, hour: 8, minute: 0 });
  const f = analyzeFree(chart, '테스트');
  assert.equal(f.name, '테스트');
  assert.equal(f.totalChars, 8);
  assert.equal(f.counts.reduce((a, b) => a + b, 0), 8);
  assert.ok(f.score >= 48 && f.score <= 96);
  assert.ok(f.grade && typeof f.grade.label === 'string' && f.grade.text);
  assert.equal(f.cats.length, 4);
  for (const c of f.cats) { assert.ok(c.sc >= 36 && c.sc <= 97); assert.ok(c.line && c.line.length > 5); }
  assert.ok(TYPES[f.needed]);
  assert.equal(f.typeKey, TYPES[f.needed].key);
  assert.ok(f.dm && f.dm.title && f.dm.line);
  assert.ok(f.bestZodiac >= 0 && f.bestZodiac < 12);
  assert.ok(f.sameGroup.length <= 2);
  assert.notEqual(f.warnZodiac, f.bestZodiac);
  assert.equal(typeof f.samjae, 'boolean');
  assert.equal(f.samjae, [11, 3, 7].includes(f.birthBranch));
});

test('이름은 점수에 영향을 주지 않는다 (생년월일 기준 결정론)', () => {
  const a = analyzeFree(buildChart({ cal: 'solar', y: 1990, m: 7, d: 7, hour: 12, minute: 0 }), '김철수');
  const b = analyzeFree(buildChart({ cal: 'solar', y: 1990, m: 7, d: 7, hour: 12, minute: 0 }), '이영희');
  assert.equal(a.score, b.score);
  assert.deepEqual(a.cats.map(c => c.sc), b.cats.map(c => c.sc));
});

test('양력 입력 vs 같은 날 음력 입력 → 동일한 분석 결과', () => {
  const solar = analyzeFree(buildChart({ cal: 'solar', y: 1995, m: 4, d: 13, hour: 8, minute: 0 }), '');
  const lunar = analyzeFree(buildChart({ cal: 'lunar', y: 1995, m: 3, d: 14, hour: 8, minute: 0 }), '');
  assert.equal(solar.score, lunar.score);
  assert.equal(solar.needed, lunar.needed);
  assert.deepEqual(solar.cats.map(c => c.sc), lunar.cats.map(c => c.sc));
  assert.deepEqual(solar.counts, lunar.counts);
});

test('서울 경도 보정·자시 옵션이 다른 사주를 만든다', () => {
  // 23:10 보정 안 함 → 자시(0) / 보정 시 22:40 → 해시(11)
  const a = buildChart({ cal: 'solar', y: 2000, m: 1, d: 1, hour: 23, minute: 10, longCorr: false });
  const b = buildChart({ cal: 'solar', y: 2000, m: 1, d: 1, hour: 23, minute: 10, longCorr: true });
  assert.equal(a.hourBranch, 0);
  assert.equal(b.hourBranch, 11);
  const c = analyzeFree(a, ''), d = analyzeFree(b, '');
  assert.ok(Number.isFinite(c.score) && Number.isFinite(d.score));
  // 00:10 보정 시 전날 23:40(자시) — 조자시설에서는 같은 날 일주로 수렴
  const late = buildChart({ cal: 'solar', y: 2000, m: 1, d: 1, hour: 0, minute: 10, longCorr: true });
  const early = buildChart({ cal: 'solar', y: 2000, m: 1, d: 1, hour: 0, minute: 10, longCorr: false });
  assert.deepEqual(late.pillars, early.pillars);
});

test('무작위 300명: NaN/undefined 없음 · 유형 5종 모두 출현 · 점수 범위', () => {
  const rand = rng(20271219);
  const typeCounts = new Array(5).fill(0);
  const scores = [];
  const seen = new Set();
  for (let i = 0; i < 300; i++) {
    const y = 1940 + Math.floor(rand() * 87);
    const m = 1 + Math.floor(rand() * 12);
    const d = 1 + Math.floor(rand() * 28);
    const hour = rand() < 0.2 ? null : Math.floor(rand() * 24);
    const minute = hour === null ? null : Math.floor(rand() * 60);
    const cal = rand() < 0.35 ? 'lunar' : 'solar';
    let chart;
    try {
      chart = buildChart({ cal, y, m, d, hour, minute, leap: cal === 'lunar' && rand() < 0.08, longCorr: rand() < 0.3, jasi: rand() < 0.5 ? '23' : '00' });
    } catch (e) {
      chart = buildChart({ cal: 'solar', y, m, d, hour, minute });
    }
    const f = analyzeFree(chart, '');
    const report = buildDeepReport({ cal: 'solar', y: chart.solar.y, m: chart.solar.m, d: chart.solar.d, hour: chart.input.hour, minute: chart.input.minute, longCorr: chart.input.longCorr, jasi: chart.input.jasi, name: '' });
    assert.equal(report.score, f.score, 'free/deep score match');
    assert.equal(report.needed, f.needed);
    assert.equal(report.months.length, 12);
    assert.equal(report.luckyDays.length, 5);
    assert.equal(report.cautionDays.length, 3);
    // 개운일은 서로 다른 달, 모두 2027년
    assert.equal(new Set(report.luckyDays.map(x => x.m)).size, 5);
    assert.equal(new Set(report.cautionDays.map(x => x.m)).size, 3);
    for (const dd of [...report.luckyDays, ...report.cautionDays]) {
      assert.ok(dd.iso.startsWith('2027-'), dd.iso);
      assert.ok(dd.whyText && dd.whyText.length > 0);
      assert.ok(Number.isInteger(dd.ds) && Number.isInteger(dd.db));
      assert.ok(dd.label && dd.iljin);
    }
    for (const mo of report.months) {
      assert.ok(mo.sc >= 40 && mo.sc <= 95, `month score ${mo.sc}`);
      assert.ok(mo.band && mo.text && mo.pillar && mo.tg);
    }
    assert.equal(report.routines.length, 3);
    assert.equal(report.challenge.length, 3);
    assert.equal(report.items.length, 4);
    for (const it of report.items) assert.ok(it.emoji && it.nm && it.pr && it.q);
    typeCounts[f.needed]++;
    scores.push(f.score);
    seen.add(JSON.stringify(report).includes('undefined'));
    assert.equal(JSON.stringify(report).includes('undefined'), false);
    assert.equal(JSON.stringify(report).includes('NaN'), false);
    assert.equal(JSON.stringify(f).includes('undefined'), false);
  }
  for (let t = 0; t < 5; t++) assert.ok(typeCounts[t] > 10, `유형 ${t} 출현 ${typeCounts[t]}회`);
  assert.ok(Math.min(...scores) >= 48 && Math.max(...scores) <= 96);
  assert.equal(seen.has(true), false);
});

test('2027 정미년 세운·삼재·띠 궁합 규칙 확인', () => {
  assert.equal(Y2027.s, 3); // 丁
  assert.equal(Y2027.b, 7); // 未
  // 1995-03-14 일지 진(4) → 육합은 유(9), 충은 술(10)
  const chart = buildChart({ cal: 'solar', y: 1995, m: 3, d: 14, hour: 8, minute: 0 });
  const f = analyzeFree(chart, '');
  assert.equal(f.dayBranch, 4);
  assert.equal(f.bestZodiac, 9);
  assert.equal(f.warnZodiac, 10);
  // 돼지띠(1995 을해) → 2027 날삼재
  assert.equal(f.birthBranch, 11);
  assert.equal(f.samjae, true);
  // 쥐띠(1996 병자) → 삼재 아님
  const rat = analyzeFree(buildChart({ cal: 'solar', y: 1996, m: 6, d: 1, hour: null }), '');
  assert.equal(rat.birthBranch, 0);
  assert.equal(rat.samjae, false);
});
