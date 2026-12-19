import test from 'node:test';
import assert from 'node:assert/strict';
import { termInstant, termInfo, hasTermYear, termBefore, buildChart, jdn } from '../public/js/manseryeok.js';
import { TERM_DATA, TERM_BASE_YEAR, TERM_END_YEAR, TERM_NAMES_KO } from '../public/js/calendar-data.js';
import fs from 'node:fs';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/term-samples.json', import.meta.url), 'utf8'));

test('절기 테이블 구조: 90년 × 12절 × "MMDDHHmmss"', () => {
  assert.equal(TERM_BASE_YEAR, 1939);
  assert.equal(TERM_END_YEAR, 2028);
  assert.equal(TERM_DATA.length, 90);
  assert.deepEqual(TERM_NAMES_KO, ['소한', '입춘', '경칩', '청명', '입하', '망종', '소서', '입추', '백로', '한로', '입동', '대설']);
  for (let i = 0; i < TERM_DATA.length; i++) {
    const row = TERM_DATA[i];
    assert.equal(row.length, 120, `row ${i} length`);
    assert.match(row, /^\d{120}$/);
    let prev = -Infinity;
    for (let k = 0; k < 12; k++) {
      const seg = row.slice(k * 10, k * 10 + 10);
      const mm = Number(seg.slice(0, 2));
      const dd = Number(seg.slice(2, 4));
      const hh = Number(seg.slice(4, 6));
      const mi = Number(seg.slice(6, 8));
      const ss = Number(seg.slice(8, 10));
      assert.equal(mm, k + 1, `term month order year ${TERM_BASE_YEAR + i} #${k}`);
      assert.ok(dd >= 1 && dd <= 31 && hh <= 23 && mi <= 59 && ss <= 59);
      const t = termInstant(TERM_BASE_YEAR + i, k);
      assert.ok(t > prev, `연도 내 절입 시각 단조 증가 ${TERM_BASE_YEAR + i}-${k}`);
      prev = t;
    }
  }
});

test('KASI/천문 계산 대조 샘플 (2024~2028 입춘 등)', () => {
  const index = { '소한': 0, '입춘': 1, '경칩': 2, '대설': 11 };
  for (const [key, expected] of Object.entries(fixture.kst)) {
    const [yStr, name] = key.split('-');
    const t = termInfo(Number(yStr), index[name]);
    const got = `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')} ${String(t.hh).padStart(2, '0')}:${String(t.mm).padStart(2, '0')}:${String(t.ss).padStart(2, '0')}`;
    assert.equal(got, expected, key);
  }
  // 2027 입춘 = 2027-02-04 10:46 KST (한국천문연구원)
  const lc = termInfo(2027, 1);
  assert.deepEqual([lc.y, lc.m, lc.d, lc.hh, lc.mm], [2027, 2, 4, 10, 46]);
  // 외부 천문 라이브러리(sxtwl) 교차검증 최대 오차 < 60초
  assert.ok(fixture.sxtwlMaxDiffSeconds < 60, `sxtwl max diff ${fixture.sxtwlMaxDiffSeconds}s`);
});

test('termBefore: 연말·연초(1939 대설 → 1940 소한) 경계 처리', () => {
  const tsJan1940 = Date.UTC(1940, 0, 1, 12, 0, 0);
  const tb = termBefore(tsJan1940);
  assert.equal(tb.name, '대설');
  assert.equal(tb.year, 1939);
  const tsJan2027 = Date.UTC(2027, 0, 3, 0, 0, 0);
  const tb2 = termBefore(tsJan2027);
  assert.equal(tb2.name, '대설');
  assert.equal(tb2.year, 2026);
  const tsAfterSohan = Date.UTC(2027, 0, 6, 0, 0, 0);
  assert.equal(termBefore(tsAfterSohan).name, '소한');
  // 2027년 모든 월절 순서 확인
  const expected = ['소한', '입춘', '경칩', '청명', '입하', '망종', '소서', '입추', '백로', '한로', '입동', '대설'];
  for (let i = 0; i < 12; i++) {
    const t = termInstant(2027, i);
    assert.equal(termBefore(t).index, i);
    assert.equal(termBefore(t - 1000).index, (i + 11) % 12);
  }
  assert.equal(hasTermYear(1939), true);
  assert.equal(hasTermYear(2028), true);
  assert.equal(hasTermYear(1938), false);
});

test('월주 산출: 2027년 각 월 1일의 월건 (절기 기준)', () => {
  // 2027-01-01 (소한 전) → 자월(임자월, 병오년), 2027-01-10 → 축월(신축월)
  const jan1 = buildChart({ y: 2027, m: 1, d: 1, hour: null, cal: 'solar' }, { maxYear: 2027 });
  const jan10 = buildChart({ y: 2027, m: 1, d: 10, hour: null, cal: 'solar' }, { maxYear: 2027 });
  assert.equal(jan1.pillars[0].s + '-' + jan1.pillars[0].b, '2-6'); // 병오
  assert.equal(jan1.pillars[1].s + '-' + jan1.pillars[1].b, '6-0'); // 경자 (병오년 자월)
  assert.equal(jan10.pillars[1].s + '-' + jan10.pillars[1].b, '7-1'); // 신축
  // 2027-02-10 → 정미년 임인월
  const feb10 = buildChart({ y: 2027, m: 2, d: 10, hour: null, cal: 'solar' }, { maxYear: 2027 });
  assert.equal(feb10.pillars[1].s + '-' + feb10.pillars[1].b, '8-2'); // 임인
});

test('모든 2027년 월 1일 월주가 MONTHS_2027과 일치', async () => {
  const { MONTHS_2027 } = await import('../public/js/constants.js');
  for (const mo of MONTHS_2027) {
    const c = buildChart({ y: 2027, m: mo.m, d: 15, hour: null, cal: 'solar' }, { maxYear: 2027 });
    assert.equal(c.pillars[1].s, mo.s, `${mo.m}월 천간`);
    assert.equal(c.pillars[1].b, mo.b, `${mo.m}월 지지`);
  }
});
