/* =========================================================================
   개운일력 · 결과 HTML 렌더러 (순수 함수 — 브라우저 · Node 테스트 공용)
   ========================================================================= */
import {
  STEMS, STEM_H, BRANCHES, BRANCH_H, ELEM_NAMES, ELEM_H, ELEM_COLORS, ELEM_EMOJI,
  STEM_ELEM, BRANCH_ELEM, BRANCH_HIDDEN_STEM, ZODIAC, Y2027
} from './constants.js';
import { tenGod } from './manseryeok.js';
import { TG_DESC } from './content.js';
import { TOPICS, topicByKey } from './topics.js';

export function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function pad2(n) { return n < 10 ? '0' + n : '' + n; }

/* ---------- 광고 슬롯 ---------- */
export function adSlotHTML(key, label, ctx) {
  const ids = (ctx && ctx.adfitUnitIds) || {};
  const unit = ids[key];
  if (unit && String(unit).trim()) {
    return '<div class="ad-slot live" data-ad="' + esc(key) + '"><ins class="kakao_ad_area" style="display:none;" data-ad-unit="' + esc(unit) + '" data-ad-width="320" data-ad-height="100"></ins></div>';
  }
  return '<div class="ad-slot" data-ad="' + esc(key) + '"><span class="ad-k">AD</span><b>' + esc(label || '광고 영역') + '</b></div>';
}

/* ---------- 점수 링 ---------- */
export function ringSVG(score) {
  const C = 2 * Math.PI * 46;
  const off = C * (1 - score / 100);
  return '<div class="ring-wrap"><svg viewBox="0 0 108 108" aria-hidden="true">' +
    '<defs><linearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe09a"/><stop offset="1" stop-color="#d9963a"/></linearGradient></defs>' +
    '<circle cx="54" cy="54" r="46" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="9"/>' +
    '<circle id="scoreArc" cx="54" cy="54" r="46" fill="none" stroke="url(#goldGrad)" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + C.toFixed(1) + '" data-final="' + off.toFixed(1) + '" style="transition:stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1)"/>' +
    '</svg><div class="ring-num"><b>' + score + '</b><span>개운력</span></div></div>';
}

/* ---------- 만세력 표 ---------- */
export function sajuTableHTML(r) {
  const P = r.chart.pillars;
  const cols = P.map(p => ({ label: p.label, s: p.s, b: p.b }));
  cols.push({ label: '2027 세운', s: Y2027.s, b: Y2027.b, future: true });
  const head = '<tr><th></th>' + cols.map(c => '<th>' + esc(c.label) + '</th>').join('') + '</tr>';
  const stemCells = cols.map((c, i) => {
    const tg = (!c.future && i === 2) ? '일간' : tenGod(r.dayStem, c.s);
    return '<td class="' + (c.future ? 'upyear' : '') + '"><span class="han el-' + STEM_ELEM[c.s] + '">' + STEM_H[c.s] + '</span><span class="hg">' + STEMS[c.s] + '(' + ELEM_NAMES[STEM_ELEM[c.s]] + ')</span><span class="tg">' + tg + '</span></td>';
  }).join('');
  const branchCells = cols.map(c => {
    const tg = tenGod(r.dayStem, BRANCH_HIDDEN_STEM[c.b]);
    return '<td class="' + (c.future ? 'upyear' : '') + '"><span class="han el-' + BRANCH_ELEM[c.b] + '">' + BRANCH_H[c.b] + '</span><span class="hg">' + BRANCHES[c.b] + '(' + ELEM_NAMES[BRANCH_ELEM[c.b]] + ')</span><span class="tg">' + tg + '</span></td>';
  }).join('');
  return '<table class="saju-table" aria-label="내 사주 글자와 2027 세운"><thead>' + head + '</thead><tbody>' +
    '<tr><th style="font-size:10px; color:var(--dim2); width:26px">천간</th>' + stemCells + '</tr>' +
    '<tr><th style="font-size:10px; color:var(--dim2); width:26px">지지</th>' + branchCells + '</tr>' +
    '</tbody></table>' +
    '<p style="font-size:11px; margin-top:8px">' + (r.hasTime ? '태어난 시간까지 반영한 8글자예요.' : '태어난 시간을 몰라 연·월·일 6글자로 계산했어요.') + ' 지지의 십성은 지장간 본기 기준입니다.</p>';
}

export function elemBarsHTML(r) {
  const max = Math.max.apply(null, r.counts) || 1;
  return [0, 1, 2, 3, 4].map(e => {
    const c = r.counts[e];
    return '<div class="elrow ' + (e === r.needed ? 'lack' : '') + '" style="color:' + ELEM_COLORS[e] + '">' +
      '<span class="nm">' + ELEM_EMOJI[e] + ' ' + ELEM_NAMES[e] + ' ' + ELEM_H[e] + '</span>' +
      '<span class="bar"><i style="width:' + Math.max(6, c / max * 100) + '%; background:' + ELEM_COLORS[e] + '"></i></span>' +
      '<span class="cnt">' + c + '</span></div>';
  }).join('');
}

/* ---------- 월별 카드 ---------- */
export function monthCardHTML(mc) {
  return '<div class="month ' + (mc.cls || '') + '"><div class="m-top">' +
    '<div><div class="m-m">' + mc.m + '월</div><div class="m-g">' + mc.pillar + '월 · ' + mc.tg + '</div></div>' +
    '<div class="m-sc">' + mc.sc + '</div></div>' +
    '<div class="m-kw">' + esc(mc.band) + ' · ' + esc(mc.kw) + '</div>' +
    '<div class="m-tx">' + esc(mc.text) + '</div>' +
    (mc.note ? '<div class="m-note">' + esc(mc.note) + '</div>' : '') +
    '<div class="m-bar"><i style="width:' + mc.sc + '%"></i></div></div>';
}

export function fmtDayLine(d) {
  return d.label + ' <small>' + d.wdName + '요일 · ' + d.iljin + '</small>';
}
export function dayRowHTML(d, good) {
  return '<div class="day ' + (good ? 'good' : 'caution') + '"><div class="d-date">' + fmtDayLine(d) + '</div><div class="d-why">' + esc(d.whyText) + '</div></div>';
}

/* ---------- 생년월일 표기 ---------- */
export function birthSummary(r) {
  const inp = r.input;
  if (inp.cal === 'lunar') {
    return '음력 ' + inp.y + '.' + pad2(inp.m) + '.' + pad2(inp.d) + (inp.leap ? ' (윤달)' : '') +
      ' → 양력 ' + r.solar.y + '.' + pad2(r.solar.m) + '.' + pad2(r.solar.d) + ' · ' + timeText(r);
  }
  return '양력 ' + r.solar.y + '.' + pad2(r.solar.m) + '.' + pad2(r.solar.d) + ' · ' + timeText(r);
}
export function timeText(r) {
  if (!r.hasTime) return '시간 모름(6글자, 정오 기준)';
  let t = pad2(r.birthHour) + ':' + pad2(r.birthMinute || 0) + '생';
  if (r.corrected) t += '(서울 보정 ' + pad2(r.effective.hh) + ':' + pad2(r.effective.mm) + ')';
  return t;
}

/* ---------- 결과 상단 ---------- */
export function topHTML(r, ctx) {
  const t = r.type, c = r.solar;
  const opts = [];
  if (r.corrected) opts.push('서울 경도 −30분');
  if (r.hasTime && r.input.hour === 23) opts.push(r.jasi === '00' ? '야자시(자정 교체)' : '조자시(23시 교체)');
  const optChips = opts.length ? '<span>' + esc(opts.join(' · ')) + '</span>' : '';
  return '<div class="card gold" style="margin-top:6px">' +
    '<div class="result-head"><div><div class="kicker">2027 丁未 신년운세 리포트</div><h2>' + (r.name ? esc(r.name) + '님의' : '당신의') + ' 2027 개운력</h2>' +
    '<div class="who">' + esc(birthSummary(r)) + '</div></div></div>' +
    '<div class="type-badge">' + ELEM_EMOJI[r.needed] + ' ' + esc(t.name) + ' · ' + t.elName + '(' + t.elHan + ') 보충</div>' +
    '<div class="scorebox">' + ringSVG(r.score) +
    '<div class="score-words"><span class="grade">' + esc(r.grade.label) + ' · ' + esc(r.grade.text) + '</span><div class="line">“' + esc(r.dm.title) + '”</div><div class="sub">' + esc(r.dm.line) + '</div></div></div>' +
    '<div class="hc-tags"><span>행운의 색 · ' + esc(t.color) + '</span><span>숫자 · ' + esc(t.numbers) + '</span><span>방향 · ' + esc(t.direction) + '</span><span>시간 · ' + esc(t.time) + '</span>' + optChips + '</div>' +
    '<div class="hr"></div><p style="font-size:13px">' + esc(t.line) + '</p>' +
    '<button class="btn dark sm" style="width:100%; margin-top:12px" data-action="share">🎴 내 결과 카드 저장·공유하기</button></div>';
}

/* ---------- 무료 영역 ---------- */
export function freeHTML(r, ctx) {
  const t = r.type;
  let html = '';
  html += '<div class="card"><div class="kicker">내 사주 글자 · 2027 세운</div>' + sajuTableHTML(r) + '</div>';
  html += '<div class="card"><div class="kicker">오행 분포</div>' + elemBarsHTML(r) +
    '<p style="margin-top:11px; font-size:12.5px">가장 약한 기운은 <b style="color:' + ELEM_COLORS[r.needed] + '">' + t.elName + '(' + t.elHan + ')</b>, 가장 많은 기운은 <b style="color:' + ELEM_COLORS[r.dominant] + '">' + ELEM_NAMES[r.dominant] + '(' + ELEM_H[r.dominant] + ')</b>이에요. 2027 정미년은 불(火)과 흙(土)이 겹쳐 ' + t.elName + ' 기운을 채워 주면 한 해가 편해집니다.</p></div>';
  html += '<div class="card"><div class="kicker">2027년, 내 일간에게 온 두 글자</div>' +
    '<h3>' + r.dm.name + '(' + r.dm.han + ') 일간 · ' + esc(r.dm.keyword) + '</h3>' +
    '<div class="two-col" style="margin:10px 0 12px">' +
      '<div class="fact"><div class="f-k">천간 · 정(丁)</div><div class="f-v">' + r.tgH + ' <small>' + TG_DESC[r.tgH] + '</small></div></div>' +
      '<div class="fact"><div class="f-k">지지 · 미(未) 본기</div><div class="f-v">' + r.tgE + ' <small>' + TG_DESC[r.tgE] + '</small></div></div>' +
    '</div><p>' + r.dm.desc + '</p></div>';
  html += '<div class="card"><div class="kicker">2027 개운력 4영역</div>' +
    r.cats.map(ct =>
      '<div class="area"><div class="a-nm">' + ct.key + '</div><div class="a-bar"><i style="width:' + ct.sc + '%"></i></div><div class="a-sc">' + ct.sc + '</div><div class="a-line">' + esc(ct.line) + '</div></div>'
    ).join('') + '</div>';
  html += '<div class="card"><div class="kicker">지금 바로 해볼 개운 루틴 · 1</div>' +
    '<div class="routine" style="margin-top:0"><div class="rn">1</div><div><b>' + esc(r.freeRoutine.title) + '</b><p>' + esc(r.freeRoutine.desc) + '</p></div></div>' +
    '<p style="margin-top:10px; font-size:12px">루틴 2·3과 3일 개운 챌린지는 아래 “심층 리포트”에 이어서 나와요.</p></div>';
  html += adSlotHTML('resultMid', '광고 영역 · 320×100', ctx);
  return html;
}

/* ---------- 심층 리포트 (서버가 내려준 데이터로 렌더) ---------- */
export function deepHTML(r, ctx) {
  const t = r.type;
  const deepTitle = ctx && ctx.mode === 'paid_toss'
    ? '심층 리포트 <span class="lock-badge deep-open">열림</span>'
    : '심층 리포트 <span class="lock-badge deep-open">무료 공개</span>';
  let html = '';
  html += '<div id="deepTop" class="deep-divider"><h3 class="sec-title">' + deepTitle + '</h3>' +
    '<p class="sub">' + (r.name ? esc(r.name) + '님의' : '') + ' 2027년 ' + t.elName + '(' + t.elHan + ') 기운으로 보는 12개월 캘린더예요.</p>' +
    '<div class="month-grid">' + r.months.map(monthCardHTML).join('') + '</div>' +
    '<p class="sub" style="margin-top:9px">월별 운세는 절기 기준 월건(2027년 1월은 병오년의 끝, 2월 4일 입춘부터 정미년)과 내 사주와의 합·충, 십성을 계산해 점수화했어요.</p></div>';
  html += '<div class="sec"><h3 class="sec-title">2027 개운일 · 쉬어갈 날</h3>' +
    '<div class="kicker">개운일 5일 — 계약·면접·첫 인연에</div><div class="day-list">' + r.luckyDays.map(d => dayRowHTML(d, true)).join('') + '</div>' +
    '<div class="kicker" style="margin-top:16px">쉬어갈 날 3일 — 큰 지출·다툼은 한 박자</div><div class="day-list">' + r.cautionDays.map(d => dayRowHTML(d, false)).join('') + '</div></div>';
  html += '<div class="sec"><h3 class="sec-title">2027 나와 기운이 통하는 띠</h3><div class="card">' +
    '<div class="kicker">최고의 궁합 띠</div><div class="zz-chips"><span class="zz best">' + esc(r.zodiac.bestName) + ' 띠 (' + BRANCHES[r.zodiac.best] + ')</span></div>' +
    '<div class="kicker" style="margin-top:13px">든든한 동료 띠</div><div class="zz-chips">' + r.zodiac.sameNames.map(n => '<span class="zz">' + esc(n) + ' 띠</span>').join('') + '</div>' +
    '<div class="kicker" style="margin-top:13px">부딪히기 쉬운 띠</div><div class="zz-chips"><span class="zz warn">' + esc(r.zodiac.warnName) + ' 띠 — 의견 차이를 먼저 말로 확인</span></div>' +
    '<p style="margin-top:12px; font-size:12px">내 일지(' + esc(r.zodiac.dayBranchName) + ') 기준으로 육합·삼합·충 관계를 계산했어요. 2027년은 ' + esc(r.zodiac.yearZodiacName) + ' 띠의 해랍니다.</p></div>' +
    (r.zodiac.samjae ? '<div class="card" style="border-color:rgba(240,178,74,.4); background:rgba(240,178,74,.07)"><div class="kicker">삼재 안내</div><p>태어난 해 ' + BRANCHES[r.zodiac.birthBranch] + '(' + esc(r.zodiac.birthName) + ') 띠는 2027 정미년이 <b>삼재의 마지막 해(날삼재)</b>예요. 지난 2년의 변화를 정리하고, 새로 크게 벌이기보다 건강·저축·내실을 다지는 데 쓰면 좋습니다.</p></div>' : '') + '</div>';
  html += '<div class="sec"><h3 class="sec-title">개운 루틴 TOP 3 &amp; 3일 챌린지</h3>' +
    r.routines.map((x, i) => '<div class="routine"><div class="rn">' + (i + 1) + '</div><div><b>' + esc(x.title) + '</b><p>' + esc(x.desc) + '</p></div></div>').join('') +
    '<div class="card" style="margin-top:14px"><div class="kicker">3일 개운 챌린지 · <span id="chalCount">0 / 3</span> 완료</div>' +
    r.challenge.map((c, i) => '<label class="chk"><input type="checkbox" data-chk><span>' + (i + 1) + '일차 — ' + esc(c) + '</span></label>').join('') +
    '<p style="margin-top:10px; font-size:11.5px">체크한 내용은 이 화면에서만 유지돼요.</p></div></div>';
  html += '<div class="sec"><h3 class="sec-title">2027 개운 아이템</h3><p class="sub">' + t.elName + '(' + t.elHan + ') 기운을 곁에 두는, 나의 부족 오행에 맞춘 작은 물건들이에요.</p>' +
    '<div class="aff-grid">' + r.items.map((it, i) => itemHTML(it, r.typeKey, i, ctx)).join('') + '</div>' +
    '<p class="disclosure">이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받을 수 있습니다.</p></div>';
  html += adSlotHTML('resultBottom', '광고 영역 · 320×100', ctx);
  return html;
}

export function itemLink(it, typeKey, idx, ctx) {
  const links = (ctx && ctx.coupangLinks) || {};
  const arr = links[typeKey];
  let url = Array.isArray(arr) ? arr[idx] : (typeof arr === 'string' ? arr : '');
  let isAffiliate = false;
  if (url && String(url).trim()) {
    isAffiliate = true;
  } else {
    url = ((ctx && ctx.coupangSearchBase) || 'https://www.coupang.com/np/search?q=') + encodeURIComponent(it.q || it.nm);
  }
  return { url, isAffiliate };
}
export function itemHTML(it, typeKey, idx, ctx) {
  const { url, isAffiliate } = itemLink(it, typeKey, idx, ctx);
  const attrs = 'href="' + esc(url) + '" target="_blank" rel="' + (isAffiliate ? 'sponsored ' : '') + 'noopener noreferrer" data-action="aff"';
  return '<div class="aff"><span class="a-emo">' + it.emoji + '</span><span class="a-nm">' + esc(it.nm) + '</span><span class="a-pr">' + esc(it.pr) + '</span>' +
    '<a class="a-btn' + (isAffiliate ? '' : ' search') + '" ' + attrs + '>' + (isAffiliate ? '쿠팡에서 보기 →' : '쿠팡에서 찾아보기 →') + '</a></div>';
}

/* ---------- 유료 모드 잠금 미리보기 (paid_toss 전용 — 실제 데이터 없이 흐릿한 윤곽만) ---------- */
export function lockedHTML(r) {
  const skel = [
    { m: 2, pillar: '임인', tg: '·', kw: '새 출발 · 계획', band: '월별 운세', sc: '--', text: '2027년 두 번째 달의 흐름과 행동 가이드', cls: 'hot', note: '' },
    { m: 3, pillar: '계묘', tg: '·', kw: '관계 · 소통', band: '월별 운세', sc: '--', text: '2027년 세 번째 달의 흐름과 행동 가이드', cls: '', note: '' },
    { m: 4, pillar: '갑진', tg: '·', kw: '이동 · 변화', band: '월별 운세', sc: '--', text: '2027년 네 번째 달의 흐름과 행동 가이드', cls: '', note: '' },
    { m: 5, pillar: '을사', tg: '·', kw: '표현 · 도전', band: '월별 운세', sc: '--', text: '2027년 다섯 번째 달의 흐름과 행동 가이드', cls: '', note: '' }
  ];
  return '<div class="card gold" style="padding:0; margin-top:16px; border-radius:20px; overflow:hidden"><div class="locked">' +
    '<div class="blur" aria-hidden="true"><div class="kicker" style="margin-bottom:8px">2027 월별 운세 · 미리보기</div>' +
    '<div class="month-grid">' + skel.map(monthCardHTML).join('') + '</div>' +
    '<div class="kicker" style="margin:12px 0 6px">개운일 · 미리보기</div>' +
    '<div class="day good"><div class="d-date">2027.--.-- <small>· 개운일</small></div><div class="d-why">기운이 잘 통하는 날</div></div>' +
    '<div class="day good"><div class="d-date">2027.--.-- <small>· 개운일</small></div><div class="d-why">인연·계약에 유리한 날</div></div></div>' +
    '<div class="unlock-panel"><div class="up-title">심층 리포트 <span class="lock-badge">🔒 잠김</span></div>' +
    '<div class="up-sub">2027년 열두 달과 정확한 날짜까지 이어서 확인하세요.</div>' +
    '<ul class="unlock-list"><li>2027 월별 12개월 운세 (점수·키워드·행동 가이드)</li><li>개운일 5일 · 쉬어갈 날 3일 (일진 계산)</li><li>기운이 통하는 띠 · 조심할 띠</li><li>개운 루틴 TOP 3 + 3일 개운 챌린지</li><li>2027 개운 아이템 추천</li></ul>' +
    '<div class="price-line"><span class="now">₩4,900</span><span class="was">₩9,900</span><span class="off">출시 기념 50%</span></div>' +
    '<button class="btn" data-action="unlock">전체 리포트 열기</button>' +
    '<div class="btn-note">1회 결제 · 자동결제 없음 · 결제 후 1년 열람</div></div></div></div>';
}

/* ---------- 공유 / 꼬리말 ---------- */
export function shareSectionHTML(r, ctx) {
  return '<div class="sec"><h3 class="sec-title">친구에게 보여주기</h3><div class="card gold">' +
    '<p style="color:var(--ink)"><b>“나는 ' + esc(r.type.name) + ', 2027 개운력 ' + r.score + '점”</b><br>결과 카드를 저장해 카카오톡·인스타에 공유해 보세요. 친구의 결과와 비교해 보는 것도 재미있어요.</p>' +
    '<button class="btn" style="margin-top:14px" data-action="share">🎴 내 개운 카드 저장·공유하기</button>' +
    '<button class="btn ghost" style="margin-top:8px" data-action="reset">친구·가족 사주도 봐주기</button></div></div>';
}
export function footHTML(r) {
  return '<div class="sec" style="margin-top:26px"><div class="card" style="background:rgba(255,255,255,.02)">' +
    '<div class="kicker">이 결과는 이렇게 계산했어요</div>' +
    '<p style="font-size:11.5px; line-height:1.7">생년월일(·시간)로 만세력의 연·월·일·시 네 기둥을 세웠습니다. 연주·월주 경계는 1940~2027년 12절(소한~대설)의 절입 시각(KST)을 천문 계산 데이터로 판정했고, 음력·윤달은 한국천문연구원(KARI) 음력 기준으로 양력 변환했습니다. ‘서울 경도 보정(−30분)’과 ‘자시 기준(23:00/00:00)’은 입력 옵션에 따라 반영됩니다.</p>' +
    '<p style="font-size:11.5px; line-height:1.7; margin-top:8px">운세는 재미와 참고를 위한 콘텐츠이며 미래를 보장하지 않습니다. 의료·투자·법률에 관한 전문 조언이 아닙니다.</p>' +
    '</div></div>';
}

/* ---------- 랜딩 모드별 블록 ---------- */
export function planSectionHTML(mode) {
  if (mode === 'paid_toss') {
    return '<h3 class="sec-title">무료로 보는 것 · 심층 리포트로 여는 것</h3>' +
      '<div class="two-col">' +
      '<div class="plan-col"><h4>무료</h4><ul><li>사주 8글자 표</li><li>2027 개운력 점수</li><li>개운 유형 (5가지)</li><li>오행 분포 · 부족 기운</li><li>4영역 점수 (재물·애정·일·건강)</li><li>개운 루틴 1개</li></ul></div>' +
      '<div class="plan-col paid"><h4>심층 리포트 · ₩4,900</h4><ul><li>2027 월별 12개월 운세</li><li>개운일 5일 · 쉬어갈 날 3일</li><li>기운이 통하는 띠 · 조심할 띠</li><li>개운 루틴 TOP 3 + 3일 챌린지</li><li>개운 아이템 추천</li><li>1회 결제 · 1년 열람</li></ul></div>' +
      '</div>';
  }
  return '<h3 class="sec-title">2027 시즌, 지금은 전부 무료예요</h3>' +
    '<div class="free-banner"><span>🎁</span><span><b>2027 정미년 한정 전면 무료</b> — 회원가입·결제 없이 아래 심층 리포트까지 모두 열려 있어요.</span></div>' +
    '<div class="plan-col paid" style="margin-top:10px"><h4>무료로 여는 것 — 전부</h4><ul>' +
    '<li>사주 8글자 표 · 2027 개운력 점수 · 개운 유형 5가지</li>' +
    '<li>오행 분포 · 부족 기운 · 4영역 점수 (재물·애정·일·건강)</li>' +
    '<li>2027 월별 12개월 운세</li>' +
    '<li>개운일 5일 · 쉬어갈 날 3일 (2027년 일진 계산)</li>' +
    '<li>기운이 통하는 띠 · 조심할 띠 · 삼재 안내</li>' +
    '<li>개운 루틴 TOP 3 + 3일 개운 챌린지</li>' +
    '<li>2027 개운 아이템 추천 (부족 오행 맞춤)</li>' +
    '<li>내 개운 카드 저장·공유 (1080×1350 PNG)</li></ul></div>' +
    '<p class="sub" style="margin-top:9px">서비스 운영은 광고와 제휴 링크 수수료로 이어 갑니다. 운세 결과는 항상 무료로 열어 두겠습니다.</p>';
}

/* ---------- 통합 운세 메뉴 · 주제 결과 ---------- */
export function topicMenuHTML(activeKey) {
  return '<div class="topic-menu" role="navigation" aria-label="운세 메뉴">' +
    TOPICS.map(t =>
      '<button type="button" class="topic-card' + (t.key === activeKey ? ' on' : '') + '" data-topic="' + t.key + '">' +
      '<span class="t-emo">' + t.emoji + '</span><b>' + esc(t.name) + '</b><span>' + esc(t.desc) + '</span>' +
      '<small>기본 무료 · 상세 ₩' + t.price.toLocaleString('ko-KR') + ' 예정</small></button>'
    ).join('') + '</div>';
}

export function topicPrice(topicKey, ctx) {
  const prices = (ctx && ctx.topicPrices) || {};
  const p = Number(prices[topicKey]);
  return p > 0 ? p : topicByKey(topicKey).price;
}

/* 상세 해설 잠금 자리: 실제 결제 없이 관심 클릭만 측정 */
export function topicLockedHTML(topicKey, ctx) {
  const t = topicByKey(topicKey);
  const price = topicPrice(topicKey, ctx);
  return '<div class="card gold topic-locked">' +
    '<div class="kicker">' + esc(t.name) + ' 상세 리포트 <span class="lock-badge">🔒 준비 중</span></div>' +
    '<ul class="unlock-list">' + t.detail.map(d => '<li>' + esc(d) + '</li>').join('') + '</ul>' +
    '<div class="price-line"><span class="now">₩' + price.toLocaleString('ko-KR') + '</span><span class="off">열리면 이 가격으로 시작할 예정</span></div>' +
    '<button class="btn" data-action="interest" data-topic="' + t.key + '">상세 리포트 열리면 알려드릴까요?</button>' +
    '<div class="btn-note">지금은 결제하지 않아요. 눌러 주시면 어떤 주제를 먼저 열지 정하는 데만 써요.</div></div>';
}

export function topicResultHTML(res, r, ctx) {
  const t = res.topic;
  return '<div class="card gold" style="margin-top:6px">' +
    '<div class="kicker">' + t.emoji + ' ' + esc(t.name) + ' · 기본 결과 (무료)</div>' +
    '<h2>' + (r.name ? esc(r.name) + '님의 ' : '당신의 ') + esc(t.name) + '</h2>' +
    '<div class="who">' + esc(birthSummary(r)) + '</div>' +
    '<div class="scorebox">' + ringSVG(res.score) +
    '<div class="score-words"><span class="grade">' + esc(res.grade.label) + ' · ' + esc(res.grade.text) + '</span>' +
    '<div class="line">' + esc(res.line) + '</div>' +
    (res.catLine ? '<div class="sub">' + esc(res.catLine) + '</div>' : '') + '</div></div>' +
    (res.points && res.points.length
      ? '<div class="hr"></div>' + res.points.map(p => '<p style="font-size:13px; margin:6px 0">· ' + esc(p) + '</p>').join('')
      : '') +
    '<p style="font-size:11.5px; margin-top:10px">운세는 재미와 참고를 위한 콘텐츠이며 미래를 보장하지 않습니다.</p></div>' +
    topicLockedHTML(t.key, ctx);
}

export function compatResultHTML(res, rA, rB, ctx) {
  const nameA = rA.name || '나';
  const nameB = rB.name || '상대';
  return '<div class="card gold" style="margin-top:6px">' +
    '<div class="kicker">🧲 궁합 · 기본 결과 (무료)</div>' +
    '<h2>' + esc(nameA) + '님과 ' + esc(nameB) + '님의 궁합</h2>' +
    '<div class="who">' + esc(birthSummary(rA)) + ' × ' + esc(birthSummary(rB)) + '</div>' +
    '<div class="scorebox">' + ringSVG(res.score) +
    '<div class="score-words"><span class="grade">' + esc(res.grade.label) + ' · ' + esc(res.grade.text) + '</span>' +
    '<div class="line">' + esc(res.line) + '</div></div></div>' +
    '<div class="hr"></div>' + res.points.map(p => '<p style="font-size:13px; margin:6px 0">· ' + esc(p) + '</p>').join('') +
    '<p style="font-size:11.5px; margin-top:10px">두 분의 생년월일은 계산에만 쓰고 서버에 저장하지 않아요. 운세는 재미와 참고를 위한 콘텐츠입니다.</p></div>' +
    topicLockedHTML('compat', ctx);
}

export function topicCrossHTML(activeKey) {
  return '<div class="sec"><h3 class="sec-title">다른 운세도 보기</h3>' + topicMenuHTML(activeKey) + '</div>';
}
