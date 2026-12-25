/* 서술형 분류(classify_) 회귀 시험
 *
 * 왜 있나: 이 프로젝트에서 "칭찬을 불만으로 읽는" 오분류가 네 번 반복됐다
 * ('늦' → 늦은 시간까지 감사합니다 / '책임' → 책임감 있게 / '타사' → 타사보다 낫다 /
 *  '불편' → 불편함 없게끔 잘 수리해주십니다). 키워드 사전을 고칠 때마다
 * 양방향(칭찬이 불만으로, 불만이 칭찬으로)을 함께 확인하기 위한 고정 시험이다.
 *
 * 실데이터의 기관명·FSR 실명은 쓰지 않는다 — 고객이 쓴 문장만 쓴다. */

const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'apps-script', 'survey_analysis.gs');
const src = fs.readFileSync(SRC, 'utf8');

/* 분류에 필요한 조각만 떼어 내 실행한다(Apps Script 전역에 의존하지 않는 부분만). */
function slice(re, name) {
  const m = src.match(re);
  if (!m) throw new Error('survey_analysis.gs 에서 못 찾음: ' + name);
  return m[0];
}
const parts = [
  ['SEVERE_KW', /const SEVERE_KW\s*=[\s\S]*?\];/],
  ['IMPROVE_KW', /const IMPROVE_KW\s*=.*?\];/],
  ['PRAISE_KW', /const PRAISE_KW\s*=[\s\S]*?\];/],
  ['COURTESY_KW', /const COURTESY_KW\s*=.*?\];/],
  ['COURTESY_MIN_LEN', /const COURTESY_MIN_LEN\s*=\s*\d+;/],
  ['NEGATION_RE', /const NEGATION_RE\s*=.*?;/],
  ['isNegated_', /function isNegated_[\s\S]*?\n}/],
  ['RESOLVED_RE', /const RESOLVED_RE\s*=.*?;/],
  ['isResolved_', /function isResolved_[\s\S]*?\n}/],
  ['hasKeyword_', /function hasKeyword_[\s\S]*?\n}/],
  ['classify_', /function classify_[\s\S]*?\n}/],
].map(([name, re]) => slice(re, name));

const CONFIG = { ALERT_THRESHOLD: 3 };
const mod = new Function('CONFIG',
  parts.join('\n') + '\nreturn { classify_, isNegated_, isResolved_, NEGATION_RE, RESOLVED_RE };'
)(CONFIG);

let pass = 0;
const fails = [];
function eq(got, want, label) {
  if (got === want) { pass++; return; }
  fails.push(label + '\n      기대: ' + want + '\n      실제: ' + got);
}
/* 점수는 만점(5)을 기본으로 둔다 — 분류는 "고객이 쓴 말"만 근거로 해야 하므로
 * 점수 때문에 결과가 뒤집히면 그것 자체가 결함이다(형평성 원칙 ②). */
function cls(text, score) { return mod.classify_(text, score === undefined ? 5 : score); }

/* ── 1. 이번에 고친 실측 오분류 (2026-12-21 접수) ───────────────────────── */
eq(cls('빨리 와주시고 불편함 없게끔 잘 수리해주십니다'), '칭찬',
   '[실측] "불편함 없게끔 잘 수리해주십니다" → 칭찬');

/* 두 군데 중 하나만 고쳐도 살아나야 한다(이중 안전장치 확인) */
eq(mod.isNegated_('빨리 와주시고 불편함 없게끔 잘 수리해주십니다', '불편'), true,
   '[부정] "불편함 없게끔" 은 부정으로 무효화된다');
eq(mod.isResolved_('빨리 와주시고 불편함 없게끔 잘 수리해주십니다', '불편'), true,
   '[해소] "불편 … 수리해주십니다" 는 해소로 무효화된다');

/* ── 2. 좁혀 놓은 것이 풀리지 않았는지 (요청문은 그대로 개선요청) ─────────── */
eq(cls('설명이 부족하니 개선해주십시오'), '개선요청',
   '[요청문] "개선해주십시오" 는 해소가 아니다 — RESOLVED_RE 에 \'해주십\'만 넣으면 깨진다');
eq(cls('다음부터는 지연되지 않도록 해주세요'), '개선요청',
   '[요청문] "지연되지 않도록 해주세요" 는 개선요청이다 — NEGATION_RE 에 \'않도록\'을 넣으면 깨진다');
eq(cls('불편 없도록 신경 써 주시기 바랍니다'), '개선요청',
   '[요청문] "불편 없도록 … 바랍니다" 는 개선요청이다 — \'없도록\'을 넣으면 깨진다');

/* ── 3. 진짜 불만은 계속 잡혀야 한다 ────────────────────────────────────── */
[
  ['점검은 마무리했는데 기사님이 핸드폰보느라 시간이 지연됨', '개선요청', 4],
  ['너무 늦어서 불만입니다', '개선요청'],
  ['설명이 부족했어요', '개선요청'],
  ['방문이 지연되어 곤란했습니다', '개선요청'],
  ['처리는 해주셨는데 너무 늦었습니다', '개선요청'],
  ['같은 고장이 반복되고 있습니다', '개선요청'],
  ['응대가 불친절했습니다', '개선요청'],
].forEach(([t, want, score]) => eq(cls(t, score), want, '[불만] ' + t));

eq(cls('태도가 무례하고 어이없었습니다'), '🚨 심각(즉시조치)', '[심각] 무례·어이없');
eq(cls('이런 식이면 타사로 교체를 검토하겠습니다'), '🚨 심각(즉시조치)', '[심각] 타사로 교체');
/* 심각 키워드에는 해소 완화를 적용하지 않는다(해결됐어도 확인이 필요하다) */
eq(cls('처음엔 불쾌했지만 결국 잘 해결해주셨습니다'), '🚨 심각(즉시조치)',
   '[심각] 해소 표현이 뒤따라도 심각은 유지된다');

/* ── 4. 부정 어미가 붙은 칭찬 (2026-09 전수 사례) ───────────────────────── */

/* 4a. 구체 칭찬 키워드(빠르·꼼꼼·전문·친절·해결)가 함께 있으면 칭찬 */
[
  '느리지 않고 빠르게 와주셨어요',
  '부족함 없이 꼼꼼하게 봐주셨습니다',
  '실망시키지 않는 전문성이었습니다',
  '늦은 시간까지 친절하게 응대해주시고 꼼꼼하게 처리해주셔서 정말 감사합니다',
  '오랜기간 인터페이스 전송 관련 불편을 겪었는데 원인을 정확히 파악하여 해결해주셨습니다',
].forEach(t => eq(cls(t), '칭찬', '[칭찬] ' + t));

/* 4b. 부정 무효화는 됐지만 PRAISE_KW 에 해당하는 말이 없는 문장은 '단순의견'이 맞다.
 *     여기서 확인하는 것은 "칭찬이 되는가"가 아니라 **"불만으로 잡히지 않는가"** 다
 *     — 2026-09 전수 사례의 목적도 개선요청 오탐을 없애는 것이었다.
 *     (예: '처리해·조치해·확인해·낫다' 는 구체 칭찬 키워드가 아니다) */
[
  '불편함 없이 처리해주셨습니다',
  '지연 없이 당일에 조치해주셨습니다',
  '책임감 있게 끝까지 확인해주셨습니다',
  '타사보다 훨씬 낫습니다',
].forEach(t => {
  const got = cls(t);
  eq(got === '개선요청' || got.indexOf('심각') !== -1, false,
     '[불만 아님] ' + t + ' (실제: ' + got + ')');
});

/* ── 5. 인사말과 구체 칭찬 구분 (2026-09 설계) ──────────────────────────── */
eq(cls('감사합니다'), '단순의견', '[인사] 짧은 인사말은 단순의견');
eq(cls('굳!'), '단순의견', '[인사] 짧은 인사말은 단순의견');
eq(cls('주말인데 나와주셔서 감사드립니다'), '칭찬', '[인사] 15자 이상이면 칭찬');
eq(cls(''), '(의견없음)', '[빈칸] 텍스트가 없으면 분류하지 않는다');
eq(cls('   '), '(의견없음)', '[빈칸] 공백만 있어도 분류하지 않는다');

/* ── 6. 점수만으로 분류를 뒤집지 않는다 (형평성 원칙 ②③) ────────────────── */
eq(cls('장비가 멈췄는데 아무 말이 없었습니다', 1), '단순의견',
   '[형평성] 점수가 낮아도 불만 키워드가 없으면 심각으로 만들지 않는다');
eq(cls('설명을 이해하기 쉽게 해주셨습니다', 2), '확인필요(문구·점수 불일치)',
   '[형평성] 칭찬 문구 + 저점수는 단정하지 않고 사람이 확인한다');

/* ── 7. 사전 자체 점검 ──────────────────────────────────────────────────── */
eq(/없게/.test(String(mod.NEGATION_RE)), true, '[사전] NEGATION_RE 에 \'없게\' 가 있다');
eq(/해주십니/.test(String(mod.RESOLVED_RE)), true, '[사전] RESOLVED_RE 에 \'해주십니\' 가 있다');
eq(/해주십\||해주십\//.test(String(mod.RESOLVED_RE)), false,
   '[사전] RESOLVED_RE 에 \'해주십\' 단독이 들어가면 안 된다(요청문까지 지운다)');
eq(/없도록|않도록/.test(String(mod.NEGATION_RE)), false,
   '[사전] NEGATION_RE 에 \'없도록·않도록\' 이 들어가면 안 된다(요청문까지 지운다)');

if (fails.length) {
  console.error('test_voc_classify: ' + fails.length + '건 실패 / ' + (pass + fails.length) + '항목');
  fails.forEach(f => console.error('  ✗ ' + f));
  process.exit(1);
}
console.log('test_voc_classify: OK (' + pass + '항목)');
