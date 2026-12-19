import test from 'node:test';
import assert from 'node:assert/strict';
import {
  jdn, fromJDN, buildChart, pillarText, ManseryeokError, termInfo, solarToLunar, lunarToSolar
} from '../public/js/manseryeok.js';
import { STEMS, BRANCHES, STEM_H, BRANCH_H } from '../public/js/constants.js';

const opts2027 = { maxYear: 2027 };

test('jdn / fromJDN 왕복과 기준값', () => {
  assert.equal(jdn(2000, 1, 1), 2451545);
  assert.equal(jdn(1970, 1, 1), 2440588);
  assert.deepEqual(fromJDN(2451545), { y: 2000, m: 1, d: 1 });
  assert.deepEqual(fromJDN(jdn(1949, 10, 1)), { y: 1949, m: 10, d: 1 });
  let prev = 0;
  for (let y = 1900; y <= 2100; y += 5) {
    for (const [m, d] of [[1, 1], [3, 1], [12, 31]]) {
      const j = jdn(y, m, d);
      assert.deepEqual(fromJDN(j), { y, m, d }, `${y}-${m}-${d}`);
      assert.ok(j > prev); prev = j;
    }
  }
});

test('알려진 갑자일 기준: 1949-10-01, 2024-01-01', () => {
  for (const [y, m, d] of [[1949, 10, 1], [2024, 1, 1]]) {
    const c = buildChart({ y, m, d, hour: null, cal: 'solar' });
    assert.equal(c.dayPillarIndex, 0, `${y}-${m}-${d} 일주는 갑자(0)`);
    assert.equal(STEMS[c.pillars[2].s] + BRANCHES[c.pillars[2].b], '갑자');
  }
});

test('KASI 2027 월력 일치: 2027-02-07 → 정미년 임인월 정사일', () => {
  const c = buildChart({ y: 2027, m: 2, d: 7, hour: null, cal: 'solar' }, opts2027);
  const [y, m, d] = c.pillars.map(pillarText);
  assert.equal(y, '정미(丁未)');
  assert.equal(m, '임인(壬寅)');
  assert.equal(d, '정사(丁巳)');
  assert.equal(STEM_H[c.pillars[0].s] + BRANCH_H[c.pillars[0].b], '丁未');
  assert.equal(c.yp, 2027);
  assert.equal(c.term.name, '입춘');
});

test('2027 입춘 절입 시각(10:46:18 KST) 경계 — 10:45는 병오년, 10:47는 정미년', () => {
  const t = termInfo(2027, 1);
  assert.equal(t.name, '입춘');
  assert.deepEqual([t.y, t.m, t.d, t.hh, t.mm, t.ss], [2027, 2, 4, 10, 46, 18]);

  const before = buildChart({ y: 2027, m: 2, d: 4, hour: 10, minute: 45, cal: 'solar' }, opts2027);
  const after = buildChart({ y: 2027, m: 2, d: 4, hour: 10, minute: 47, cal: 'solar' }, opts2027);
  assert.equal(before.yp, 2026);
  assert.equal(STEMS[before.pillars[0].s] + BRANCHES[before.pillars[0].b], '병오');
  assert.equal(STEMS[before.pillars[1].s] + BRANCHES[before.pillars[1].b], '신축'); // 병오년 축월
  assert.equal(after.yp, 2027);
  assert.equal(STEMS[after.pillars[0].s] + BRANCHES[after.pillars[0].b], '정미');
  assert.equal(STEMS[after.pillars[1].s] + BRANCHES[after.pillars[1].b], '임인');
  // 같은 날이므로 일주는 동일
  assert.equal(before.pillars[2].s, after.pillars[2].s);
  assert.equal(before.pillars[2].b, after.pillars[2].b);
});

test('2025 입춘 경계(23:10:28) — 23:10 이전은 2024 갑진년, 이후는 2025 을사년', () => {
  const t = termInfo(2025, 1);
  assert.deepEqual([t.m, t.d, t.hh, t.mm, t.ss], [2, 3, 23, 10, 28]);
  const before = buildChart({ y: 2025, m: 2, d: 3, hour: 23, minute: 9, cal: 'solar' });
  const after = buildChart({ y: 2025, m: 2, d: 3, hour: 23, minute: 11, cal: 'solar' });
  assert.equal(before.yp, 2024);
  assert.equal(after.yp, 2025);
  assert.equal(STEMS[after.pillars[0].s] + BRANCHES[after.pillars[0].b], '을사');
});

test('월절 경계: 2027 경칩(3/6 04:39:33) 전후 월주 전환', () => {
  const before = buildChart({ y: 2027, m: 3, d: 6, hour: 4, minute: 39, cal: 'solar' }, opts2027);
  const after = buildChart({ y: 2027, m: 3, d: 6, hour: 4, minute: 40, cal: 'solar' }, opts2027);
  assert.equal(STEMS[before.pillars[1].s] + BRANCHES[before.pillars[1].b], '임인');
  assert.equal(STEMS[after.pillars[1].s] + BRANCHES[after.pillars[1].b], '계묘');
});

test('서울 경도 보정(−30분): 시각·시진·절입 경계가 함께 이동', () => {
  // 2027-02-04 11:15 → 보정 후 10:45 (입춘 10:46:18 이전) → 병오년 신축월
  const corr = buildChart({ y: 2027, m: 2, d: 4, hour: 11, minute: 15, cal: 'solar', longCorr: true }, opts2027);
  const plain = buildChart({ y: 2027, m: 2, d: 4, hour: 11, minute: 15, cal: 'solar' }, opts2027);
  assert.deepEqual(corr.effective, { y: 2027, m: 2, d: 4, hh: 10, mm: 45 });
  assert.equal(corr.yp, 2026);
  assert.equal(plain.yp, 2027);

  // 자정 직후 00:10 → 보정 후 전날 23:40 (자시)
  const midnight = buildChart({ y: 1995, m: 3, d: 14, hour: 0, minute: 10, cal: 'solar', longCorr: true });
  assert.deepEqual(midnight.effective, { y: 1995, m: 3, d: 13, hh: 23, mm: 40 });
  assert.equal(midnight.hourBranch, 0); // 자시
  // 1995-03-13 일주의 다음 날이 03-14 일주와 같은지 확인 (23:40 → 조자시설이면 03-14 일주)
  assert.equal(midnight.pillars[2].s, buildChart({ y: 1995, m: 3, d: 14, hour: 12, minute: 0, cal: 'solar' }).pillars[2].s);
});

test('23:00~23:30 자시 처리: 보정 시 23:00~23:30은 해시(亥時), 23:30 이후는 자시(子時)', () => {
  const t2300 = buildChart({ y: 1995, m: 3, d: 14, hour: 23, minute: 0, cal: 'solar' });
  const t2310corr = buildChart({ y: 1995, m: 3, d: 14, hour: 23, minute: 10, cal: 'solar', longCorr: true });
  const t2330corr = buildChart({ y: 1995, m: 3, d: 14, hour: 23, minute: 30, cal: 'solar', longCorr: true });
  const t2340corr = buildChart({ y: 1995, m: 3, d: 14, hour: 23, minute: 40, cal: 'solar', longCorr: true });
  assert.equal(t2300.hourBranch, 0);              // 자시
  assert.deepEqual(t2310corr.effective, { y: 1995, m: 3, d: 14, hh: 22, mm: 40 });
  assert.equal(t2310corr.hourBranch, 11);         // 해시(亥)
  assert.deepEqual(t2330corr.effective, { y: 1995, m: 3, d: 14, hh: 23, mm: 0 });
  assert.equal(t2330corr.hourBranch, 0);          // 자시(子) 경계
  assert.equal(t2340corr.hourBranch, 0);
});

test('자시 기준: 조자시(23시 교체) vs 야자시(00시 교체)', () => {
  const base = buildChart({ y: 1995, m: 3, d: 14, hour: 12, minute: 0, cal: 'solar' });
  const next = buildChart({ y: 1995, m: 3, d: 15, hour: 12, minute: 0, cal: 'solar' });
  const jo = buildChart({ y: 1995, m: 3, d: 14, hour: 23, minute: 30, cal: 'solar', jasi: '23' });
  const ya = buildChart({ y: 1995, m: 3, d: 14, hour: 23, minute: 30, cal: 'solar', jasi: '00' });

  // 조자시: 23:30 → 다음 날(03-15) 일주, 시주는 다음 날 일간 기준 자시
  assert.equal(jo.pillars[2].s, next.pillars[2].s);
  assert.equal(jo.pillars[2].b, next.pillars[2].b);
  assert.equal(jo.pillars[3].b, 0);
  assert.equal(jo.pillars[3].s, (next.pillars[2].s * 2 + 0) % 10);
  // 야자시: 23:30 → 당일(03-14) 일주 유지, 시주는 당일 일간 기준 자시
  assert.equal(ya.pillars[2].s, base.pillars[2].s);
  assert.equal(ya.pillars[2].b, base.pillars[2].b);
  assert.equal(ya.pillars[3].b, 0);
  assert.equal(ya.pillars[3].s, (base.pillars[2].s * 2 + 0) % 10);
  // 두 방식 모두 자시(0)이며, midnight 이후 00:30은 동일(당일 = 03-14… actually 03-14 일주)
  const am = buildChart({ y: 1995, m: 3, d: 14, hour: 0, minute: 30, cal: 'solar', jasi: '23' });
  const am2 = buildChart({ y: 1995, m: 3, d: 14, hour: 0, minute: 30, cal: 'solar', jasi: '00' });
  assert.equal(am.pillars[2].s, am2.pillars[2].s);
  assert.equal(am.pillars[2].b, am2.pillars[2].b);
});

test('시간 모름: 6글자(시주 없음) · 절입은 정오 기준', () => {
  const c = buildChart({ y: 2027, m: 2, d: 4, hour: null, cal: 'solar' }, opts2027);
  assert.equal(c.hasTime, false);
  assert.equal(c.pillars.length, 3);
  assert.deepEqual(c.effective, { y: 2027, m: 2, d: 4, hh: 12, mm: 0 });
  assert.equal(c.yp, 2027); // 정오 12:00 > 입춘 10:46
});

test('시주 오서둔: 갑일 자시 = 갑자시, 을일 자시 = 병자시', () => {
  // 갑일 찾기: 2024-01-01 (갑자일)
  const 갑일_자시 = buildChart({ y: 2024, m: 1, d: 1, hour: 0, minute: 30, cal: 'solar' });
  assert.equal(STEMS[갑일_자시.pillars[2].s] + BRANCHES[갑일_자시.pillars[2].b], '갑자');
  assert.equal(STEMS[갑일_자시.pillars[3].s] + BRANCHES[갑일_자시.pillars[3].b], '갑자');
  const 을일_자시 = buildChart({ y: 2024, m: 1, d: 2, hour: 0, minute: 30, cal: 'solar' });
  assert.equal(STEMS[을일_자시.pillars[2].s] + BRANCHES[을일_자시.pillars[2].b], '을축');
  assert.equal(STEMS[을일_자시.pillars[3].s] + BRANCHES[을일_자시.pillars[3].b], '병자');
});

test('음력 입력은 같은 날 양력 입력과 동일한 사주를 만든다', () => {
  const solar = buildChart({ y: 1995, m: 4, d: 13, hour: 8, minute: 0, cal: 'solar' });
  const lunar = buildChart({ y: 1995, m: 3, d: 14, hour: 8, minute: 0, cal: 'lunar' });
  assert.deepEqual(lunar.solar, { y: 1995, m: 4, d: 13 });
  assert.deepEqual(lunar.pillars, solar.pillars);
  assert.equal(lunar.lunar.m, 3);
  assert.equal(lunar.lunar.leap, false);
  // 윤달: 2025 윤6월 15일 → 양력 2025-08-08
  const leap = buildChart({ y: 2025, m: 6, d: 15, leap: true, hour: null, cal: 'lunar' });
  assert.deepEqual(leap.solar, { y: 2025, m: 8, d: 8 });
  assert.equal(leap.lunar.leap, true);
});

test('입력 검증: 범위·존재하지 않는 날짜·윤달 오류', () => {
  assert.throws(() => buildChart({ y: 2039, m: 1, d: 1, cal: 'solar' }), (e) => e instanceof ManseryeokError && e.code === 'RANGE');
  assert.throws(() => buildChart({ y: 2023, m: 2, d: 29, cal: 'solar' }), (e) => e.code === 'INVALID');
  assert.throws(() => buildChart({ y: 1995, m: 2, d: 30, cal: 'solar' }), (e) => e.code === 'INVALID');
  assert.throws(() => buildChart({ y: 1995, m: 6, d: 1, leap: true, cal: 'lunar' }), (e) => e.code === 'NO_LEAP');
  assert.throws(() => buildChart({ y: 2025, m: 6, d: 30, leap: true, cal: 'lunar' }), (e) => e.code === 'INVALID'); // 2025 윤6월은 29일까지
  assert.throws(() => buildChart({ y: 1995, m: 13, d: 1, cal: 'solar' }), (e) => e.code === 'INVALID');
});

test('solarToLunar ↔ lunarToSolar 왕복 (샘플 전수)', () => {
  const start = Date.UTC(1940, 0, 1);
  const end = Date.UTC(2027, 1, 6);
  let count = 0;
  for (let t = start; t <= end; t += 86400000 * 17) { // 17일 간격 샘플 + 주변
    const d = new Date(t);
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dd = d.getUTCDate();
    const l = solarToLunar(y, m, dd);
    const back = lunarToSolar(l.y, l.m, l.d, l.leap);
    assert.deepEqual(back, { y, m, d: dd }, `roundtrip ${y}-${m}-${dd} → lunar ${JSON.stringify(l)}`);
    count++;
  }
  assert.ok(count > 1800);
});
