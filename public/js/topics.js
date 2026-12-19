/* =========================================================================
   개운일력 · 통합 운세 주제 (연애·재물·직업·궁합)
   -------------------------------------------------------------------------
   새 계산 엔진을 만들지 않고 기존 만세력 차트와 무료 분석(analyzeFree)의
   4영역 점수·십성·오행 결과를 주제별로 확장합니다.
   기본(점수·요약)은 무료, 상세 해설은 잠금 표시 + 관심 클릭 측정만 합니다.
   (실제 결제 연동 없음)
   ========================================================================= */
import { STEM_ELEM, BRANCH_ELEM, BRANCH_HIDDEN_STEM, ELEM_NAMES, ELEM_H } from './constants.js';
import { tenGod, branchRel } from './manseryeok.js';
import { clamp, gradeOf } from './analysis.js';

export const TOPICS = [
  {
    key: 'newyear', name: '2027 신년운세', emoji: '🌙', price: 1900,
    desc: '개운력 점수 · 월별 캘린더 · 개운일',
    detail: ['2027 월별 12개월 상세 흐름', '개운일 5일 · 쉬어갈 날 3일', '개운 루틴 TOP 3 + 3일 챌린지']
  },
  {
    key: 'love', name: '연애운', emoji: '💗', price: 990, catKey: '애정운',
    desc: '인연의 흐름 · 관계에서 편해지는 법',
    detail: ['인연이 움직이기 쉬운 시기', '관계에서 반복되는 패턴', '상대와 편해지는 대화 방식']
  },
  {
    key: 'wealth', name: '재물운', emoji: '🪙', price: 990, catKey: '재물운',
    desc: '돈이 모이는 흐름 · 지출 습관',
    detail: ['재물이 들어오기 쉬운 시기', '새는 지출 패턴 점검', '저축·부업 방향 힌트']
  },
  {
    key: 'career', name: '직업운', emoji: '💼', price: 990, catKey: '일·학업운',
    desc: '일·학업 흐름 · 자리와 책임',
    detail: ['일이 풀리기 쉬운 시기', '강점이 드러나는 역할', '이직·전환을 고민할 때 볼 점']
  },
  {
    key: 'compat', name: '궁합', emoji: '🧲', price: 1900,
    desc: '상대 생년월일로 보는 두 사람 흐름',
    detail: ['두 사람 기운이 맞는 지점', '부딪히기 쉬운 지점과 조율법', '함께 있을 때 편해지는 루틴']
  }
];

export function topicByKey(key) {
  return TOPICS.find(t => t.key === key) || TOPICS[0];
}

/* 차트 안 십성 분포 (천간 + 지지 본기) */
export function tenGodCounts(chart) {
  const dayStem = chart.pillars[2].s;
  const counts = {};
  chart.pillars.forEach((p, i) => {
    if (i !== 2) counts[tenGod(dayStem, p.s)] = (counts[tenGod(dayStem, p.s)] || 0) + 1;
    const bg = tenGod(dayStem, BRANCH_HIDDEN_STEM[p.b]);
    counts[bg] = (counts[bg] || 0) + 1;
  });
  return counts;
}

const TOPIC_GODS = {
  love: { good: ['정재', '정관', '식신'], label: '인연과 표현의 기운' },
  wealth: { good: ['정재', '편재', '식신'], label: '재물과 기회의 기운' },
  career: { good: ['정관', '정인', '식신'], label: '자리와 배움의 기운' }
};

const TOPIC_LINES = {
  love: {
    high: '관계의 온기가 오르기 쉬운 흐름이에요. 먼저 다가가 가볍게 말을 걸어 보세요.',
    mid: '무난하게 흐르는 시기예요. 대화 시간을 조금 늘리면 관계가 부드러워져요.',
    low: '새 인연보다 오래된 관계를 돌보는 쪽이 편한 시기예요. 무리하지 않아도 괜찮아요.'
  },
  wealth: {
    high: '들어오는 돈의 길이 넓어지기 쉬운 흐름이에요. 기회를 가볍게 살펴보세요.',
    mid: '차곡차곡 쌓이는 흐름이에요. 자동저축처럼 작은 습관이 도움이 돼요.',
    low: '큰 지출보다 현금 흐름을 지키는 편이 편한 시기예요.'
  },
  career: {
    high: '노력이 결과로 보이기 쉬운 흐름이에요. 해 오던 일을 자신 있게 이어 가세요.',
    mid: '계획대로 굴러가는 시기예요. 지금 속도를 유지하면 충분해요.',
    low: '욕심내어 벌이기보다 해 오던 일의 완성도를 높이는 편이 편해요.'
  }
};

function bandOf(score) { return score >= 78 ? 'high' : score >= 62 ? 'mid' : 'low'; }

/** 주제별 무료 요약: 기존 4영역 점수 + 십성·오행 근거 */
export function analyzeTopic(chart, free, topicKey) {
  const topic = topicByKey(topicKey);
  if (topic.key === 'newyear' || topic.key === 'compat') {
    return { topic, score: free.score, grade: free.grade, line: free.type.line, points: [] };
  }
  const cat = free.cats.find(c => c.key === topic.catKey) || free.cats[0];
  const gods = tenGodCounts(chart);
  const spec = TOPIC_GODS[topic.key];
  const present = spec.good.filter(g => gods[g] > 0);
  const points = [];
  if (present.length) {
    points.push('내 사주에 ' + present.join('·') + ' 기운이 있어 ' + spec.label + '이(가) 드러나는 편이에요.');
  } else {
    points.push(spec.label + '이(가) 약한 편이라, 의식적으로 챙길 때 흐름이 편해져요.');
  }
  points.push('가장 약한 기운은 ' + ELEM_NAMES[free.needed] + '(' + ELEM_H[free.needed] + ')이라, ' +
    free.type.freeRoutine.title + ' 같은 작은 루틴이 도움이 될 수 있어요.');
  points.push('2027 정미년의 기운은 내 일간에게 ' + free.tgH + '·' + free.tgE + '로 들어와요.');
  return {
    topic,
    score: cat.sc,
    grade: gradeOf(cat.sc),
    line: TOPIC_LINES[topic.key][bandOf(cat.sc)],
    catLine: cat.line,
    points
  };
}

/** 궁합: 일간 십성 관계 + 일지 합·충 + 오행 보완 */
export function analyzeCompat(chartA, freeA, chartB, freeB) {
  const dayStemA = chartA.pillars[2].s, dayStemB = chartB.pillars[2].s;
  const dayBranchA = chartA.pillars[2].b, dayBranchB = chartB.pillars[2].b;
  const godAB = tenGod(dayStemA, dayStemB);
  const godBA = tenGod(dayStemB, dayStemA);
  const rel = branchRel(dayBranchA, dayBranchB);

  let score = 62;
  const points = [];
  if (rel === 'yukhap') { score += 14; points.push('두 사람의 일지가 육합이라 가까이 있을 때 편해지기 쉬운 조합이에요.'); }
  else if (rel === 'samhap') { score += 9; points.push('두 사람의 일지가 삼합 흐름이라 같은 방향을 볼 때 힘이 붙는 조합이에요.'); }
  else if (rel === 'chung') { score -= 10; points.push('두 사람의 일지가 충이라 의견 차이가 또렷할 수 있어요. 먼저 말로 확인하면 훨씬 편해져요.'); }
  else if (rel === 'hyeong' || rel === 'pa' || rel === 'hae') { score -= 5; points.push('가까울수록 사소한 마찰이 생길 수 있는 조합이에요. 거리와 휴식을 챙기면 좋아요.'); }
  else if (rel === 'same') { score += 4; points.push('두 사람의 일지가 같아 서로의 리듬을 이해하기 쉬운 조합이에요.'); }
  else { points.push('두 사람의 일지는 크게 부딪히지 않는 무난한 조합이에요.'); }

  const complementA = freeB.counts[freeA.needed] > 0;
  const complementB = freeA.counts[freeB.needed] > 0;
  if (complementA && complementB) { score += 10; points.push('서로에게 부족한 오행을 채워 주는 조합이에요.'); }
  else if (complementA || complementB) { score += 5; points.push('한쪽이 다른 쪽에게 부족한 오행을 채워 주는 조합이에요.'); }

  const warm = ['정재', '정관', '식신', '정인'];
  if (warm.indexOf(godAB) !== -1) score += 4;
  if (warm.indexOf(godBA) !== -1) score += 4;
  points.push('상대는 내게 ' + godAB + ', 나는 상대에게 ' + godBA + ' 기운으로 읽혀요.');

  score = Math.round(clamp(score, 42, 96));
  const line = score >= 80 ? '함께 있을 때 기운이 잘 통하는 편이에요.'
    : score >= 65 ? '서로를 알아 갈수록 편해지는 흐름이에요.'
      : score >= 55 ? '맞춰 가는 과정이 필요한 조합이에요. 대화가 열쇠예요.'
        : '리듬이 다른 조합이라, 서로의 방식을 존중할 때 편해져요.';
  return { topic: topicByKey('compat'), score, grade: gradeOf(score), line, points, rel, godAB, godBA };
}
