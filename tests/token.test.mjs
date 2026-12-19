import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeAccessCode, decodeAccessCode, normalizeAccessCode, signToken, verifyToken,
  birthInputFromCode
} from '../functions/_lib/token.js';
import { buildChart } from '../public/js/manseryeok.js';
import { reportFromAccessCode } from '../functions/_lib/deep.js';

const SECRET = 'test-secret-0123456789abcdef';
const OTHER = 'another-secret-9876543210fedcba';

test('8자리 이용권 코드: 형식(대문자·숫자 8자, 혼동 문자 제외)과 왕복', async () => {
  const cases = [
    { y: 1995, m: 3, d: 14, hour: 8, minute: 0, longCorr: false, jasi: '23' },
    { y: 1940, m: 1, d: 1, hour: null, minute: null, longCorr: false, jasi: '23' },
    { y: 2026, m: 12, d: 31, hour: 23, minute: 45, longCorr: true, jasi: '00' },
    { y: 2027, m: 2, d: 7, hour: 0, minute: 29, longCorr: true, jasi: '23' },
    { y: 2000, m: 6, d: 15, hour: 12, minute: 30, longCorr: false, jasi: '00' }
  ];
  const codes = new Set();
  for (const c of cases) {
    const code = await encodeAccessCode(c, SECRET);
    assert.match(code, /^[0-9A-HJKMNP-TV-Z]{8}$/);
    codes.add(code);
    const dec = await decodeAccessCode(code, SECRET);
    assert.ok(dec, `decode ${code}`);
    assert.deepEqual(dec.solar, { y: c.y, m: c.m, d: c.d });
    assert.equal(dec.hour, c.hour);
    assert.equal(dec.minute, c.hour === null ? null : (c.minute >= 30 ? 30 : 0));
    assert.equal(dec.longCorr, c.longCorr);
    assert.equal(dec.jasi, c.jasi);
  }
  assert.equal(codes.size, cases.length, '코드 충돌 없음');
});

test('이용권 코드: 입력 정규화(소문자·공백·하이픈·O→0·I/L→1)', async () => {
  const code = await encodeAccessCode({ y: 1995, m: 3, d: 14, hour: 8, minute: 0, longCorr: false, jasi: '23' }, SECRET);
  const messy = ' ' + code.slice(0, 4).toLowerCase() + '-' + code.slice(4).toLowerCase() + ' ';
  assert.equal(normalizeAccessCode(messy), code);
  const dec = await decodeAccessCode(messy, SECRET);
  assert.ok(dec);
  // O/I/L 치환 확인
  assert.equal(normalizeAccessCode('o0i1l1'), '001111'.replace('o', '0'));
});

test('이용권 코드: 1글자 변조·다른 시크릿 거부', async () => {
  const code = await encodeAccessCode({ y: 1995, m: 3, d: 14, hour: 8, minute: 0, longCorr: false, jasi: '23' }, SECRET);
  const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  let tamperedAccepted = 0;
  for (let i = 0; i < 8; i++) {
    for (let k = 0; k < 32; k++) {
      if (ALPHA[k] === code[i]) continue;
      const bad = code.slice(0, i) + ALPHA[k] + code.slice(i + 1);
      const dec = await decodeAccessCode(bad, SECRET);
      if (dec) tamperedAccepted++;
    }
  }
  // 248개 변조 중 통과는 MAC 충돌(1/131072 기대) 수준 — 0이거나 극히 드묾
  assert.ok(tamperedAccepted <= 1, `tampered accepted = ${tamperedAccepted}`);
  assert.equal(await decodeAccessCode(code, OTHER), null);
  assert.equal(await decodeAccessCode('short', SECRET), null);
  assert.equal(await decodeAccessCode('!!!!!!!!', SECRET), null);
});

test('서명 토큰: 서명·검증·만료·변조 감지', async () => {
  const now = Math.floor(Date.now() / 1000);
  const token = await signToken({ v: 1, k: 'r', code: 'ABCD2345', name: '준영', oid: 'GAEUN-1', iat: now, exp: now + 60 }, SECRET);
  const payload = await verifyToken(token, SECRET);
  assert.equal(payload.name, '준영');
  assert.equal(payload.code, 'ABCD2345');
  assert.equal(await verifyToken(token, OTHER), null);
  assert.equal(await verifyToken(token + 'x', SECRET), null);
  assert.equal(await verifyToken('abc', SECRET), null);
  assert.equal(await verifyToken(null, SECRET), null);
  // 본문 변조
  const [body, sig] = token.split('.');
  const forged = btoa(JSON.stringify({ v: 1, k: 'r', code: 'ZZZZ9999', name: 'x', exp: now + 60 })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '') + '.' + sig;
  assert.equal(await verifyToken(forged, SECRET), null);
  // 만료 토큰
  const expired = await signToken({ v: 1, k: 'r', code: 'ABCD2345', name: '', iat: now - 100, exp: now - 10 }, SECRET);
  assert.equal(await verifyToken(expired, SECRET), null);
});

test('코드 → 리포트 재생성: 같은 사주·같은 점수', async () => {
  const input = { cal: 'solar', y: 1995, m: 3, d: 14, hour: 8, minute: 0, longCorr: false, jasi: '23' };
  const chart = buildChart(input);
  const code = await encodeAccessCode({
    y: chart.solar.y, m: chart.solar.m, d: chart.solar.d,
    hour: chart.input.hour, minute: chart.input.minute, longCorr: chart.input.longCorr, jasi: chart.input.jasi
  }, SECRET);
  const report = await reportFromAccessCode(code, SECRET, '준영');
  assert.ok(report);
  assert.equal(report.name, '준영');
  assert.deepEqual(report.solar, { y: 1995, m: 3, d: 14 });
  assert.deepEqual(report.chart.pillars.map(p => [p.s, p.b]), chart.pillars.map(p => [p.s, p.b]));
  const inputFromCode = birthInputFromCode(await decodeAccessCode(code, SECRET), '준영');
  assert.equal(inputFromCode.hour, 8);
  assert.equal(inputFromCode.cal, 'solar');
});
