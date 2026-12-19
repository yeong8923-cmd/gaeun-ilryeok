/* =========================================================================
   개운일력 · 무료 요약 객체 빌더
   -------------------------------------------------------------------------
   서버 심층 리포트(functions/_lib/deep.js)와 동일한 무료 필드 구조를
   브라우저에서 즉시 만듭니다. (유료 모드 잠금 화면·결제 전 렌더에 사용)
   ========================================================================= */
import { ZODIAC, BRANCHES, Y2027 } from './constants.js';

export function buildLocalSummary(chart, free, name) {
  return {
    name: name || '',
    input: chart.input,
    solar: chart.solar,
    lunar: chart.lunar,
    hasTime: chart.hasTime,
    birthHour: chart.birthHour,
    birthMinute: chart.birthMinute,
    effective: chart.effective,
    corrected: chart.corrected,
    jasi: chart.jasi,
    chart: { pillars: chart.pillars },
    dayStem: free.dayStem, dayBranch: free.dayBranch, tgH: free.tgH, tgE: free.tgE,
    counts: free.counts, totalChars: free.totalChars, needed: free.needed, dominant: free.dominant,
    typeKey: free.typeKey,
    type: free.type,
    dm: Object.assign({ index: free.dayStem }, free.dm),
    score: free.score, grade: free.grade, cats: free.cats,
    freeRoutine: free.type.freeRoutine,
    zodiac: {
      best: free.bestZodiac, bestName: ZODIAC[free.bestZodiac],
      same: free.sameGroup, sameNames: free.sameGroup.map(b => ZODIAC[b]),
      warn: free.warnZodiac, warnName: ZODIAC[free.warnZodiac],
      samjae: free.samjae, birthBranch: free.birthBranch, birthName: ZODIAC[free.birthBranch],
      dayBranch: free.dayBranch, dayBranchName: BRANCHES[free.dayBranch], dayBranchHan: BRANCHES[free.dayBranch],
      yearZodiacName: ZODIAC[Y2027.b]
    }
  };
}
