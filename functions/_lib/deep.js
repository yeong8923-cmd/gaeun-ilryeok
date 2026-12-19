/* =========================================================================
   개운일력 · 심층 리포트 빌더 (서버 전용)
   -------------------------------------------------------------------------
   무료 분석(public/js/analysis.js)과 동일한 만세력·점수 엔진을 재사용하되,
   심층 콘텐츠(12개월 운세·개운일 5일·쉬어갈 날 3일·루틴 TOP 3·챌린지·아이템)는
   이 파일과 content-deep.js(서버 번들)에만 존재합니다.
   ========================================================================= */
import { buildChart, tenGod, branchRel, jdn } from '../../public/js/manseryeok.js';
import { analyzeFree, seeded, clamp } from '../../public/js/analysis.js';
import {
  STEMS, BRANCHES, STEM_H, BRANCH_H, STEM_ELEM, BRANCH_ELEM,
  ELEM_H, Y2027, MONTHS_2027, ZODIAC
} from '../../public/js/constants.js';
import { TG_MONTH, DEEP_BY_TYPE, monthBand, monthText } from './content-deep.js';
import { decodeAccessCode, birthInputFromCode } from './token.js';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
function pad2(n) { return n < 10 ? '0' + n : '' + n; }

/**
 * @param {object} raw  만세력 입력 + name
 * @returns 심층 리포트 전체 페이로드 (JSON 직렬화 가능)
 */
export function buildDeepReport(raw) {
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 24) : '';
  const chart = buildChart(raw);
  const free = analyzeFree(chart, name);
  const freeCopy = free.type;
  const dayStem = free.dayStem, dayBranch = free.dayBranch;
  const P = chart.pillars;
  const needed = free.needed;

  /* ---------- 2027 월별 운세 ---------- */
  const months = MONTHS_2027.map((mo, idx) => {
    let ms = 58;
    const mtg = tenGod(dayStem, mo.s);
    ms += TG_MONTH[mtg];
    P.forEach(p => {
      const r = branchRel(p.b, mo.b);
      if (r === 'yukhap') ms += 8;
      else if (r === 'samhap') ms += 5;
      else if (r === 'chung') ms -= 7;
      else if (r === 'hyeong' || r === 'pa') ms -= 2;
      else if (r === 'hae') ms -= 1.5;
    });
    const r27 = branchRel(mo.b, Y2027.b);
    if (r27 === 'yukhap') ms += 3;
    if (r27 === 'chung') ms -= 3;
    if (BRANCH_ELEM[mo.b] === needed) ms += 5;
    ms += seeded(free.seed, 30 + idx) * 8 - 4;
    ms = Math.round(clamp(ms, 40, 95));
    return {
      m: mo.m, s: mo.s, b: mo.b,
      pillar: STEMS[mo.s] + BRANCHES[mo.b], pillarHan: STEM_H[mo.s] + BRANCH_H[mo.b],
      tg: mtg, kw: mo.kw, note: mo.note || '',
      sc: ms, band: monthBand(ms).label, cls: monthBand(ms).cls, text: monthText(ms)
    };
  });

  /* ---------- 개운일 5일 · 쉬어갈 날 3일 (2027년 365일 일진) ---------- */
  const days = [];
  const start = Date.UTC(2027, 0, 1);
  for (let i = 0; i < 365; i++) {
    const dt = new Date(start + i * 86400000);
    const j = jdn(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    const di = ((j + 49) % 60 + 60) % 60;
    const ds = di % 10, db = di % 12;
    let s = 0; const why = [];
    const r = branchRel(dayBranch, db);
    if (r === 'yukhap') { s += 3; why.push('인연·계약에 유리한 날'); }
    if (r === 'samhap') { s += 2; why.push('협업·모임에 좋은 날'); }
    if (r === 'chung') { s -= 3; why.push('충(沖) — 큰 결정은 피하세요'); }
    if (r === 'hyeong' || r === 'pa' || r === 'hae') { s -= 2; why.push('기운이 어긋나기 쉬운 날'); }
    if (STEM_ELEM[ds] === needed) { s += 3; why.push(freeCopy.elName + ' 기운을 채우기 좋은 날'); }
    if (BRANCH_ELEM[db] === needed) { s += 2; why.push('부족한 기운이 들어오는 날'); }
    if (branchRel(db, Y2027.b) === 'yukhap') { s += 1; }
    s += seeded(free.seed, 100 + i) * 1.2 - 0.6;
    days.push({ dt, i, ds, db, score: s, why });
  }
  const pickDistinctMonths = (arr, n) => {
    const out = []; const used = {};
    for (const d of arr) { const m = d.dt.getUTCMonth() + 1; if (!used[m]) { out.push(d); used[m] = 1; } if (out.length >= n) break; }
    if (out.length < n) { for (const d of arr) { if (out.indexOf(d) === -1) out.push(d); if (out.length >= n) break; } }
    return out;
  };
  const fmtDay = (d, good) => {
    let whyText;
    if (good) {
      const pos = d.why.filter(w => w.indexOf('충') === -1 && w.indexOf('어긋') === -1);
      whyText = pos.length ? pos.slice(0, 2).join(' · ') : '기운이 무난히 잘 통하는 날';
    } else {
      whyText = d.why.length ? d.why.slice(0, 2).join(' · ') : '기운이 가라앉기 쉬운 날 — 큰 결정은 미루세요';
    }
    const y = d.dt.getUTCFullYear(), m = d.dt.getUTCMonth() + 1, dd = d.dt.getUTCDate();
    return {
      iso: y + '-' + pad2(m) + '-' + pad2(dd),
      y, m, d: dd, wd: d.dt.getUTCDay(), wdName: WEEKDAYS[d.dt.getUTCDay()],
      label: y + '.' + pad2(m) + '.' + pad2(dd),
      iljin: STEMS[d.ds] + BRANCHES[d.db] + '일', iljinHan: STEM_H[d.ds] + BRANCH_H[d.db],
      ds: d.ds, db: d.db,
      why: d.why, whyText
    };
  };
  const luckyDays = pickDistinctMonths(days.slice().sort((a, b) => b.score - a.score), 5).map(d => fmtDay(d, true));
  const cautionDays = pickDistinctMonths(days.slice().sort((a, b) => a.score - b.score), 3).map(d => fmtDay(d, false));

  /* ---------- 심층 콘텐츠 ---------- */
  const deep = DEEP_BY_TYPE[free.typeKey];

  return {
    v: 1,
    name,
    /* 입력 · 변환 정보 */
    input: {
      cal: chart.input.cal, y: chart.input.y, m: chart.input.m, d: chart.input.d, leap: chart.input.leap,
      hour: chart.input.hour, minute: chart.input.minute, longCorr: chart.input.longCorr, jasi: chart.input.jasi
    },
    solar: chart.solar,
    lunar: chart.lunar,
    hasTime: chart.hasTime,
    birthHour: chart.birthHour,
    birthMinute: chart.birthMinute,
    effective: chart.effective,
    corrected: chart.corrected,
    jasi: chart.jasi,
    hourBranch: chart.hourBranch,
    /* 만세력 */
    chart: {
      pillars: chart.pillars.map(p => ({ key: p.key, label: p.label, s: p.s, b: p.b })),
      yp: chart.yp,
      dayPillarIndex: chart.dayPillarIndex,
      term: { name: chart.term.name, year: chart.term.year, index: chart.term.index },
      inLichunYear: chart.inLichunYear
    },
    /* 무료 분석 결과 */
    dayStem, dayBranch, tgH: free.tgH, tgE: free.tgE,
    counts: free.counts, totalChars: free.totalChars, needed, dominant: free.dominant,
    typeKey: free.typeKey,
    type: {
      key: freeCopy.key, el: freeCopy.el, elName: freeCopy.elName, elHan: freeCopy.elHan,
      name: freeCopy.name, kw: freeCopy.kw, hex: freeCopy.hex, line: freeCopy.line,
      color: freeCopy.color, colors: freeCopy.colors, numbers: freeCopy.numbers,
      direction: freeCopy.direction, time: freeCopy.time
    },
    dm: {
      index: free.dayStem, name: free.dm.name, han: free.dm.han, el: free.dm.el,
      keyword: free.dm.keyword, title: free.dm.title, line: free.dm.line, desc: free.dm.desc
    },
    score: free.score,
    grade: free.grade,
    cats: free.cats,
    freeRoutine: { title: freeCopy.freeRoutine.title, desc: freeCopy.freeRoutine.desc },
    /* 심층 영역 */
    months,
    luckyDays,
    cautionDays,
    zodiac: {
      best: free.bestZodiac, bestName: ZODIAC[free.bestZodiac],
      same: free.sameGroup, sameNames: free.sameGroup.map(b => ZODIAC[b]),
      warn: free.warnZodiac, warnName: ZODIAC[free.warnZodiac],
      samjae: free.samjae, birthBranch: free.birthBranch, birthName: ZODIAC[free.birthBranch],
      dayBranch, dayBranchName: BRANCHES[dayBranch], dayBranchHan: BRANCH_H[dayBranch],
      yearZodiacName: ZODIAC[Y2027.b]
    },
    routines: deep.routines,
    challenge: deep.challenge,
    items: deep.items
  };
}

/** 이용권 코드(8자) → 심층 리포트. 코드가 위조·손상이면 null */
export async function reportFromAccessCode(code, secret, name) {
  const decoded = await decodeAccessCode(code, secret);
  if (!decoded) return null;
  return buildDeepReport(birthInputFromCode(decoded, name || ''));
}

/** 잘못된 입력(만세력 오류)을 사용자 메시지로 변환 */
export function inputErrorPayload(err) {
  const msg = (err && err.message) || '입력값을 확인해 주세요.';
  return { ok: false, code: (err && err.code) || 'INVALID_INPUT', message: msg };
}
