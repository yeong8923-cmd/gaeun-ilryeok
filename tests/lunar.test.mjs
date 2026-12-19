import test from 'node:test';
import assert from 'node:assert/strict';
import { lunarToSolar, solarToLunar, lunarLeapMonth, lunarMonthDays, lunarYearDays, ManseryeokError } from '../public/js/manseryeok.js';
import { LUNAR_BASE_YEAR, LUNAR_END_YEAR, LUNAR_DATA } from '../public/js/calendar-data.js';

test('음력 데이터 범위: 1939~2028 (90년)', () => {
  assert.equal(LUNAR_BASE_YEAR, 1939);
  assert.equal(LUNAR_END_YEAR, 2028);
  assert.equal(LUNAR_DATA.length, 90);
  for (let y = 1939; y <= 2028; y++) {
    const sum = (() => {
      let s = 0;
      for (let m = 1; m <= 12; m++) s += lunarMonthDays(y, m, false);
      const lm = lunarLeapMonth(y);
      if (lm) s += lunarMonthDays(y, lm, true);
      return s;
    })();
    assert.equal(sum, lunarYearDays(y), `${y}년 월별 합 = 연간 일수`);
    assert.ok([353, 354, 355, 383, 384, 385].includes(sum), `${y}년 일수 ${sum}`);
  }
});

test('한국 설날(음력 1/1) 양력 날짜 — KARI 기준', () => {
  const seollal = {
    1940: '1940-02-08', 1980: '1980-02-16', 1985: '1985-02-20', 1995: '1995-01-31', 2000: '2000-02-05',
    2012: '2012-01-23', 2017: '2017-01-28', 2020: '2020-01-25', 2021: '2021-02-12', 2022: '2022-02-01',
    2023: '2023-01-22', 2024: '2024-02-10', 2025: '2025-01-29', 2026: '2026-02-17', 2027: '2027-02-07'
  };
  for (const [y, iso] of Object.entries(seollal)) {
    const [sy, sm, sd] = iso.split('-').map(Number);
    assert.deepEqual(lunarToSolar(Number(y), 1, 1, false), { y: sy, m: sm, d: sd }, `설날 ${y}`);
    const back = solarToLunar(sy, sm, sd);
    assert.deepEqual(back, { y: Number(y), m: 1, d: 1, leap: false }, `역변환 ${y}`);
  }
});

test('한국 음력 윤달 — 중국과 다른 해 포함 (2012 윤3월, 2017 윤5월, 2025 윤6월)', () => {
  assert.equal(lunarLeapMonth(2012), 3);  // 중국 음력은 윤4월
  assert.equal(lunarLeapMonth(2017), 5);  // 중국 음력은 윤6월
  assert.equal(lunarLeapMonth(2025), 6);
  assert.equal(lunarLeapMonth(2023), 2);
  assert.equal(lunarLeapMonth(2020), 4);
  assert.equal(lunarLeapMonth(2014), 9);
  assert.equal(lunarLeapMonth(1995), 8);
  assert.equal(lunarLeapMonth(2026), 0); // 2026년은 윤달 없음

  // 2012 윤3월 1일 → 양력 2012-04-21 (한국)
  assert.deepEqual(lunarToSolar(2012, 3, 1, true), { y: 2012, m: 4, d: 21 });
  // 2012 윤3월 1일의 전날은 음력 3월 1일(양력 2012-03-22)이 아니라 3월 마지막 날
  const backLeap = solarToLunar(2012, 4, 21);
  assert.deepEqual(backLeap, { y: 2012, m: 3, d: 1, leap: true });
  // 2025 윤6월 15일 → 2025-08-08
  assert.deepEqual(lunarToSolar(2025, 6, 15, true), { y: 2025, m: 8, d: 8 });
  assert.deepEqual(solarToLunar(2025, 8, 8), { y: 2025, m: 6, d: 15, leap: true });
  // 윤달이 아닌 달에 윤달 요청 → 오류
  assert.throws(() => lunarToSolar(2026, 6, 1, true), (e) => e instanceof ManseryeokError && e.code === 'NO_LEAP');
});

test('음력 월 일수(29/30일) 검증 및 잘못된 날짜 오류', () => {
  assert.equal(lunarMonthDays(2025, 6, false) + lunarMonthDays(2025, 6, true), lunarYearDays(2025) - (() => { let s = 0; for (let m = 1; m <= 12; m++) if (m !== 6) s += lunarMonthDays(2025, m, false); return s; })());
  for (let y = 1940; y <= 2027; y++) {
    for (let m = 1; m <= 12; m++) {
      const d = lunarMonthDays(y, m, false);
      assert.ok(d === 29 || d === 30);
      const s = lunarToSolar(y, m, d, false);
      assert.ok(s.y === y || s.y === y + 1);
      assert.throws(() => lunarToSolar(y, m, d + 1, false), (e) => e.code === 'INVALID', `${y}-${m}-${d + 1}는 없어야 함`);
    }
  }
});

test('음력 시작 경계: 음력 1940-01-01 = 양력 1940-02-08, 그 전날은 1939년 음력', () => {
  assert.deepEqual(lunarToSolar(1940, 1, 1, false), { y: 1940, m: 2, d: 8 });
  const prev = solarToLunar(1940, 2, 7);
  assert.equal(prev.y, 1939);
  assert.equal(prev.leap, false);
  // 양력 1940-01-01은 음력 1939년 11월
  const jan = solarToLunar(1940, 1, 1);
  assert.equal(jan.y, 1939);
  assert.ok(jan.m === 11 || jan.m === 12);
});

test('음력 2026년(마지막 입력 연도) → 양력 2027년 초', () => {
  const s = lunarToSolar(2026, 12, 29, false);
  // 2026 설날 2/17이므로 2026 음력 12월은 2027년 1월
  assert.equal(s.y, 2027);
  assert.ok(s.m === 1 || s.m === 2);
});

test('양력 1940-01-01 ~ 2027-02-06 전 날짜 왕복 무결성 (매일)', () => {
  const start = Date.UTC(1940, 0, 1);
  const end = Date.UTC(2027, 1, 6);
  let n = 0;
  for (let t = start; t <= end; t += 86400000) {
    const d = new Date(t);
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dd = d.getUTCDate();
    const l = solarToLunar(y, m, dd);
    const s = lunarToSolar(l.y, l.m, l.d, l.leap);
    assert.deepEqual(s, { y, m, d: dd });
    n++;
  }
  assert.equal(n, 31814); // 1940-01-01 ~ 2027-02-06 일수 (포함)
});
