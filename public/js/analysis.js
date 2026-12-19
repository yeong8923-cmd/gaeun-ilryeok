/* =========================================================================
   개운일력 · 무료 분석 엔진 (점수 · 유형 · 4영역 · 띠 궁합)
   -------------------------------------------------------------------------
   브라우저(무료 결과)와 서버(functions/_lib/deep.js의 심층 리포트 계산)가
   같은 함수를 사용해 무료/유료 결과가 항상 일치하도록 합니다.
   ========================================================================= */
import {
  STEM_ELEM, BRANCH_ELEM, BRANCH_HIDDEN_STEM, Y2027, Y2027_HIDDEN,
  YUKHAP, CHUNG, SAMHAP, BRANCHES, ZODIAC
} from './constants.js';
import { tenGod, branchRel } from './manseryeok.js';
import { TYPES, DM } from './content.js';

export function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}
export function seeded(seed, k) {
  const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
}
export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export const TG_SCORE = { '식신': 8, '정재': 8, '정관': 8, '정인': 7, '비견': 5, '상관': 4, '편재': 4, '겁재': 3, '편인': 3, '편관': 2 };
export const CATEGORY_FAIL = {
  '재물운': '큰 지출·투자보다 현금 흐름을 지키는 편이 안전한 해예요.',
  '애정운': '새 인연보다 오래된 관계를 돌보는 쪽이 이득이에요.',
  '일·학업운': '욕심내어 벌이기보다 해 오던 일의 완성도를 높이세요.',
  '건강운': '잠과 수분, 식사를 규칙적으로 챙기는 것이 최고의 개운법이에요.'
};

export function gradeOf(sc) {
  if (sc >= 88) return { label: '대길(大吉)', text: '올해의 흐름이 크게 열려 있어요' };
  if (sc >= 78) return { label: '길(吉)', text: '좋은 기운이 넉넉히 들어와요' };
  if (sc >= 68) return { label: '좋음', text: '순조롭게 풀리는 한 해예요' };
  if (sc >= 58) return { label: '무난', text: '균형을 잡으면 편안한 한 해예요' };
  return { label: '주의', text: '무리하지 않고 채우는 한 해예요' };
}
export function catLine(key, sc) {
  if (sc >= 85) return { '재물운': '들어오는 돈의 길이 넓어지는 해예요. 기회를 놓치지 마세요.', '애정운': '인연의 온기가 가득한 해예요. 먼저 다가가면 통합니다.', '일·학업운': '노력이 결과로 보이는 해예요. 자신 있게 밀어붙이세요.', '건강운': '기운이 충만한 해예요. 지금의 리듬을 이어 가세요.' }[key];
  if (sc >= 72) return { '재물운': '차곡차곡 쌓이는 흐름이에요. 꾸준함이 돈이 됩니다.', '애정운': '관계가 부드럽게 흐르는 해예요. 표현을 한 번 더 하세요.', '일·학업운': '계획대로 이루어지는 해예요. 지금 속도를 유지하세요.', '건강운': '무난히 잘 지켜지는 해예요. 잠만 놓치지 마세요.' }[key];
  if (sc >= 60) return { '재물운': '큰 기복은 없어요. 자동저축으로 바닥을 만들어 두세요.', '애정운': '무난한 흐름이에요. 대화의 시간을 조금 늘려 보세요.', '일·학업운': '평소대로 하면 되는 해예요. 하나만 더 다듬으세요.', '건강운': '평소 관리가 중요해요. 물과 수면을 챙기세요.' }[key];
  return CATEGORY_FAIL[key];
}

/** 무료 분석: 차트(만세력 결과) → 점수·유형·오행·4영역·띠 관계 */
export function analyzeFree(chart, name) {
  const P = chart.pillars;
  const dayStem = P[2].s, dayBranch = P[2].b;
  const tgH = tenGod(dayStem, Y2027.s);
  const tgE = tenGod(dayStem, Y2027_HIDDEN);

  /* 오행 분포 */
  const counts = [0, 0, 0, 0, 0];
  P.forEach(p => { counts[STEM_ELEM[p.s]]++; counts[BRANCH_ELEM[p.b]]++; });
  const totalChars = chart.hasTime ? 8 : 6;
  const seasonPref = (chart.effective.m >= 11 || chart.effective.m <= 2) ? [1, 0, 4, 3, 2]
    : (chart.effective.m >= 5 && chart.effective.m <= 7) ? [4, 3, 2, 0, 1]
      : (chart.effective.m >= 3 && chart.effective.m <= 4) ? [3, 4, 2, 1, 0]
        : [0, 4, 1, 2, 3];
  const minC = Math.min.apply(null, counts);
  const cands = [0, 1, 2, 3, 4].filter(e => counts[e] === minC);
  let needed = cands[0];
  for (const e of seasonPref) { if (cands.indexOf(e) !== -1) { needed = e; break; } }
  const maxC = Math.max.apply(null, counts);
  const domCands = [0, 1, 2, 3, 4].filter(e => counts[e] === maxC);
  let dominant = domCands[0];
  for (const e of seasonPref.slice().reverse()) { if (domCands.indexOf(e) !== -1) { dominant = e; break; } }
  const type = TYPES[needed];
  const dm = DM[dayStem];

  /* 점수 — 기존 프로토타입과 동일한 산식. 이름은 점수에 영향을 주지 않음(생년월일 기준 결정론) */
  const seed = hashStr([
    chart.solar.y, chart.solar.m, chart.solar.d,
    chart.hasTime ? (chart.birthHour * 100 + (chart.birthMinute || 0)) : 99,
    chart.corrected ? 1 : 0, chart.jasi
  ].join('-'));
  let score = 56;
  score += TG_SCORE[tgH] + TG_SCORE[tgE];
  if (needed === 1 || needed === 2) score += 8;
  if (dominant === 1 || dominant === 2) score -= 5;
  let lunchCount = 0, chungCount = 0;
  P.forEach(p => {
    const r = branchRel(p.b, Y2027.b);
    if (r === 'yukhap') { score += 4; lunchCount++; }
    else if (r === 'chung') { score -= 5; chungCount++; }
    else if (r === 'hyeong' || r === 'pa') score -= 3;
    else if (r === 'hae') score -= 2;
    else if (r === 'samhap') score += 2;
    else if (r === 'same') score += 1;
  });
  if (lunchCount > 1) score -= 3 * (lunchCount - 1);
  P.forEach(p => {
    if (p.s === 8) score += 3; /* 壬 — 정임합 */
    if (p.s === 9) score -= 3; /* 癸 — 정계충 */
  });
  if ([11, 12, 1].indexOf(chart.effective.m) !== -1) score += 4;
  if ([5, 6, 7].indexOf(chart.effective.m) !== -1) score -= 4;
  score += (seeded(seed, 1) * 7 - 3);
  score = Math.round(clamp(score, 48, 96));

  const has = (...names) => names.indexOf(tgH) !== -1 || names.indexOf(tgE) !== -1;
  const jit = k => Math.round(seeded(seed, k) * 8 - 4);
  const cats = [
    { key: '재물운', sc: clamp(Math.round(score + (has('정재', '편재') ? 6 : 0) + (has('식신', '상관') ? 3 : 0) - (has('겁재', '편인') ? 4 : 0) + jit(11)), 36, 97) },
    { key: '애정운', sc: clamp(Math.round(score + (P.some(p => p.b === 6) ? 6 : 0) + (dayBranch === 6 ? 4 : 0) + (has('정관', '정재', '식신', '상관') ? 2 : 0) - (chungCount ? 4 : 0) + jit(12)), 36, 97) },
    { key: '일·학업운', sc: clamp(Math.round(score + (has('정관', '정인', '식신', '상관') ? 6 : 0) + (has('편관') ? 2 : 0) - (chungCount ? 3 : 0) + jit(13)), 36, 97) },
    { key: '건강운', sc: clamp(Math.round(score + ([11, 12, 1].indexOf(chart.effective.m) !== -1 ? 3 : 0) - ([5, 6, 7].indexOf(chart.effective.m) !== -1 ? 4 : 0) - (chungCount ? 4 : 0) + ((needed === 4 || needed === 0) ? 3 : 0) + jit(14)), 36, 97) }
  ];
  cats.forEach(c => { c.line = catLine(c.key, c.sc); });

  /* 띠 궁합 (내 일지 기준) */
  const bestZodiac = YUKHAP[dayBranch];
  const sameGroup = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].filter(b => b !== dayBranch && b !== bestZodiac && SAMHAP[b] === SAMHAP[dayBranch]);
  const warnZodiac = CHUNG[dayBranch];
  const birthBranch = P[0].b;
  const samjae = [11, 3, 7].indexOf(birthBranch) !== -1; /* 해묘미(돼지·토끼·양) 생 → 2027 미년 날삼재 */

  return {
    name: (name || '').trim(),
    dayStem, dayBranch, tgH, tgE, counts, totalChars, needed, dominant,
    typeKey: type.key, type, dm,
    score, grade: gradeOf(score), cats,
    bestZodiac, sameGroup, warnZodiac, samjae, birthBranch,
    seed, lunchCount, chungCount
  };
}

export function zodiacName(branch) { return ZODIAC[branch]; }
export function branchName(branch) { return BRANCHES[branch]; }
