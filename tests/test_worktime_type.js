/* 업무별 소요 시간 — 팀·사무소 비교(2026-12-04): 업무 유형 나누기와 화면 자리 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const h = fs.readFileSync(path.join(__dirname, '..', 'fsg-kpi.html'), 'utf8');
const pick = re => { const m = h.match(re); assert.ok(m, '찾지 못함: ' + re); return m[0]; };
const lib = new Function([pick(/const ACW_EVAL=new Set\([^\n]*\n/), pick(/const WTX_TYPES=[^\n]*\n/), pick(/const WTX_INST=[^\n]*\n/), pick(/function wtxOf\(p\)\{[^\n]*\n/)].join('') + 'return {wtxOf, WTX_TYPES};')();
const T = { '고장 수리': 'repair', 'PM': 'pm', '장비 설치': 'inst', '설치': 'inst', '장비 이전 설치': 'move', '장비 철수': 'move', '철수 및 폐기': 'move',
  'Calibration': 'cal', '원격 Calibration': 'cal', '설치/데모 평가': 'eval', 'Evaluation': 'eval', '인증 지원': 'eval', '고객 요구 사항 지원': 'etc', '부품': 'etc', '': 'etc' };
for (const p in T) assert.strictEqual(lib.wtxOf(p), T[p], p);
assert.deepStrictEqual(lib.WTX_TYPES.map(t => t[0]), ['repair', 'pm', 'inst', 'move', 'cal', 'eval', 'etc'], '유형 순서');
/* 시간 대상은 건수 묶음(workTime)과 같은 행 — 같은 반복문 안에서 센다(취소·온라인 정기점검·0~500분 밖 제외) */
const wt = h.slice(h.indexOf('function workTime(){'), h.indexOf('function wtxOf('));
assert.ok(/perF\[n\]/.test(wt) && /const per=\{\}, perF=\{\}/.test(wt), '세분 유형은 workTime 안에서 같이 센다');
/* Organization 화면에 있고 다른 계산(kpiCore·buildProdData)은 건드리지 않는다 */
assert.ok(/<div id="ogTime"><\/div><div id="ogWtx"><\/div><\/section>/.test(h), 'Organization 의 업무 유형 표 아래');
assert.ok(/try\{ wtxRender\(p\); \}catch/.test(h), '그리기 실패가 화면 전체를 멈추지 않게');
const core = h.slice(h.indexOf('function kpiCore('), h.indexOf('window.initProdDashboard'));
assert.ok(!/wtx/i.test(core), 'kpiCore·buildProdData 에 섞이지 않음');
/* 목표가 없는 값 — 상태 색(달성/미달) 없이 */
const rf = h.slice(h.indexOf('function wtxRender('), h.indexOf('host.querySelectorAll(\'.wtxpick\')'));
assert.ok(!/ovSt\(|tgSt\(/.test(rf), '상태 색 판정 없음');
console.log('test_worktime_type: 통과 (업무 유형 나누기 · 화면 자리 · 계산 분리)');
