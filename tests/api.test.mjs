import test from 'node:test';
import assert from 'node:assert/strict';
import { handleOrders, onRequest as ordersOther } from '../functions/api/orders.js';
import { handleConfirm } from '../functions/api/confirm.js';
import { handleReport, onRequest as reportOther } from '../functions/api/report.js';
import { encodeAccessCode, signToken } from '../functions/_lib/token.js';
import { getSecret, resolveMode } from '../functions/_lib/mode.js';

const BIRTH = { cal: 'solar', y: 1995, m: 3, d: 14, leap: false, hour: 8, minute: 0, longCorr: false, jasi: '23' };

function post(url, body) {
  return new Request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}
function get(url) { return new Request(url, { method: 'GET' }); }
function makeKV() {
  const map = new Map();
  const calls = { put: 0, get: 0 };
  return {
    map, calls,
    async get(k) { calls.get++; return map.has(k) ? map.get(k) : null; },
    async put(k, v, opts) { calls.put++; map.set(k, v); return undefined; },
    async delete(k) { map.delete(k); }
  };
}

test('resolveMode: LAUNCH_MODE 우선, 없으면 TOSS_SECRET_KEY 유무', () => {
  assert.equal(resolveMode({}), 'free_viral');
  assert.equal(resolveMode({ TOSS_SECRET_KEY: 'test_sk_x' }), 'paid_toss');
  assert.equal(resolveMode({ TOSS_SECRET_KEY: 'test_sk_x', LAUNCH_MODE: 'free_viral' }), 'free_viral');
  assert.equal(resolveMode({ LAUNCH_MODE: 'paid_toss' }), 'paid_toss');
  assert.ok(getSecret({}).length >= 16, '기본 시크릿 제공(데모/개발)');
  assert.equal(getSecret({ REPORT_HMAC_SECRET: 'short' }).length >= 16, true);
  assert.equal(getSecret({ REPORT_HMAC_SECRET: 'a-very-long-production-secret-123' }), 'a-very-long-production-secret-123');
});

test('free_viral: POST /api/report — 결제·토큰 없이 심층 리포트 반환', async () => {
  const kv = makeKV();
  const res = await handleReport({ request: post('https://gaeun-ilryeok.pages.dev/api/report', { birth: BIRTH, name: '미리보기' }), env: { GAEUN_KV: kv } });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.mode, 'free_viral');
  assert.equal(data.report.name, '미리보기');
  assert.equal(data.report.months.length, 12);
  assert.equal(data.report.luckyDays.length, 5);
  assert.equal(data.report.cautionDays.length, 3);
  assert.equal(data.report.routines.length, 3);
  assert.equal(data.report.challenge.length, 3);
  assert.equal(data.report.items.length, 4);
  assert.ok(['wood', 'fire', 'earth', 'metal', 'water'].includes(data.report.typeKey));
  assert.equal(kv.calls.put, 0, '무료 모드에서는 KV에 저장하지 않음');
});

test('free_viral: GET /api/report?code= / ?token= 재열람, 잘못된 코드 401', async () => {
  const env = {};
  const secret = getSecret(env);
  const code = await encodeAccessCode({ y: 1995, m: 3, d: 14, hour: 8, minute: 0, longCorr: false, jasi: '23' }, secret);
  const r1 = await handleReport({ request: get('https://gaeun-ilryeok.pages.dev/api/report?code=' + code), env });
  assert.equal(r1.status, 200);
  const d1 = await r1.json();
  assert.equal(d1.ok, true);
  assert.equal(d1.report.solar.y, 1995);
  assert.equal(d1.report.name, ''); // 코드만으로는 이름 없음

  const token = await signToken({ v: 1, k: 'r', code, name: '준영', oid: 'GAEUN-T', iat: 1, exp: Math.floor(Date.now() / 1000) + 3600 }, secret);
  const r2 = await handleReport({ request: get('https://gaeun-ilryeok.pages.dev/api/report?token=' + encodeURIComponent(token)), env });
  assert.equal(r2.status, 200);
  const d2 = await r2.json();
  assert.equal(d2.report.name, '준영');

  const r3 = await handleReport({ request: get('https://gaeun-ilryeok.pages.dev/api/report?code=00000000'), env });
  assert.equal(r3.status, 401);
  assert.equal((await r3.json()).code, 'INVALID_CODE');

  const bad = token.slice(1) + 'A';
  assert.equal((await handleReport({ request: get('https://gaeun-ilryeok.pages.dev/api/report?token=' + encodeURIComponent(bad)), env })).status, 401);

  const r4 = await handleReport({ request: get('https://gaeun-ilryeok.pages.dev/api/report'), env });
  assert.equal(r4.status, 400);
  const r5 = await handleReport({ request: post('https://gaeun-ilryeok.pages.dev/api/report', { birth: { cal: 'solar', y: 2023, m: 2, d: 30 } }), env });
  assert.equal(r5.status, 400);
  const b5 = await r5.json();
  assert.equal(b5.ok, false);
  assert.ok(b5.message.includes('달력'));
  const r6 = await reportOther({ request: new Request('https://gaeun-ilryeok.pages.dev/api/report', { method: 'PUT' }), env });
  assert.equal(r6.status, 405);
});

test('paid_toss: 주문 → 데모 승인 → 코드/토큰 발급 → 재열람 → 402 차단', async () => {
  const env = { LAUNCH_MODE: 'paid_toss', REPORT_HMAC_SECRET: 'test-secret-0123456789abcdef' };

  // 무료 모드에서 confirm 호출 → 409
  const freeConfirm = await handleConfirm({ request: post('https://gaeun-ilryeok.pages.dev/api/confirm', { orderId: 'X', amount: 4900 }), env: {} });
  assert.equal(freeConfirm.status, 409);
  assert.equal((await freeConfirm.json()).code, 'FREE_MODE');

  // 1) 주문 생성
  const oRes = await handleOrders({ request: post('https://gaeun-ilryeok.pages.dev/api/orders', {}), env });
  assert.equal(oRes.status, 200);
  const order = await oRes.json();
  assert.equal(order.ok, true);
  assert.equal(order.amount, 4900);
  assert.equal(order.mode, 'paid_toss');
  assert.equal(order.demo, true);
  assert.match(order.orderId, /^GAEUN-\d{6}-[2-9A-Z]{8}$/);
  assert.ok(order.orderToken && order.orderToken.includes('.'));

  // 2) 결제 전에는 리포트 차단
  const blocked = await handleReport({ request: post('https://gaeun-ilryeok.pages.dev/api/report', { birth: BIRTH }), env });
  assert.equal(blocked.status, 402);
  assert.equal((await blocked.json()).code, 'PAYMENT_REQUIRED');

  // 3) 금액 변조 거부
  const badAmount = await handleConfirm({ request: post('https://gaeun-ilryeok.pages.dev/api/confirm', { orderId: order.orderId, amount: 100, orderToken: order.orderToken, birth: BIRTH }), env });
  assert.equal(badAmount.status, 400);

  // 4) 주문 토큰 변조 거부
  const badToken = await handleConfirm({ request: post('https://gaeun-ilryeok.pages.dev/api/confirm', { orderId: order.orderId, amount: 4900, orderToken: order.orderToken.slice(0, -2) + 'xx', birth: BIRTH }), env });
  assert.equal(badToken.status, 400);

  // 5) 정상(데모) 승인
  const cRes = await handleConfirm({ request: post('https://gaeun-ilryeok.pages.dev/api/confirm', { orderId: order.orderId, amount: 4900, orderToken: order.orderToken, birth: BIRTH, name: '준영' }), env });
  assert.equal(cRes.status, 200);
  const conf = await cRes.json();
  assert.equal(conf.ok, true);
  assert.equal(conf.demo, true);
  assert.match(conf.accessCode, /^[0-9A-HJKMNP-TV-Z]{8}$/);
  assert.ok(conf.token);
  assert.equal(conf.report.name, '준영');
  assert.equal(conf.report.months.length, 12);

  // 6) 토큰·코드로 재열람
  const byToken = await handleReport({ request: get('https://gaeun-ilryeok.pages.dev/api/report?token=' + encodeURIComponent(conf.token)), env });
  assert.equal(byToken.status, 200);
  const tJson = await byToken.json();
  assert.equal(tJson.report.name, '준영');
  assert.equal(tJson.report.score, conf.report.score);
  assert.equal(tJson.orderId, order.orderId);

  const byCode = await handleReport({ request: get('https://gaeun-ilryeok.pages.dev/api/report?code=' + conf.accessCode), env });
  assert.equal(byCode.status, 200);
  assert.equal((await byCode.json()).report.score, conf.report.score);

  // 7) 다른 사람이 birth만 보내면 여전히 차단
  const blocked2 = await handleReport({ request: post('https://gaeun-ilryeok.pages.dev/api/report', { birth: BIRTH }), env });
  assert.equal(blocked2.status, 402);
});

test('paid_toss + KV: 주문 저장·멱등 승인·코드 레코드 저장', async () => {
  const kv = makeKV();
  const env = { LAUNCH_MODE: 'paid_toss', GAEUN_KV: kv };
  const order = await (await handleOrders({ request: post('https://gaeun-ilryeok.pages.dev/api/orders', {}), env })).json();
  assert.ok(kv.map.has('order:' + order.orderId), 'pending 주문 저장');
  assert.equal(JSON.parse(kv.map.get('order:' + order.orderId)).status, 'pending');

  const conf = await (await handleConfirm({ request: post('https://gaeun-ilryeok.pages.dev/api/confirm', { orderId: order.orderId, amount: 4900, orderToken: order.orderToken, birth: BIRTH, name: '준영' }), env })).json();
  assert.equal(conf.ok, true);
  assert.ok(kv.map.has('code:' + conf.accessCode), '이용권 코드 레코드 저장');
  const codeRec = JSON.parse(kv.map.get('code:' + conf.accessCode));
  assert.equal(codeRec.birth.y, 1995);
  assert.equal(JSON.parse(kv.map.get('order:' + order.orderId)).status, 'paid');

  // 같은 주문으로 다시 confirm → 멱등 응답 (코드 동일)
  const again = await (await handleConfirm({ request: post('https://gaeun-ilryeok.pages.dev/api/confirm', { orderId: order.orderId, amount: 4900, orderToken: order.orderToken, birth: BIRTH, name: '준영' }), env })).json();
  assert.equal(again.ok, true);
  assert.equal(again.idempotent, true);
  assert.equal(again.accessCode, conf.accessCode);

  // KV에 없는 주문이지만 orderToken이 유효하면 통과 (KV 장애 대비)
  const env2 = { LAUNCH_MODE: 'paid_toss', GAEUN_KV: makeKV() };
  const conf2 = await (await handleConfirm({ request: post('https://gaeun-ilryeok.pages.dev/api/confirm', { orderId: order.orderId, amount: 4900, orderToken: order.orderToken, birth: BIRTH }), env: env2 })).json();
  assert.equal(conf2.ok, true);

  // 없는 주문 + 토큰 없음 → 400
  const nf = await handleConfirm({ request: post('https://gaeun-ilryeok.pages.dev/api/confirm', { orderId: 'GAEUN-000000-NOPE', amount: 4900, birth: BIRTH }), env });
  assert.equal(nf.status, 400);
});

test('paid_toss + TOSS_SECRET_KEY: 토스 결제 승인 API 호출 검증(모의 fetch)', async () => {
  const SECRET_KEY = 'test_sk_dummy_secret_key';
  const env = { LAUNCH_MODE: 'paid_toss', TOSS_SECRET_KEY: SECRET_KEY, REPORT_HMAC_SECRET: 'test-secret-0123456789abcdef' };
  const calls = [];
  const okFetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ status: 'DONE', paymentKey: 'pk_test_123', orderId: JSON.parse(init.body).orderId, totalAmount: 4900 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const order = await (await handleOrders({ request: post('https://gaeun-ilryeok.pages.dev/api/orders', {}), env })).json();
  assert.equal(order.demo, false);

  // paymentKey 누락 → 400
  const noKey = await handleConfirm({ request: post('https://gaeun-ilryeok.pages.dev/api/confirm', { orderId: order.orderId, amount: 4900, orderToken: order.orderToken, birth: BIRTH }), env, fetchImpl: okFetch });
  assert.equal(noKey.status, 400);
  assert.equal((await noKey.json()).code, 'PAYMENT_KEY_REQUIRED');

  // 정상 승인
  const res = await handleConfirm({ request: post('https://gaeun-ilryeok.pages.dev/api/confirm', { paymentKey: 'pk_test_123', orderId: order.orderId, amount: 4900, orderToken: order.orderToken, birth: BIRTH, name: '준영' }), env, fetchImpl: okFetch });
  assert.equal(res.status, 200);
  const conf = await res.json();
  assert.equal(conf.ok, true);
  assert.equal(conf.demo, false);
  assert.equal(conf.paymentStatus, 'DONE');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.tosspayments.com/v1/payments/confirm');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, 'Basic ' + btoa(SECRET_KEY + ':'));
  assert.deepEqual(JSON.parse(calls[0].init.body), { paymentKey: 'pk_test_123', orderId: order.orderId, amount: 4900 });

  // 토스 승인 실패 → 402
  const failFetch = async () => new Response(JSON.stringify({ code: 'INVALID_PAYMENT_KEY', message: '결제키가 유효하지 않아요.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  const order2 = await (await handleOrders({ request: post('https://gaeun-ilryeok.pages.dev/api/orders', {}), env })).json();
  const fail = await handleConfirm({ request: post('https://gaeun-ilryeok.pages.dev/api/confirm', { paymentKey: 'bad', orderId: order2.orderId, amount: 4900, orderToken: order2.orderToken, birth: BIRTH }), env, fetchImpl: failFetch });
  assert.equal(fail.status, 402);
  const fj = await fail.json();
  assert.equal(fj.code, 'PAYMENT_NOT_VERIFIED');
  assert.equal(fj.toss.code, 'INVALID_PAYMENT_KEY');

  // 금액 불일치(totalAmount) → 402
  const wrongAmtFetch = async () => new Response(JSON.stringify({ status: 'DONE', totalAmount: 1000 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const order3 = await (await handleOrders({ request: post('https://gaeun-ilryeok.pages.dev/api/orders', {}), env })).json();
  const wrongAmt = await handleConfirm({ request: post('https://gaeun-ilryeok.pages.dev/api/confirm', { paymentKey: 'pk', orderId: order3.orderId, amount: 4900, orderToken: order3.orderToken, birth: BIRTH }), env, fetchImpl: wrongAmtFetch });
  assert.equal(wrongAmt.status, 402);
});

test('메서드 가드: orders는 POST만', async () => {
  const res = await ordersOther({ request: new Request('https://gaeun-ilryeok.pages.dev/api/orders', { method: 'GET' }), env: {} });
  assert.equal(res.status, 405);
  const opt = await ordersOther({ request: new Request('https://gaeun-ilryeok.pages.dev/api/orders', { method: 'OPTIONS' }), env: {} });
  assert.equal(opt.status, 204);
});
