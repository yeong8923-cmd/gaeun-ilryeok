/* =========================================================================
   개운일력(開運日曆) · 프런트엔드 컨트롤러
   -------------------------------------------------------------------------
   · 무료 분석은 브라우저에서 만세력 엔진으로 즉시 계산
   · 심층 리포트(12개월·개운일·루틴 TOP3·챌린지·아이템)는 서버 /api/report 에서 수신
   · LAUNCH_MODE:
       'free_viral' — 전면 무료 공개 + 공유 바이럴 CTA + AdFit·쿠팡
       'paid_toss'  — 무료 결과 + ₩4,900 토스페이먼츠 결제(데모 키 지원)
   ========================================================================= */
import {
  STEMS, BRANCHES, ELEM_H, ZODIAC, Y2027, MIN_YEAR, MAX_YEAR, PRICE_KRW, LIST_PRICE_KRW
} from './js/constants.js';
import {
  buildChart, normalizeBirthInput, lunarLeapMonth, lunarMonthDays, ManseryeokError
} from './js/manseryeok.js';
import { analyzeFree } from './js/analysis.js';
import { topicByKey, analyzeTopic, analyzeCompat } from './js/topics.js';
import { buildLocalSummary } from './js/summary.js';
import * as R from './js/render.js';
import { drawShareCard, buildShareText, buildShareUrl } from './js/share-card.js';

const CFG = Object.assign({
  LAUNCH_MODE: 'free_viral', SITE_URL: 'https://gaeun-ilryeok.pages.dev', GA4_ID: '',
  ADFIT_UNIT_IDS: {}, COUPANG_LINKS: {}, TOSS_CLIENT_KEY: 'demo',
  BIZ_INFO: {}
}, window.GAEUN_CONFIG || {});

let MODE = CFG.LAUNCH_MODE === 'paid_toss' ? 'paid_toss' : 'free_viral';
let PAY_MODE_ACTIVE = MODE === 'paid_toss'; /* 서버가 무료 모드라고 알려오면 false로 전환 */

const $ = s => document.querySelector(s);
const $$ = s => Array.prototype.slice.call(document.querySelectorAll(s));

const state = {
  cal: 'solar',
  rawInput: null,
  chart: null,
  free: null,
  summary: null,
  report: null,
  name: '',
  unlocked: MODE === 'free_viral',
  payMethod: 'card',
  deepError: null,
  ref: null,
  accessCode: null,
  topic: 'newyear',
  topicResult: null,
  partnerSummary: null
};

const ctx = {
  mode: MODE,
  adfitUnitIds: CFG.ADFIT_UNIT_IDS || {},
  coupangLinks: CFG.COUPANG_LINKS || {},
  coupangSearchBase: CFG.COUPANG_SEARCH_BASE || '',
  topicPrices: CFG.TOPIC_PRICES || {},
  siteUrl: CFG.SITE_URL
};

/* ---------- 유틸 ---------- */
function storeJson(kind, key, value) {
  try {
    const s = kind === 'local' ? window.localStorage : window.sessionStorage;
    if (value === null) s.removeItem(key); else s.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) { return false; }
}
function readJsonStore(kind, key) {
  try {
    const s = kind === 'local' ? window.localStorage : window.sessionStorage;
    const raw = s.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
let toastTimer = null;
function toast(msg) {
  const t = $('#toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
function showScreen(id) {
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + id));
  updateSticky();
  window.scrollTo(0, 0);
}
function openModal(id) { const m = $('#' + id); if (!m) return; m.classList.add('open'); document.body.style.overflow = 'hidden'; }
function closeModal(id) { const m = $('#' + id); if (!m) return; m.classList.remove('open'); document.body.style.overflow = ''; }
function ctxNow() { return Object.assign({}, ctx, { mode: PAY_MODE_ACTIVE ? 'paid_toss' : 'free_viral' }); }

/* ---------- GA4 ---------- */
let gaReady = false;
function initAnalytics() {
  const id = String(CFG.GA4_ID || '').trim();
  if (!/^G-[A-Z0-9]{6,}$/i.test(id)) return;
  const s = document.createElement('script');
  s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', id, { send_page_view: true });
  gaReady = true;
}
function track(name, params) {
  if (!gaReady || typeof window.gtag !== 'function') return;
  try { window.gtag('event', name, params || {}); } catch (e) { /* ignore */ }
}

/* ---------- AdFit ---------- */
function hasAdFitUnits() {
  return Object.keys(CFG.ADFIT_UNIT_IDS || {}).some(k => String(CFG.ADFIT_UNIT_IDS[k] || '').trim());
}
function ensureAdFitScripts(force) {
  if (!hasAdFitUnits()) return;
  if (!force && document.querySelector('script[data-adfit-loader]')) return;
  /* 동적으로 삽입된 광고 슬롯도 스캔하도록 ba.min.js를 (재)로드 */
  const s = document.createElement('script');
  s.async = true; s.setAttribute('data-adfit-loader', '1');
  s.src = 'https://t1.daumcdn.net/kas/static/ba.min.js';
  document.head.appendChild(s);
}

/* ---------- 모드별 정적 블록 ---------- */
function renderModeBlocks() {
  const isPaid = PAY_MODE_ACTIVE;
  const topTag = $('#topTag');
  if (topTag) {
    topTag.textContent = isPaid ? '2027 정미년' : '2027 정미년 · 무료';
    topTag.classList.toggle('free', !isPaid);
  }
  const heroNote = $('#heroNote');
  if (heroNote) heroNote.textContent = isPaid ? '결제 정보 입력 없음 · 입력한 생년월일은 저장하지 않아요' : '회원가입·결제 없음 · 2027 시즌 전면 무료';

  const plan = $('#planSec');
  if (plan) plan.innerHTML = R.planSectionHTML(isPaid ? 'paid_toss' : 'free_viral');

  /* FAQ */
  const faq = [
    ['정말 무료인가요?', isPaid
      ? '네. 무료 결과에는 8글자 표, 개운력 점수, 유형, 오행 분포, 4영역 점수, 개운 루틴 1개가 포함됩니다. 월별 캘린더·개운일·루틴 전체·아이템 추천은 ₩4,900 심층 리포트에서 열려요.'
      : '네. 2027 시즌에는 사주 8글자 표, 개운력 점수, 개운 유형, 오행 분포, 4영역 점수, 월별 12개월 운세, 개운일 5일·쉬어갈 날 3일, 띠 궁합, 개운 루틴 TOP 3와 3일 챌린지, 개운 아이템까지 전부 무료로 열려 있어요. 운영은 광고와 제휴 링크로 이어 갑니다.'],
    ['음력으로 태어났는데요?', '입력 화면에서 ‘음력 · 윤달’을 선택하면 돼요. 윤달이 있는 해에는 ‘윤○월’ 체크가 열리고, 한국천문연구원(KARI) 음력 기준으로 양력 생일을 자동 변환해 계산합니다. 1940~2026년 음력 생일을 지원해요.'],
    ['태어난 시간을 모르면 어떻게 되나요?', '시간을 모르면 연·월·일 6글자로 계산하고 시주는 비워 둡니다. 절입 시각이 걸린 날은 그날 정오를 기준으로 판정해요. 시간을 알면 8글자 전체로 더 정확하게 봅니다.'],
    ['절기 경계와 시진은 정확한가요?', '1940~2027년 12절(소한~대설)의 절입 시각(KST)을 천문 계산 데이터로 판정합니다. 고급 옵션에서 서울 경도 보정(−30분)과 자시 기준(23:00 조자시 / 00:00 야자시)을 선택할 수 있어요.'],
    ['운세가 정말 맞나요?', '개운일력의 운세는 전통 명리학의 계산 규칙(천간·지지, 오행, 십성, 합·충)을 바탕으로 한 재미·참고용 콘텐츠입니다. 미래를 보장하지 않으며 의료·투자·법률에 관한 전문 조언이 아닙니다.'],
    ['제 생년월일은 어디에 저장되나요?', '입력한 생년월일은 운세 계산 요청에만 사용하며 서버에 저장하지 않아요. 회원가입도 없습니다.'],
    ['결제는 어떻게 하나요?', isPaid
      ? '토스페이먼츠(카드·카카오페이·토스페이)로 1회 결제하며 자동결제는 없습니다. 결제 후 8자리 이용권 코드로 1년 동안 다시 열람할 수 있어요.'
      : '지금은 결제가 없는 전면 무료 기간이에요. 광고와 쿠팡 파트너스 제휴 링크로 운영됩니다.']
  ];
  const wrap = $('#faqWrap');
  if (wrap) {
    wrap.innerHTML = faq.map(q => '<details class="faq"><summary>' + R.esc(q[0]) + '</summary><p>' + q[1] + '</p></details>').join('');
  }

  /* 사업자 정보 */
  const biz = $('#bizInfo');
  if (biz) {
    const b = CFG.BIZ_INFO || {};
    const parts = [];
    parts.push('<b>' + R.esc(b.name || '개운일력') + '</b>');
    if (b.owner) parts.push('대표 ' + R.esc(b.owner));
    if (b.address) parts.push(R.esc(b.address));
    if (b.bizNo) parts.push('사업자등록번호 ' + R.esc(b.bizNo));
    if (b.mailOrderNo) parts.push('통신판매업 ' + R.esc(b.mailOrderNo));
    if (b.contact) parts.push('문의 ' + R.esc(b.contact));
    biz.innerHTML = parts.join(' · ');
  }

  /* 푸터: 유료 모드에서 이용권 코드 재열람 버튼 */
  const fl = document.querySelector('footer .fl');
  if (fl && isPaid && !fl.querySelector('[data-action="openCode"]')) {
    const btn = document.createElement('button');
    btn.setAttribute('data-action', 'openCode');
    btn.textContent = '이용권 코드로 다시 열기';
    fl.appendChild(btn);
  }

  const menu = $('#topicMenu');
  if (menu) menu.innerHTML = R.topicMenuHTML(state.topic);

  /* 랜딩 광고 슬롯 */
  const adLanding = $('#adLanding');
  if (adLanding) adLanding.innerHTML = R.adSlotHTML('landing', '광고 영역 · 320×100', ctx);
  ensureAdFitScripts();
}

/* ---------- 랜딩 예시 카드 (1995.03.14 08:00 실제 계산값) ---------- */
function fillHeroSample() {
  try {
    const ch = buildChart({ cal: 'solar', y: 1995, m: 3, d: 14, hour: 8, minute: 0, leap: false, longCorr: false, jasi: '23' });
    const f = analyzeFree(ch, '');
    if ($('#hcType')) {
      $('#hcType').textContent = f.type.name;
      $('#hcKw').textContent = f.type.elName + '(' + f.type.elHan + ') 보충 · ' + f.type.kw;
      $('#hcScore').textContent = String(f.score);
      $('#hcTxt').textContent = '“' + f.dm.title + '”';
      $('#hcTags').innerHTML = '<span>행운의 색 · ' + R.esc(f.type.color) + '</span><span>행운의 숫자 · ' + R.esc(f.type.numbers) + '</span><span>귀인 띠 · ' + ZODIAC[f.bestZodiac] + '</span>';
    }
  } catch (e) { /* 예시 카드 갱신 실패는 무시 */ }
}

/* ---------- 통합 운세 주제 선택 ---------- */
function selectTopic(key) {
  const t = topicByKey(key);
  state.topic = t.key;
  state.topicResult = null;
  state.partnerSummary = null;
  const menu = $('#topicMenu');
  if (menu) menu.innerHTML = R.topicMenuHTML(state.topic);
  if ($('#formEyebrow')) $('#formEyebrow').textContent = t.emoji + ' ' + t.name + ' · 기본 무료';
  if ($('#formTitle')) $('#formTitle').textContent = t.key === 'compat' ? '두 분의 사주 정보를 알려주세요' : '내 사주 정보를 알려주세요';
  if ($('#formLead')) $('#formLead').textContent = t.key === 'compat'
    ? '내 생년월일과 상대 생년월일을 넣으면 두 사람 흐름을 계산해요. 둘 다 서버에 저장하지 않아요.'
    : t.desc + ' — 생년월일만 있으면 돼요. 태어난 시간을 알면 8글자, 모르면 6글자로 계산해요.';
  const pf = $('#partnerFields');
  if (pf) pf.style.display = t.key === 'compat' ? '' : 'none';
  const go = $('#goResult');
  if (go) go.textContent = t.key === 'newyear' ? '2027 개운력 계산하기' : t.name + ' 무료로 보기';
  track('topic_select', { topic: t.key });
  showScreen('form');
}

function readPartner() {
  const y = Number($('#inPartnerYear').value), m = Number($('#inPartnerMonth').value), d = Number($('#inPartnerDay').value);
  const hourVal = $('#inPartnerHour').value;
  return {
    cal: 'solar', y, m, d, leap: false,
    hour: hourVal === '' ? null : Number(hourVal), minute: hourVal === '' ? null : 0,
    longCorr: false, jasi: '23',
    name: ($('#inPartnerName').value || '').trim().slice(0, 12)
  };
}

/* ---------- 폼 초기화 ---------- */
function populateForm() {
  const ySel = $('#inYear'), mSel = $('#inMonth'), dSel = $('#inDay'), hSel = $('#inHour'), minSel = $('#inMinute');
  for (let y = MAX_YEAR; y >= MIN_YEAR; y--) {
    const o = document.createElement('option'); o.value = String(y); o.textContent = y + '년'; ySel.appendChild(o);
  }
  for (let m = 1; m <= 12; m++) {
    const o = document.createElement('option'); o.value = String(m); o.textContent = m + '월'; mSel.appendChild(o);
  }
  for (let h = 0; h < 24; h++) {
    const b = Math.floor(((h + 1) % 24) / 2);
    const o = document.createElement('option'); o.value = String(h); o.textContent = R.pad2(h) + '시 · ' + BRANCHES[b] + '시';
    hSel.appendChild(o);
  }
  for (let mm = 0; mm < 60; mm++) {
    const o = document.createElement('option'); o.value = String(mm); o.textContent = R.pad2(mm) + '분'; minSel.appendChild(o);
  }
  refreshDayOptions();
  const py = $('#inPartnerYear'), pm = $('#inPartnerMonth'), pd = $('#inPartnerDay'), ph = $('#inPartnerHour');
  if (py && pm && pd && ph) {
    for (let y = MAX_YEAR; y >= MIN_YEAR; y--) { const o = document.createElement('option'); o.value = String(y); o.textContent = y + '년'; py.appendChild(o); }
    for (let m = 1; m <= 12; m++) { const o = document.createElement('option'); o.value = String(m); o.textContent = m + '월'; pm.appendChild(o); }
    for (let d = 1; d <= 31; d++) { const o = document.createElement('option'); o.value = String(d); o.textContent = d + '일'; pd.appendChild(o); }
    for (let h = 0; h < 24; h++) { const o = document.createElement('option'); o.value = String(h); o.textContent = R.pad2(h) + '시'; ph.appendChild(o); }
  }
}

function refreshDayOptions() {
  const y = Number($('#inYear').value), m = Number($('#inMonth').value);
  const dSel = $('#inDay');
  const prev = dSel.value;
  let maxDay;
  const lunar = state.cal === 'lunar';
  if (lunar) {
    maxDay = (y && m) ? lunarMonthDays(y, m, $('#inLeap').checked) : 30;
    if (!maxDay) maxDay = 30;
  } else {
    maxDay = (y && m) ? new Date(Date.UTC(y, m, 0)).getUTCDate() : 31;
  }
  dSel.innerHTML = '<option value="">일</option>';
  for (let dd = 1; dd <= maxDay; dd++) {
    const o = document.createElement('option'); o.value = String(dd); o.textContent = dd + '일'; dSel.appendChild(o);
  }
  if (prev && Number(prev) <= maxDay) dSel.value = prev;

  /* 윤달 체크박스 */
  const leapWrap = $('#leapWrap');
  const leapChk = $('#inLeap');
  const note = $('#lunarNote');
  const dateHint = $('#dateHint');
  if (lunar) {
    leapWrap.style.display = '';
    dateHint.textContent = '음력 기준 1940~2026년 생일을 지원해요. 한국천문연구원(KARI) 음력 기준으로 양력 변환해요.';
    if (y && m) {
      const lm = lunarLeapMonth(y);
      if (lm === m) {
        leapChk.disabled = false;
        note.textContent = y + '년은 윤' + m + '월이 있는 해예요. 윤' + m + '월생이면 위 ‘윤달’을 체크하세요.';
      } else {
        leapChk.checked = false; leapChk.disabled = true;
        note.textContent = lm ? (y + '년의 윤달은 윤' + lm + '월이에요.') : (y + '년은 윤달이 없는 해예요.');
      }
    } else {
      leapChk.disabled = true; note.textContent = '';
    }
  } else {
    leapWrap.style.display = 'none';
    leapChk.checked = false;
    note.textContent = '';
    dateHint.textContent = '양력 기준 1940~2026년 생일을 지원해요.';
  }
}

function setCalendar(cal) {
  state.cal = cal === 'lunar' ? 'lunar' : 'solar';
  $('#inCal').value = state.cal;
  $('#calSolar').classList.toggle('on', state.cal === 'solar');
  $('#calLunar').classList.toggle('on', state.cal === 'lunar');
  $('#calSolar').setAttribute('aria-selected', String(state.cal === 'solar'));
  $('#calLunar').setAttribute('aria-selected', String(state.cal === 'lunar'));
  refreshDayOptions();
}

function readForm() {
  const y = Number($('#inYear').value), m = Number($('#inMonth').value), d = Number($('#inDay').value);
  const hourVal = $('#inHour').value;
  const hour = hourVal === '' ? null : Number(hourVal);
  const minute = hour === null ? null : Number($('#inMinute').value || 0);
  const jasiEl = document.querySelector('input[name="jasi"]:checked');
  return {
    cal: state.cal,
    y, m, d,
    leap: state.cal === 'lunar' && $('#inLeap').checked,
    hour, minute,
    longCorr: $('#inLongCorr').checked,
    jasi: jasiEl ? jasiEl.value : '23',
    name: ($('#inName').value || '').trim().slice(0, 12)
  };
}

/* ---------- API ---------- */
async function postJson(path, body) {
  let res;
  try {
    res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  } catch (e) {
    return { ok: false, code: 'NETWORK', message: '네트워크에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.' };
  }
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  if (!data || typeof data !== 'object') data = { ok: false, code: 'HTTP_' + res.status, message: '서버 응답을 읽을 수 없어요.' };
  data._status = res.status;
  return data;
}
async function getJson(path) {
  let res;
  try { res = await fetch(path); } catch (e) { return { ok: false, code: 'NETWORK', message: '네트워크에 연결하지 못했어요.' }; }
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  if (!data || typeof data !== 'object') data = { ok: false, code: 'HTTP_' + res.status, message: '서버 응답을 읽을 수 없어요.' };
  data._status = res.status;
  return data;
}

async function fetchDeepReport(rawInput, name) {
  const data = await postJson('/api/report', { birth: birthPayload(rawInput), name: name || '' });
  if (data.ok && data.report) {
    if (data.mode === 'paid_toss' && !PAY_MODE_ACTIVE) { /* 서버가 유료 모드라면 UI도 맞춤 */ }
    return data;
  }
  return data;
}
function birthPayload(raw) {
  return {
    cal: raw.cal, y: raw.y, m: raw.m, d: raw.d, leap: !!raw.leap,
    hour: raw.hour, minute: raw.minute, longCorr: !!raw.longCorr, jasi: raw.jasi
  };
}

/* ---------- 결과 렌더 ---------- */
function renderResultAll() {
  const r = state.report || state.summary;
  if (!r) return;
  if (state.topic !== 'newyear' && state.topicResult) {
    const c = ctxNow();
    $('#resultTop').innerHTML = state.topic === 'compat'
      ? R.compatResultHTML(state.topicResult, state.summary, state.partnerSummary, c)
      : R.topicResultHTML(state.topicResult, state.summary, c);
    $('#resultFree').innerHTML = '<div class="card"><div class="kicker">내 사주 글자</div>' + R.sajuTableHTML(state.summary) + '</div>';
    $('#resultLocked').innerHTML = '';
    $('#resultDeep').innerHTML = R.topicCrossHTML(state.topic);
    $('#resultShare').innerHTML = '';
    $('#resultFootnote').innerHTML = R.footHTML(state.summary);
    animateRing();
    updateSticky();
    return;
  }
  const c = ctxNow();
  $('#resultTop').innerHTML = R.topHTML(r, c);
  $('#resultFree').innerHTML = R.freeHTML(r, c);

  if (PAY_MODE_ACTIVE && !state.unlocked) {
    $('#resultLocked').innerHTML = R.lockedHTML(r);
    $('#resultDeep').innerHTML = '';
  } else if (state.report) {
    $('#resultLocked').innerHTML = '';
    $('#resultDeep').innerHTML = R.deepHTML(state.report, c);
  } else {
    $('#resultLocked').innerHTML = '';
    const err = state.deepError || '심층 리포트를 불러오지 못했어요.';
    $('#resultDeep').innerHTML = '<div class="card" style="margin-top:22px"><div class="kicker">심층 리포트</div><p>' + R.esc(err) + '</p><button class="btn dark sm" style="margin-top:12px" data-action="retryDeep">다시 불러오기</button></div>';
  }
  $('#resultShare').innerHTML = R.shareSectionHTML(r, c);
  $('#resultFootnote').innerHTML = R.footHTML(r);
  animateRing();
  ensureAdFitScripts(true);
  updateSticky();
}

function animateRing() {
  const arc = document.getElementById('scoreArc');
  if (!arc) return;
  requestAnimationFrame(function () { requestAnimationFrame(function () { arc.style.setProperty('stroke-dashoffset', arc.getAttribute('data-final')); }); });
}

/* ---------- sticky CTA ---------- */
function updateSticky() {
  const bar = $('#stickyCta');
  const onResult = $('#screen-result').classList.contains('active');
  const isPaid = PAY_MODE_ACTIVE;
  const actions = $('#stickyActions');
  const label = $('#stickyL');
  if (!bar || !actions || !label) return;

  if (!onResult || state.topic !== 'newyear') { bar.classList.remove('show'); return; }

  const setIfChanged = (el, key, html) => {
    if (el.dataset.k === key) return;
    el.dataset.k = key; el.innerHTML = html;
  };
  if (!isPaid) {
    /* free_viral: 바이럴 공유 CTA */
    bar.classList.add('viral');
    const r = state.report || state.summary;
    setIfChanged(label, 'free-' + (r ? r.score + r.typeKey : ''), '<b>내 개운 카드 저장·공유하기</b><span>' + (r ? '개운력 ' + r.score + '점 · ' + R.esc(r.type.name) : '') + '</span>');
    setIfChanged(actions, 'free',
      '<button class="btn" data-action="share">🎴 카드 공유</button>' +
      '<button class="btn ghost" data-action="reset">친구·가족 보기</button>');
    bar.classList.toggle('show', window.scrollY > 280);
  } else if (!state.unlocked) {
    bar.classList.remove('viral');
    setIfChanged(label, 'paid-locked', '<b>심층 리포트 · 월별 캘린더 + 행운의 날</b><span>1회 결제 · 1년 열람 · 자동결제 없음</span>');
    setIfChanged(actions, 'paid-locked', '<button class="btn" data-action="unlock">₩4,900 열기</button>');
    bar.classList.add('show');
  } else {
    bar.classList.remove('viral');
    bar.classList.remove('show');
  }
}

/* ---------- 폼 제출 ---------- */
function startLoadingSteps() {
  const steps = $$('#loadSteps li');
  steps.forEach(li => li.classList.remove('on'));
  [0, 300, 600, 900].forEach((t, i) => setTimeout(() => { if (steps[i]) steps[i].classList.add('on'); }, t));
}

async function submitForm() {
  const err = $('#formErr');
  err.textContent = '';
  const raw = readForm();
  if (!raw.y || !raw.m || !raw.d) { err.textContent = '생년월일을 모두 선택해 주세요.'; return; }
  if (raw.hour === null && $('#inHour').value !== '') { err.textContent = '태어난 시간을 다시 선택해 주세요.'; return; }

  let chart, free;
  try {
    chart = buildChart(raw);
    free = analyzeFree(chart, raw.name);
  } catch (e) {
    err.textContent = e instanceof ManseryeokError ? e.message : '생년월일을 확인해 주세요.';
    return;
  }

  if (state.topic === 'compat') {
    const partner = readPartner();
    if (!partner.y || !partner.m || !partner.d) { err.textContent = '상대 생년월일을 모두 선택해 주세요.'; return; }
    try {
      const pChart = buildChart(partner);
      const pFree = analyzeFree(pChart, partner.name);
      state.partnerSummary = buildLocalSummary(pChart, pFree, partner.name);
      state.topicResult = analyzeCompat(chart, free, pChart, pFree);
    } catch (e) {
      err.textContent = e instanceof ManseryeokError ? e.message : '상대 생년월일을 확인해 주세요.';
      return;
    }
  } else if (state.topic !== 'newyear') {
    state.topicResult = analyzeTopic(chart, free, state.topic);
    state.partnerSummary = null;
  } else {
    state.topicResult = null;
    state.partnerSummary = null;
  }

  state.rawInput = raw;
  state.chart = chart;
  state.free = free;
  state.name = raw.name;
  state.summary = buildLocalSummary(chart, free, raw.name);
  state.report = null;
  state.deepError = null;
  state.unlocked = !PAY_MODE_ACTIVE;
  state._startedAt = Date.now();

  showScreen('loading');
  startLoadingSteps();
  track('result_request', { cal: raw.cal, long_corr: !!raw.longCorr, jasi: raw.jasi, topic: state.topic });

  let serverModeSeen = null;
  if (!PAY_MODE_ACTIVE && state.topic === 'newyear') {
    const data = await fetchDeepReport(raw, raw.name);
    if (data.ok && data.report) {
      state.report = data.report;
      state.unlocked = true;
      serverModeSeen = data.mode || null;
    } else if (data.code === 'PAYMENT_REQUIRED' || data._status === 402) {
      /* config는 무료인데 서버가 유료 모드 → 유료 UI로 전환 */
      PAY_MODE_ACTIVE = true; MODE = 'paid_toss'; ctx.mode = 'paid_toss';
      state.unlocked = false;
      renderModeBlocks();
    } else {
      state.deepError = data.message || null;
    }
  }

  const remain = Math.max(0, 1350 - (Date.now() - state._startedAt));
  setTimeout(() => {
    renderResultAll();
    showScreen('result');
    if (state.report) track('result_view', { type: state.report.typeKey, score: state.report.score, mode: 'free_viral' });
    else track('result_view', { type: state.free.typeKey, score: state.free.score, mode: 'paid_toss' });
  }, remain);
}

async function retryDeep() {
  if (!state.rawInput) return;
  state.deepError = null;
  toast('심층 리포트를 다시 불러오는 중…');
  const data = await fetchDeepReport(state.rawInput, state.name);
  if (data.ok && data.report) { state.report = data.report; state.unlocked = true; renderResultAll(); toast('심층 리포트를 열었어요'); }
  else { state.deepError = data.message || '아직 불러오지 못했어요.'; renderResultAll(); }
}

/* ---------- 공유 ---------- */
function currentShareUrl() {
  let base = CFG.SITE_URL;
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') base = location.origin;
  const r = state.report || state.summary;
  return buildShareUrl(base, r ? r.typeKey : '');
}
function shareTextNow() {
  const r = state.report || state.summary;
  return buildShareText(r, currentShareUrl());
}
function openShare() {
  const r = state.report || state.summary;
  if (!r) return;
  drawShareCard($('#shareCanvas'), r, { siteUrl: CFG.SITE_URL });
  openModal('shareModal');
  track('share_open', { type: r.typeKey });
}
function copyText(t, okMsg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(t).then(() => toast(okMsg || '복사했어요')).catch(() => fallbackCopy(t));
  } else fallbackCopy(t);
}
function fallbackCopy(t) {
  const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); toast('복사했어요'); } catch (e) { toast('복사에 실패했어요 — 길게 눌러 복사해 주세요'); }
  ta.remove();
}
function downloadCard() {
  const cv = $('#shareCanvas');
  if (!cv || !cv.toBlob) { toast('이 브라우저에서는 이미지 저장을 지원하지 않아요'); return; }
  cv.toBlob(function (blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = '2027-개운력-' + (state.name || '나') + '.png';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('카드 이미지를 저장했어요');
    track('share_download', { type: (state.report || state.summary).typeKey });
  }, 'image/png');
}
async function nativeShare() {
  const text = shareTextNow(); const url = currentShareUrl();
  try {
    if (navigator.share) { await navigator.share({ title: '2027 정미년 내 개운력', text: text, url: url }); track('share_native', {}); }
    else { copyText(text); }
  } catch (e) { /* 사용자가 공유 취소 */ }
}

/* ---------- 유료 모드: 결제 ---------- */
let tossSdkPromise = null;
function loadTossSdk() {
  if (window.TossPayments) return Promise.resolve(window.TossPayments);
  if (!tossSdkPromise) {
    tossSdkPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://js.tosspayments.com/v2/standard';
      s.async = true;
      s.onload = () => window.TossPayments ? resolve(window.TossPayments) : reject(new Error('TossPayments SDK를 사용할 수 없어요.'));
      s.onerror = () => reject(new Error('TossPayments SDK를 불러오지 못했어요.'));
      document.head.appendChild(s);
    });
  }
  return tossSdkPromise;
}
function payBodyHTML() {
  return '<div class="pay-item"><div><div class="p-nm">2027 심층 리포트 이용권</div><div class="p-sub">1회 결제 · 1년 열람 · 자동결제 없음</div></div><div class="p-pr">₩4,900</div></div>' +
    '<ul class="unlock-list" style="margin-top:12px"><li>2027 월별 12개월 운세</li><li>개운일 5일 · 쉬어갈 날 3일</li><li>기운이 통하는 띠 · 조심할 띠</li><li>개운 루틴 TOP 3 + 3일 챌린지</li><li>2027 개운 아이템 추천</li></ul>' +
    '<div class="pay-methods">' +
      '<label class="pm on"><input type="radio" name="pm" value="card" checked>신용·체크카드</label>' +
      '<label class="pm"><input type="radio" name="pm" value="kakao">카카오페이</label>' +
      '<label class="pm"><input type="radio" name="pm" value="tosspay">토스페이</label>' +
    '</div>' +
    '<label class="consent"><input type="checkbox" id="payConsent"><span>(필수) 이용약관 및 결제·환불정책에 동의합니다. 디지털 콘텐츠는 열람을 시작하면 청약철회가 제한됩니다.</span></label>' +
    '<div class="err" id="payErr"></div>' +
    '<button class="btn" data-action="paygo">₩4,900 결제하고 전체 리포트 열기</button>' +
    '<div class="demo-flag">결제는 토스페이먼츠 결제창에서 안전하게 진행돼요. 1회 결제·자동결제 없음.<br>결제 후 8자리 이용권 코드로 1년 동안 다시 열람할 수 있어요.</div>';
}
function openPay() {
  if (!(state.report || state.summary)) return;
  $('#payBody').innerHTML = payBodyHTML();
  openModal('payModal');
  track('begin_checkout', { value: PRICE_KRW, currency: 'KRW' });
}
function payError(msg) {
  const el = $('#payErr'); if (el) el.textContent = msg || '결제에 실패했어요. 다시 시도해 주세요.';
  const box = $('#payModal .sheet');
  if (box) { box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); }
}
function payBusy(title, sub) {
  $('#payBody').innerHTML = '<div class="pay-busy"><div class="ring"></div><h4 style="font-family:var(--serif); font-size:19px; margin:0 0 6px">' + R.esc(title) + '</h4><p style="font-size:12px; color:var(--dim)">' + R.esc(sub || '') + '</p></div>';
}
function payBusyFail(msg) {
  $('#payBody').innerHTML = '<div class="pay-done"><div class="ok">⚠️</div><h4>결제를 완료하지 못했어요</h4><p>' + R.esc(msg || '') + '</p><button class="btn" data-action="payretry" style="margin-top:16px">다시 시도하기</button></div>';
}

async function startPay() {
  const consent = $('#payConsent');
  if (!consent || !consent.checked) { payError('결제 전 약관 동의에 체크해 주세요.'); return; }
  const raw = state.rawInput;
  if (!raw) return;
  payBusy('주문을 준비하는 중…', '잠시만 기다려 주세요.');
  const order = await postJson('/api/orders', {});
  if (!order.ok) { payBusyFail(order.message || '주문을 만들지 못했어요.'); return; }
  const pending = { orderId: order.orderId, amount: order.amount, orderToken: order.orderToken, birth: birthPayload(raw), name: state.name, method: state.payMethod };
  storeJson('session', 'gaeun:pending', pending);

  if (CFG.TOSS_CLIENT_KEY && CFG.TOSS_CLIENT_KEY !== 'demo') {
    try {
      const TossPayments = await loadTossSdk();
      const tp = TossPayments(CFG.TOSS_CLIENT_KEY);
      const method = state.payMethod === 'kakao' ? 'KAKAOPAY' : state.payMethod === 'tosspay' ? 'TOSSPAY' : 'CARD';
      payBusy('결제창을 여는 중…', '토스페이먼츠 결제창으로 이동합니다.');
      await tp.requestPayment({
        method: method,
        amount: { currency: 'KRW', value: order.amount },
        orderId: order.orderId,
        orderName: order.orderName || '개운일력 2027 심층 리포트',
        successUrl: location.origin + '/?pay=success',
        failUrl: location.origin + '/?pay=fail',
        customerName: state.name || undefined
      });
      /* requestPayment는 결제창으로 리다이렉트하며, 성공/실패 시 successUrl·failUrl로 돌아옵니다 */
    } catch (e) {
      payBusyFail((e && e.message) || '결제창을 열지 못했어요.');
    }
    return;
  }

  /* 데모 키(demo): 서버 데모 승인으로 종단 테스트 */
  payBusy('결제 승인 요청 중…', '데모 키로 결제 흐름을 확인하고 있어요.');
  const conf = await postJson('/api/confirm', {
    orderId: order.orderId, amount: order.amount, orderToken: order.orderToken,
    birth: pending.birth, name: state.name
  });
  if (!conf.ok) { payBusyFail(conf.message || '결제 승인에 실패했어요.'); return; }
  finishPayment(conf, pending);
}

function finishPayment(conf, pending) {
  state.report = conf.report;
  state.unlocked = true;
  state.accessCode = conf.accessCode;
  if (pending && pending.birth) {
    try {
      const chart = buildChart(pending.birth);
      state.rawInput = pending.birth;
      state.chart = chart;
      state.free = analyzeFree(chart, pending.name || '');
      state.summary = buildLocalSummary(chart, state.free, pending.name || '');
      state.name = pending.name || '';
    } catch (e) { /* report already carries everything for display */ }
  }
  storeJson('local', 'gaeun:entitlement', {
    token: conf.token, accessCode: conf.accessCode, birth: pending ? pending.birth : null, name: state.name, orderId: conf.orderId, savedAt: Date.now()
  });
  storeJson('session', 'gaeun:pending', null);
  renderResultAll();
  $('#payBody').innerHTML = '<div class="pay-done"><div class="ok">✅</div><h4>' + (conf.demo ? '결제 완료 (데모)' : '결제 완료') + '</h4>' +
    '<p>' + (state.name ? R.esc(state.name) + '님의 ' : '') + '심층 리포트가 열렸어요.<br>이용권 코드 <b style="color:var(--gold2); letter-spacing:.12em">' + R.esc(conf.accessCode) + '</b> — 1년 동안 다시 열람할 수 있어요.</p>' +
    '<button class="btn" data-action="paydone" style="margin-top:16px">열린 심층 리포트 보기</button></div>';
  track('purchase', { value: conf.amount, currency: 'KRW', demo: !!conf.demo });
}

async function handlePaymentRedirect() {
  const url = new URL(location.href);
  const payFlag = url.searchParams.get('pay');
  const pending = readJsonStore('session', 'gaeun:pending');
  if (payFlag === 'fail') {
    const msg = url.searchParams.get('message') || '결제가 취소되었거나 실패했어요.';
    history.replaceState({}, '', '/');
    toast(msg);
    return false;
  }
  const paymentKey = url.searchParams.get('paymentKey');
  const orderId = url.searchParams.get('orderId');
  const amount = Number(url.searchParams.get('amount') || 0);
  if (!paymentKey || !orderId) return false;

  showScreen('loading');
  startLoadingSteps();
  let conf;
  if (pending && pending.birth) {
    conf = await postJson('/api/confirm', {
      paymentKey, orderId, amount,
      orderToken: pending.orderToken, birth: pending.birth, name: pending.name || ''
    });
  } else {
    conf = { ok: false, message: '결제 정보를 확인할 수 없어요. 같은 브라우저에서 다시 시도해 주세요.' };
  }
  history.replaceState({}, '', '/');
  if (conf.ok && conf.report) {
    finishPayment(conf, pending);
    renderResultAll();
    showScreen('result');
    closeModal('payModal');
    setTimeout(() => { const d = document.getElementById('deepTop'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
    return true;
  }
  toast(conf.message || '결제 승인을 확인하지 못했어요.');
  showScreen('landing');
  return false;
}

/* ---------- 유료 모드: 재열람 ---------- */
function restoreFromReport(report) {
  state.report = report;
  state.unlocked = true;
  state.name = report.name || '';
  state.rawInput = Object.assign({}, report.input, { name: state.name });
  try {
    state.chart = buildChart(state.rawInput);
    state.free = analyzeFree(state.chart, state.name);
    state.summary = buildLocalSummary(state.chart, state.free, state.name);
  } catch (e) { /* report already carries everything for display */ }
  renderResultAll();
  showScreen('result');
}
async function resumeFromEntitlement() {
  const ent = readJsonStore('local', 'gaeun:entitlement');
  if (!ent || !ent.token) { toast('저장된 이용권이 없어요'); return; }
  showScreen('loading'); startLoadingSteps();
  const data = await getJson('/api/report?token=' + encodeURIComponent(ent.token));
  if (data.ok && data.report) { restoreFromReport(data.report); toast('이용권으로 리포트를 열었어요'); }
  else { toast(data.message || '이용권을 확인하지 못했어요'); showScreen('landing'); }
}
function openCodeModal() {
  $('#codeBody').innerHTML =
    '<p style="font-size:12.5px; color:var(--dim); margin:0 0 10px">결제 때 받은 8자리 이용권 코드를 입력하면 심층 리포트를 다시 열 수 있어요.</p>' +
    '<input class="input" id="codeInput" type="text" maxlength="12" placeholder="예: YEC8 8KP1" autocomplete="off" style="text-transform:uppercase; letter-spacing:.14em; text-align:center; font-weight:800">' +
    '<div class="err" id="codeErr"></div>' +
    '<button class="btn" data-action="codego">이용권 코드로 열기</button>';
  openModal('codeModal');
}
async function submitCode() {
  const code = ($('#codeInput').value || '').trim();
  if (!code) { $('#codeErr').textContent = '이용권 코드를 입력해 주세요.'; return; }
  $('#codeBody').innerHTML = '<div class="pay-busy"><div class="ring"></div><h4 style="font-family:var(--serif); font-size:19px; margin:0 0 6px">이용권 확인 중…</h4></div>';
  const data = await getJson('/api/report?code=' + encodeURIComponent(code));
  if (data.ok && data.report) {
    closeModal('codeModal');
    restoreFromReport(data.report);
    toast('이전에 보신 리포트를 열었어요');
  } else {
    openCodeModal();
    $('#codeErr').textContent = data.message || '이용권 코드를 확인할 수 없어요.';
  }
}

/* ---------- 안내 문서 ---------- */
function docs() {
  const isPaid = PAY_MODE_ACTIVE;
  return {
    terms: { title: '이용약관', body:
      '<p><b>제1조(목적)</b> 이 약관은 개운일력(이하 “서비스”)이 제공하는 2027 신년운세 콘텐츠 및 심층 리포트의 이용 조건을 정합니다.</p>' +
      '<p><b>제2조(콘텐츠의 성격)</b> 서비스의 운세 결과는 전통 명리학 계산 규칙에 따른 재미·참고용 콘텐츠이며, 미래를 보장하지 않습니다. 의료·투자·법률 등 전문적 판단의 근거로 사용할 수 없습니다.</p>' +
      (isPaid
        ? '<p><b>제3조(유료 콘텐츠)</b> 심층 리포트는 1회 결제(₩4,900, 부가세 포함) 상품이며 결제일부터 1년간 열람할 수 있습니다. 자동결제·정기구독이 없습니다.</p><p><b>제4조(청약철회)</b> 디지털 콘텐츠 특성상 열람을 시작한 후에는 청약철회가 제한됩니다. 콘텐츠가 표시와 다르거나 오류가 있는 경우 전액 환불합니다.</p>'
        : '<p><b>제3조(무료 이용)</b> 서비스는 2027 시즌 기간 동안 모든 운세 콘텐츠를 무료로 제공합니다. 무료 기간에는 결제가 발생하지 않습니다.</p><p><b>제4조(광고·제휴)</b> 서비스는 카카오 애드핏 광고와 쿠팡 파트너스 제휴 링크를 포함할 수 있으며, 이에 따른 수수료를 제공받을 수 있습니다.</p>') +
      '<p><b>제5조(면책)</b> 서비스는 운세 결과로 인한 이용자의 결정과 그 결과에 책임을 지지 않습니다.</p>' },
    privacy: { title: '개인정보처리방침', body:
      '<p><b>1. 수집·이용</b> 이름·생년월일·출생시간은 <b>운세 계산과 심층 리포트 생성</b>을 위해서만 사용합니다. 무료 모드에서는 계산 후 서버에 저장하지 않으며, 회원가입이 없습니다.</p>' +
      (isPaid ? '<p><b>2. 결제·이용권</b> 유료 결제 시 결제대행사(토스페이먼츠)가 카드 정보를 처리합니다. 서비스는 주문번호, 결제일시, 8자리 이용권 코드(출생 정보 포함)를 1년간 보관하며, 결제 기록은 전자상거래법에 따라 보관합니다.</p>' : '<p><b>2. 결제</b> 현재 무료 공개 모드에서는 결제 정보를 수집하지 않습니다.</p>') +
      '<p><b>3. 쿠키·분석</b> 방문 통계(Google Analytics 4)와 광고(카카오 애드핏)가 활성화된 경우 쿠키가 사용될 수 있습니다.</p>' +
      '<p><b>4. 이용자의 권리</b> 언제든지 개인정보 열람·정정·삭제·처리정지를 요청할 수 있습니다.</p>' },
    refund: { title: '결제·환불정책', body:
      (isPaid
        ? '<p>· 상품명: 2027 심층 리포트 이용권 (1회 결제, 1년 열람)</p><p>· 가격: ₩4,900 (부가세 포함, 출시 기념가 · 정가 ₩9,900)</p><p>· 결제 수단: 신용·체크카드, 카카오페이, 토스페이 (토스페이먼츠)</p><p>· 청약철회: 디지털 콘텐츠는 열람을 시작한 경우 청약철회가 제한됩니다. 결제 후 콘텐츠를 열람하지 않았다면 결제일로부터 7일 이내 청약철회를 요청할 수 있습니다.</p><p>· 환불: 중복 결제, 콘텐츠 오류·미제공의 경우 전액 환불합니다. 문의 후 3영업일 이내 처리합니다.</p>'
        : '<p>현재는 2027 시즌 전면 무료 기간으로 <b>결제·환불 대상이 없습니다.</b></p><p>운영을 위해 카카오 애드핏 광고와 쿠팡 파트너스 제휴 링크가 포함되며, 제휴 링크를 통한 구매 시 서비스가 일정액의 수수료를 받을 수 있습니다(구매 가격에는 영향 없음).</p>') },
    about: { title: '계산 방식 안내', body:
      '<p>1. 생년월일(·시간)로 연주·월주·일주·시주를 계산합니다. 연주와 월주의 경계는 1940~2027년 <b>12절(소한~대설)의 절입 시각(KST)</b>을 천문 계산 데이터로 판정합니다(예: 2027 입춘 2월 4일 10:46).</p>' +
      '<p>2. <b>음력·윤달</b>은 한국천문연구원(KARI) 음력 기준으로 양력 변환합니다(2012 윤3월, 2017 윤5월, 2025 윤6월 등 한국 음력 기준).</p>' +
      '<p>3. <b>서울 경도 보정(−30분)</b> 옵션을 켜면 동경 135° 기준 시계 시각을 서울(동경 127.5°) 태양시에 맞춰 30분 앞당겨 시진·절입 경계를 판정합니다. 예를 들어 보정을 켜면 23:00~23:30 출생은 해시(亥時), 23:30 이후는 자시(子時)가 됩니다.</p>' +
      '<p>4. <b>자시 기준</b>은 ‘23:00부터 다음 날(조자시설, 기본)’과 ‘자정 00:00부터 다음 날(야자시설)’ 중 선택할 수 있습니다.</p>' +
      '<p>5. 일간(일주의 천간)을 기준으로 2027 정미년의 천간 丁과 지지 未(본기 己)의 십성을 구하고, 합·충·형·파·해와 오행 분포(부족 오행)를 점수·유형·개운 루틴에 반영합니다.</p>' +
      '<p>6. 2027년 12개월의 월건과 365일 일진을 계산해 월별 점수·개운일 5일·쉬어갈 날 3일을 산출합니다.</p>' +
      '<p style="color:var(--dim2)">※ 운세는 재미와 참고를 위한 콘텐츠입니다. 절입 시각은 분 단위로 반올림해 사용합니다.</p>' }
  };
}
function openDoc(key) {
  const d = docs()[key]; if (!d) return;
  $('#docTitle').textContent = d.title; $('#docBody').innerHTML = d.body; openModal('docModal');
}

/* ---------- 이벤트 바인딩 ---------- */
function bind() {
  $('#brandBtn').addEventListener('click', function (ev) {
    ev.preventDefault();
    if (state.report || state.summary) showScreen('result'); else showScreen('landing');
  });
  $('#heroStart').addEventListener('click', () => selectTopic('newyear'));
  $('#heroStart2').addEventListener('click', () => selectTopic('newyear'));
  $('#backLanding').addEventListener('click', () => showScreen('landing'));
  $('#calSolar').addEventListener('click', () => setCalendar('solar'));
  $('#calLunar').addEventListener('click', () => setCalendar('lunar'));
  ['#inYear', '#inMonth'].forEach(sel => $(sel).addEventListener('change', refreshDayOptions));
  $('#inLeap').addEventListener('change', refreshDayOptions);
  $('#inHour').addEventListener('change', function () {
    $('#inMinute').disabled = $('#inHour').value === '';
    if ($('#inHour').value === '') $('#inMinute').value = '0';
  });
  $$('input[name="jasi"]').forEach(r => r.addEventListener('change', function () {
    $$('.opt-radio').forEach(l => l.classList.toggle('on', !!l.querySelector('input').checked));
  }));
  $('#goResult').addEventListener('click', submitForm);
  $('#fillSample').addEventListener('click', function () {
    setCalendar('solar');
    $('#inName').value = '미리보기'; $('#inYear').value = '1995'; $('#inMonth').value = '3'; refreshDayOptions(); $('#inDay').value = '14';
    $('#inHour').value = '8'; $('#inMinute').disabled = false; $('#inMinute').value = '0';
    $('#inLongCorr').checked = false;
    const r23 = document.querySelector('input[name="jasi"][value="23"]'); if (r23) { r23.checked = true; r23.dispatchEvent(new Event('change')); }
    $('#formErr').textContent = '';
    toast('예시 정보를 채웠어요. “계산하기”를 눌러 보세요');
  });
  $('#btnDownload').addEventListener('click', downloadCard);
  $('#btnShare').addEventListener('click', nativeShare);
  $('#btnCopyShare').addEventListener('click', function () { copyText(shareTextNow()); track('share_copy', {}); });

  document.addEventListener('click', function (ev) {
    const topicBtn = ev.target.closest('[data-topic]:not([data-action])');
    if (topicBtn) { selectTopic(topicBtn.dataset.topic); return; }
    const t = ev.target.closest('[data-action],[data-close],[data-open]');
    if (!t) return;
    if (t.dataset.close) { closeModal(t.dataset.close); ev.preventDefault(); return; }
    if (t.dataset.open) { openDoc(t.dataset.open); ev.preventDefault(); return; }
    const a = t.dataset.action;
    if (a === 'share') { ev.preventDefault(); openShare(); }
    else if (a === 'reset') { resetForNewPerson(); }
    else if (a === 'unlock') { openPay(); }
    else if (a === 'paygo') { startPay(); }
    else if (a === 'payretry') { $('#payBody').innerHTML = payBodyHTML(); }
    else if (a === 'paydone') {
      closeModal('payModal');
      const d = document.getElementById('deepTop'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    else if (a === 'retryDeep') { retryDeep(); }
    else if (a === 'aff') { track('click_item', { type: (state.report || state.summary || {}).typeKey }); }
    else if (a === 'openCode') { openCodeModal(); }
    else if (a === 'codego') { submitCode(); }
    else if (a === 'resume') { resumeFromEntitlement(); }
    else if (a === 'interest') {
      const topic = t.dataset.topic || state.topic;
      track('detail_interest', { topic: topic, price: R.topicPrice(topic, ctxNow()) });
      const saved = readJsonStore('local', 'gaeun:interest') || {};
      saved[topic] = (saved[topic] || 0) + 1;
      storeJson('local', 'gaeun:interest', saved);
      t.disabled = true;
      t.textContent = '알려드릴게요 ✓ 관심 등록 완료';
      toast('상세 리포트가 열리면 알려드릴게요');
    }
  });

  document.addEventListener('change', function (ev) {
    if (ev.target.name === 'pm') {
      state.payMethod = ev.target.value;
      $$('.pm').forEach(l => l.classList.toggle('on', l.querySelector('input').checked));
    }
    if (ev.target.matches('[data-chk]')) {
      const lb = ev.target.closest('.chk'); if (lb) lb.classList.toggle('done', ev.target.checked);
      const cbs = $$('[data-chk]'); const done = cbs.filter(c => c.checked).length;
      const el = document.getElementById('chalCount'); if (el) el.textContent = done + ' / ' + cbs.length;
    }
  });
  $$('.modal').forEach(m => m.addEventListener('click', ev => { if (ev.target === m) closeModal(m.id); }));
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') $$('.modal.open').forEach(m => closeModal(m.id)); });
  window.addEventListener('scroll', updateSticky, { passive: true });
}

function resetForNewPerson() {
  closeModal('shareModal');
  state.rawInput = null; state.chart = null; state.free = null; state.summary = null; state.report = null; state.deepError = null;
  state.name = '';
  if (PAY_MODE_ACTIVE) state.unlocked = false;
  $('#inName').value = '';
  $('#formErr').textContent = '';
  showScreen('form');
}

/* ---------- 유료 모드: 이어서 보기 배너 ---------- */
function renderResumeBanner() {
  const ent = readJsonStore('local', 'gaeun:entitlement');
  if (!ent || !ent.token) return;
  const landing = $('#screen-landing');
  if (!landing || landing.querySelector('.resume-card')) return;
  const div = document.createElement('div');
  div.className = 'card gold resume-card';
  div.style.marginTop = '8px';
  div.innerHTML = '<div class="kicker">이전에 보신 리포트가 있어요</div>' +
    '<p style="font-size:12.5px">이용권 코드 <b style="color:var(--gold2); letter-spacing:.1em">' + R.esc(ent.accessCode || '') + '</b>' +
    (ent.name ? ' · ' + R.esc(ent.name) + '님' : '') + ' — 1년 동안 다시 볼 수 있어요.</p>' +
    '<div class="share-btns" style="grid-template-columns:1fr 1fr">' +
    '<button class="btn sm" style="width:100%" data-action="resume">이어서 보기</button>' +
    '<button class="btn ghost sm" style="width:100%" data-action="openCode">코드로 열기</button></div>';
  landing.insertBefore(div, landing.firstChild);
}

/* ---------- 부팅 ---------- */
function init() {
  try { state.ref = new URL(location.href).searchParams.get('ref'); } catch (e) { state.ref = null; }
  initAnalytics();
  renderModeBlocks();
  fillHeroSample();
  populateForm();
  bind();
  if (PAY_MODE_ACTIVE) renderResumeBanner();
  if (state.ref) track('ref_visit', { ref: state.ref });

  if (PAY_MODE_ACTIVE) {
    handlePaymentRedirect().then(handled => {
      if (!handled) { /* 일반 방문 */ }
    });
  }
}

init();
