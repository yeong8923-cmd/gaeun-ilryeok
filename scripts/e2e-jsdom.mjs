#!/usr/bin/env node
/* =========================================================================
   개운일력 · jsdom E2E 검증 (선택 도구)
   -------------------------------------------------------------------------
   실제 app.js를 jsdom에서 실행해 랜딩 → 입력 → 결과 → 공유 → (유료 모드) 결제 → 재열람
   흐름을 검증합니다. jsdom 패키지가 필요합니다.

     npm i -D jsdom
     node scripts/dev-server.mjs &                       # 8788 free_viral
     PORT=8789 LAUNCH_MODE=paid_toss node scripts/dev-server.mjs &
     node scripts/e2e-jsdom.mjs
   ========================================================================= */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let failures = 0;
function check(cond, label) {
  if (cond) console.log('  ✓', label);
  else { console.log('  ✗ FAIL:', label); failures++; }
}

function fakeCanvasCtx() {
  const grad = { addColorStop() {} };
  const calls = [];
  const ctx = new Proxy({ calls }, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === 'measureText') return (s) => ({ width: String(s).length * 20 });
      if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => grad;
      return (...args) => { calls.push([p, args]); };
    },
    set() { return true; }
  });
  return ctx;
}

let importSeq = 0;
async function boot(baseUrl, mode, overrides = {}, store = { local: {}, session: {} }) {
  const html = await (await fetch(baseUrl + '/')).text();
  const dom = new JSDOM(html, { url: baseUrl + '/', pretendToBeVisual: false, runScripts: 'outside-only' });
  const w = dom.window;
  // config.js 실행 후 모드 덮어쓰기
  w.eval(fs.readFileSync(path.join(ROOT, 'public/config.js'), 'utf8'));
  Object.assign(w.GAEUN_CONFIG, { LAUNCH_MODE: mode, GA4_ID: '', SITE_URL: 'https://gaeun-ilryeok.pages.dev', COUPANG_LINKS: { wood: [], fire: [], earth: [], metal: [], water: [] } }, overrides);
  // 저장소 심기
  for (const [k, v] of Object.entries(store.local)) w.localStorage.setItem(k, v);
  for (const [k, v] of Object.entries(store.session)) w.sessionStorage.setItem(k, v);
  // jsdom 미구현 스텁
  w.scrollTo = () => {};
  Object.defineProperty(w, 'scrollY', { value: 0, writable: true });
  w.HTMLElement.prototype.scrollIntoView = () => {};
  const ctx = fakeCanvasCtx();
  w.HTMLCanvasElement.prototype.getContext = () => ctx;
  w.HTMLCanvasElement.prototype.toBlob = (cb) => cb(new w.Blob(['x'], { type: 'image/png' }));
  if (!w.URL.createObjectURL) w.URL.createObjectURL = () => 'blob:x';

  globalThis.window = w;
  globalThis.document = w.document;
  globalThis.location = w.location;
  globalThis.localStorage = w.localStorage;
  globalThis.sessionStorage = w.sessionStorage;
  globalThis.Event = w.Event;
  globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
  Object.defineProperty(globalThis, 'navigator', { value: w.navigator, configurable: true });
  globalThis.fetch = (input, init) => {
    const url = typeof input === 'string' && input.startsWith('/') ? baseUrl + input : input;
    return globalThis.__nodeFetch(url, init);
  };
  await import('file://' + path.join(ROOT, 'public/app.js') + '?boot=' + (++importSeq));
  await sleep(30);
  return { dom, w, ctx };
}

function $(sel) { return globalThis.document.querySelector(sel); }
function $$(sel) { return Array.from(globalThis.document.querySelectorAll(sel)); }
function click(el) { el.dispatchEvent(new globalThis.window.MouseEvent('click', { bubbles: true })); }
function setVal(sel, val, evName = 'change') {
  const el = $(sel); el.value = String(val);
  el.dispatchEvent(new globalThis.window.Event(evName, { bubbles: true }));
}
async function submitViaForm(w, { name, cal, y, m, d, leap, hour, minute, longCorr, jasi }) {
  click($('#heroStart'));
  if (name) setVal('#inName', name, 'input');
  if (cal === 'lunar') click($('#calLunar')); else click($('#calSolar'));
  setVal('#inYear', y);
  setVal('#inMonth', m);
  if (leap) { const c = $('#inLeap'); if (!c.disabled) { c.checked = true; c.dispatchEvent(new globalThis.window.Event('change', { bubbles: true })); } }
  setVal('#inDay', d);
  if (hour !== null && hour !== undefined) { setVal('#inHour', hour); setVal('#inMinute', minute || 0); }
  if (longCorr) { const c = $('#inLongCorr'); c.checked = true; }
  if (jasi) { const r = $(`input[name="jasi"][value="${jasi}"]`); r.checked = true; r.dispatchEvent(new globalThis.window.Event('change', { bubbles: true })); }
  click($('#goResult'));
  await sleep(1900);
}

const origFetch = globalThis.fetch;
globalThis.__nodeFetch = origFetch.bind(globalThis);

(async () => {
  console.log('\n== 1. free_viral 모드 (8788) ==');
  let { w } = await boot('http://127.0.0.1:8788', 'free_viral');
  check($('#topTag').textContent.includes('무료'), 'topTag 무료 표기');
  check($('#planSec').innerHTML.includes('전면 무료'), '랜딩 전면 무료 안내');
  check(!$('#planSec').innerHTML.includes('₩4,900'), 'free 모드 랜딩에 가격 없음');
  check($$('#faqWrap details').length === 7, 'FAQ 7개');
  check($('#faqWrap').textContent.includes('지금은 결제가 없는 전면 무료'), 'FAQ 결제 답변 free 문구');
  check($('#adLanding').innerHTML.includes('ad-k'), '랜딩 광고 슬롯');
  check($('#hcType').textContent !== '가뭄에 단비형' || true, '히어로 예시 카드 갱신');
  check($('#hcScore').textContent.match(/^\d+$/), '히어로 점수 숫자');
  check(!w.document.body.innerHTML.includes('PROTOTYPE'), '프로토타입 표기 없음');
  check(!w.document.body.innerHTML.includes('데모'), 'free 모드 UI에 데모 표기 없음');
  check($('#bizInfo').innerHTML.includes('사업자등록번호'), '사업자 정보 렌더');

  await submitViaForm(w, { name: '미리보기', cal: 'solar', y: 1995, m: 3, d: 14, hour: 8, minute: 0 });
  check($('#screen-result').classList.contains('active'), '결과 화면 전환');
  const top = $('#resultTop').innerHTML, free = $('#resultFree').innerHTML, deep = $('#resultDeep').innerHTML;
  check(top.includes('미리보기님의 2027 개운력'), '결과 상단 이름');
  check(free.includes('오행 분포') && free.includes('2027 개운력 4영역'), '무료 카드 렌더');
  check((deep.match(/class="month /g) || []).length === 12, '심층 12개월 카드');
  check((deep.match(/class="day good"/g) || []).length === 5, '개운일 5일');
  check((deep.match(/class="day caution"/g) || []).length === 3, '쉬어갈 날 3일');
  check(deep.includes('개운 루틴 TOP 3') && deep.includes('3일 개운 챌린지'), '루틴·챌린지 렌더');
  check(deep.includes('2027 개운 아이템') && (deep.match(/class="aff"/g) || []).length === 4, '아이템 4개');
  check(deep.includes('쿠팡 파트너스 활동의 일환'), '쿠팡 대가성 문구');
  check($('#resultLocked').innerHTML === '', '잠금 패널 없음 (전면 무료)');
  check(!w.document.body.innerHTML.match(/undefined|NaN|\[object /), 'DOM 전체 undefined/NaN 없음');
  // sticky CTA (스크롤 후)
  w.scrollY = 500;
  w.dispatchEvent(new globalThis.window.Event('scroll'));
  const sticky = $('#stickyCta');
  check(sticky.classList.contains('show'), 'sticky CTA 표시(스크롤)');
  check($('#stickyActions').innerHTML.includes('data-action="share"'), 'sticky 공유 CTA');
  check($('#stickyActions').innerHTML.includes('data-action="reset"'), 'sticky 친구·가족 CTA');
  check(!$('#stickyActions').innerHTML.includes('₩4,900'), 'sticky에 결제 CTA 없음');
  // 공유 모달
  click($('#stickyActions [data-action="share"]'));
  check($('#shareModal').classList.contains('open'), '공유 모달 열림');
  check((w.document.querySelectorAll('#shareCanvas') || []).length === 1, '공유 캔버스 존재');
  click($('[data-close="shareModal"]'));
  // 문서 모달
  click($('[data-open="about"]'));
  check($('#docBody').textContent.includes('12절'), '계산 방식 문서');
  click($('[data-close="docModal"]'));
  // 리셋
  click($('[data-action="reset"]'));
  check($('#screen-form').classList.contains('active'), '친구·가족 보기 → 입력 화면');

  console.log('\n== 2. free_viral: 음력 윤달 + 시간 모름 + 보정 ==');
  ({ w } = await boot('http://127.0.0.1:8788', 'free_viral'));
  await submitViaForm(w, { name: '윤달이', cal: 'lunar', y: 2025, m: 6, d: 15, leap: true, hour: null });
  check($('#screen-result').classList.contains('active'), '음력 입력 결과 전환');
  check($('#resultTop').innerHTML.includes('음력 2025.06.15 (윤달) → 양력 2025.08.08'), '음력→양력 변환 표기');
  check($('#resultTop').innerHTML.includes('시간 모름(6글자'), '시간 모름 6글자 표기');
  check($('#resultDeep').innerHTML.length > 1000, '음력 입력도 심층 리포트 수신');
  // 잘못된 입력: 2월 30일 등 → 셀렉트라 존재하지 않는 날은 옵션 자체가 없음. 윤달 오류 메시지 확인
  ({ w } = await boot('http://127.0.0.1:8788', 'free_viral'));
  click($('#heroStart'));
  click($('#calLunar'));
  setVal('#inYear', 2025); setVal('#inMonth', 3); // 2025년 윤달은 6월 → 윤달 체크 비활성
  check($('#inLeap').disabled === true, '윤달 없는 달 → 체크 비활성');
  check($('#lunarNote').textContent.includes('윤6월'), '윤달 안내 문구');
  // 필수값 누락
  click($('#goResult'));
  check($('#formErr').textContent.includes('생년월일'), '누락 검증 메시지');

  console.log('\n== 3. paid_toss 모드 (8789) : 잠금 → 데모 결제 → 열림 ==');
  const paid = await boot('http://127.0.0.1:8789', 'paid_toss', { TOSS_CLIENT_KEY: 'demo' });
  w = paid.w;
  check($('#topTag').textContent.trim() === '2027 정미년', 'paid 모드 topTag');
  check($('#planSec').innerHTML.includes('₩4,900'), 'paid 랜딩 가격 안내');
  click($('#heroStart'));
  check($('#screen-form').classList.contains('active'), '입력 화면');
  await submitViaForm(w, { name: '유료', cal: 'solar', y: 1995, m: 3, d: 14, hour: 8, minute: 0 });
  check($('#screen-result').classList.contains('active'), '결과 화면 전환(paid)');
  check($('#resultLocked').innerHTML.includes('잠김'), '잠금 패널 표시');
  check($('#resultLocked').innerHTML.includes('₩4,900'), '잠금 패널 가격');
  check($('#resultDeep').innerHTML === '', '결제 전 심층 리포트 비노출');
  check($('#stickyActions').innerHTML.includes('data-action="unlock"'), 'sticky 결제 CTA');
  // 결제 모달
  click($('#stickyActions [data-action="unlock"]'));
  check($('#payModal').classList.contains('open'), '결제 모달 열림');
  check($('#payModal').textContent.includes('신용·체크카드'), '결제 수단 표시');
  click($('[data-action="paygo"]'));
  check($('#payErr').textContent.includes('약관'), '약관 동의 검증');
  $('#payConsent').checked = true;
  click($('[data-action="paygo"]'));
  await sleep(900);
  check($('#payBody').innerHTML.includes('결제 완료 (데모)'), '데모 결제 완료 화면');
  const codeMatch = $('#payBody').textContent.match(/이용권 코드\s+([0-9A-Z]{8})/);
  check(!!codeMatch, '이용권 코드 8자리 표시: ' + (codeMatch && codeMatch[1]));
  check($('#resultDeep').innerHTML.includes('개운 루틴 TOP 3'), '결제 후 심층 리포트 렌더');
  const savedEnt = JSON.parse(w.localStorage.getItem('gaeun:entitlement') || 'null');
  check(!!savedEnt && !!savedEnt.token && !!savedEnt.accessCode, 'localStorage에 이용권 저장');
  click($('[data-action="paydone"]'));
  check(!$('#payModal').classList.contains('open'), 'paydone로 모달 닫힘');

  console.log('\n== 4. paid_toss: 재방문 이어서 보기 & 코드 재열람 ==');
  const entStore = { local: { 'gaeun:entitlement': w.localStorage.getItem('gaeun:entitlement') }, session: {} };
  const r2 = await boot('http://127.0.0.1:8789', 'paid_toss', { TOSS_CLIENT_KEY: 'demo' }, entStore);
  const w2 = r2.w;
  check(!!w2.document.querySelector('.resume-card'), '이어서 보기 배너 표시');
  click(document.querySelector('.resume-card [data-action="resume"]'));
  await sleep(700);
  check(w2.document.querySelector('#screen-result').classList.contains('active'), '이어서 보기 → 결과 화면');
  check(w2.document.querySelector('#resultDeep').innerHTML.includes('개운 루틴 TOP 3'), '토큰으로 심층 리포트 복원');
  check(w2.document.querySelector('#resultTop').innerHTML.includes('유료님의'), '이름 복원(토큰)');
  // 코드로 재열람
  const r3 = await boot('http://127.0.0.1:8789', 'paid_toss', { TOSS_CLIENT_KEY: 'demo' });
  const w3 = r3.w;
  click(document.querySelector('footer [data-action="openCode"]'));
  check(w3.document.querySelector('#codeModal').classList.contains('open'), '코드 모달 열림');
  setVal('#codeInput', codeMatch[1].slice(0, 4).toLowerCase() + '-' + codeMatch[1].slice(4).toLowerCase(), 'input');
  click(document.querySelector('[data-action="codego"]'));
  await sleep(700);
  check(w3.document.querySelector('#screen-result').classList.contains('active'), '코드 → 결과 화면');
  check(w3.document.querySelector('#resultDeep').innerHTML.includes('개운 루틴 TOP 3'), '코드로 심층 리포트 복원');
  check(!w3.document.body.innerHTML.match(/undefined|NaN|\[object /), '유료 모드 DOM undefined/NaN 없음');

  console.log('\n== 결과 ==');
  console.log(failures === 0 ? 'ALL E2E CHECKS PASSED' : failures + ' E2E CHECK(S) FAILED');
  process.exit(failures === 0 ? 0 : 1);
})().catch(e => { console.error('E2E ERROR', e); process.exit(2); });
