// fsg-kpi.html: 새 CRM(Salesforce, 2026-12-07~) 보고서 → 기존 CRM 행 변환·합치기 (2026-12-18 사용자 결정 「제안대로」) — 가명 합성 자료만 쓴다
const fs = require('fs'), path = require('path'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'fsg-kpi.html'), 'utf8');
function grab(re) { const m = html.match(re); assert(m, re + ' 없음'); return m[0]; }
function slice(name) {
  const start = html.indexOf('function ' + name + '('); assert(start >= 0, name + ' 없음');
  let d = 0, str = null; for (let i = html.indexOf('{', start); i < html.length; i++) { const c = html[i];
    if (str) { if (c === '\\') { i++; continue; } if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === '`') { str = c; continue; }
    if (c === '{') d++; else if (c === '}') { d--; if (!d) return html.slice(start, i + 1); } }
  throw new Error(name);
}
const src = [
  'const DAY=86400000;',
  grab(/const NCRM_FROM=[^\n]+/), grab(/const NCRM_WHO=[^\n]+/), grab(/const NCRM_PURP=[^\n]+/),
  grab(/const ncNm=[^\n]+/), grab(/const ncAc=[^\n]+/), grab(/const ncKey=[^\n]+/),
  slice('toMs'), slice('snOf'), slice('col'), slice('ymd'), slice('ncMs'), slice('ncKind'), slice('ncBuild'), slice('ncStore'), slice('ncrmMerge'), slice('kpiCore'),
  'const nowStr=()=>"2026-12-18 10:00", today=()=>"2026-12-18";',
  'return {ncMs,ncKind,ncBuild,ncStore,ncrmMerge,kpiCore,NCRM_NOERR};'].join('\n');
const F = new Function(src)();
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

ok(F.ncMs('2026. 12. 7. 오후 1:05') === Date.UTC(2026, 11, 7, 13, 5), '오후 시각');
ok(F.ncMs('2026. 12. 7. 오전 12:10') === Date.UTC(2026, 11, 7, 0, 10), '오전 12시');

const AH = ['작업 참여: 작업 참여 번호', '서비스 약속', '작업주문: 작업 주문 번호', '작업주문: 작업 주문 레코드 유형', '작업주문: 작업 대분류', '작업주문: Model', '작업주문: Serial No', '작업주문: 고객사명', '작업주문: 케이스 번호'];
const BH = ['작업 참여: 작업 참여 번호', '서비스 약속: 약속 번호', '작업 참여: 소유자 이름', '역할', '작업주문', '서비스 약속: 상태 범주', '서비스 약속: 실제 시작', '서비스 약속: 실제 종료', '서비스 약속: 예약 시작', '서비스 약속: 예약 종료', '작업 참여: 참여자'];
ok(F.ncKind(AH) === 'a' && F.ncKind(BH) === 'b' && F.ncKind(['케이스 번호', '에러코드']) === 'd' && F.ncKind(['케이스 번호', '일련 번호']) === 'c', '보고서 종류 판별');
const A = { h: AH, rows: [
  ['P1', 'SA-1', '00000101', '수리', '고장 수리', 'XN-10', 'S100', '가나병원', '00000901'],
  ['P2', 'SA-2', '00000101', '수리', '고장 수리', 'XN-10', 'S100', '가나병원', '00000901'],   // 동반자(자기 약속)
  ['P3', 'SA-3', '00000102', '점검', '장비 점검', 'XN-10', 'S200', '다라병원', ''],
  ['P4', 'SA-3', '00000103', '점검', '장비 점검', 'UF-5000', 'S201', '다라병원', ''],        // 한 약속에 작업주문 2건
  ['P5', 'SA-4', '00000104', '그 외 서비스', '데이터 문제 해결', '', '', '마바병원', '00000904']] };
const t = (h, m) => `2026. 12. 8. ${h < 12 ? '오전' : '오후'} ${h > 12 ? h - 12 : h}:${String(m).padStart(2, '0')}`;
const B = { h: BH, rows: [
  ['P1', 'SA-1', '테스트 일', '담당자', '00000101', '완료', t(9, 0), t(10, 0), t(9, 0), t(10, 0), '테스트일'],
  ['P2', 'SA-2', '테스트 일', '동반자', '00000101', '완료', t(9, 10), t(10, 0), t(9, 0), t(10, 0), '테스트이'],
  ['P3', 'SA-3', '테스트 삼', '담당자', '00000102', '완료', t(13, 0), t(15, 0), t(13, 30), t(15, 0), '테스트삼'],
  ['P4', 'SA-3', '테스트 삼', '담당자', '00000103', '완료', t(13, 0), t(15, 0), t(13, 30), t(15, 0), '테스트삼'],
  ['P5', 'SA-4', '테스트 사', '담당자', '00000104', '완료', t(16, 0), t(16, 30), t(16, 0), t(16, 30), '테스트사']] };
const D = { h: ['케이스 번호', '에러코드', '시작 일자/시간'], rows: [['00000904', '99999', t(8, 0)]] };
const R = F.ncBuild({ a: A, b: B, d: D });
ok(R.recs.length === 4, '작업주문 × 방문일 4행: ' + R.recs.length);
const r1 = R.recs.find(r => r.sa.startsWith('101@'));
ok(r1.own === '테스트일' && r1.att === '테스트이' && R.st.comp === 1, '동반자 = 같은 작업주문의 다른 참여자');
ok(r1.purp === '고장 수리' && r1.err === F.NCRM_NOERR && R.st.noErr === 1, '에러 없는 고장 수리 = 에러 미기록');
ok(r1.ts === 1 && R.st.ts === 2, '실제 = 예약 시각 표시');
const r2 = R.recs.find(r => r.sa.startsWith('102@')), r3 = R.recs.find(r => r.sa.startsWith('103@'));
ok(r2.purp === 'PM' && r2.e - r2.t === 3600000 && r3.t === r2.e && r3.e - r3.t === 3600000, '한 약속 2시간을 작업주문 2건에 1시간씩 차례로');
const r4 = R.recs.find(r => r.sa.startsWith('104@'));
ok(r4.purp === '고객 요청' && r4.err === '99999', 'D 에러코드 연결 · 데이터 문제 해결 → 고객 요청');
// 참여자 열이 없으면 동반자는 이름을 몰라 넣지 않는다
const B2 = { h: BH.slice(0, -1), rows: B.rows.map(r => r.slice(0, -1)) };
const R2 = F.ncBuild({ a: A, b: B2 });
ok(R2.st.compNoName === 1 && R2.recs.find(r => r.sa.startsWith('101@')).att === '', '참여자 열 없음 → 동반자 이름 없음으로만 셈');
assert.throws(() => F.ncBuild({ a: A }), /B 가 없습니다/); n++;
// 저장본 합치기: 같은 열쇠는 새 파일 우선, 빈 에러는 앞 값 유지
const old = { recs: R.recs.map(r => r.sa.startsWith('101@') ? { ...r, err: '12345' } : r) };
const st = F.ncStore(old, R2.recs, {});
ok(st.recs.length === 4 && st.upd === 4 && st.add === 0 && st.recs.find(r => r.sa.startsWith('101@')).err === '12345', '다시 올려도 에러코드 유지');
// 기존 CRM 과 겹치면 새 CRM 쪽을 뺀다
const oldRaw = [{ st: '완료됨', t: Date.UTC(2026, 11, 8, 9, 5), e: Date.UTC(2026, 11, 8, 10, 0), own: '테스트일', att: '', err: 'E1', acct: '(의료법인)가나병원', sn: 'S100', purp: '고장 수리' }];
oldRaw.tzFixed = 0;
const M = F.ncrmMerge(oldRaw, R.recs);
ok(M.dup.length === 1 && M.raw.length === 4 && M.oldTo === '2026-12-08', '겹친 1건 제외(같은 날·같은 사람·같은 기관)');
// kpiCore: 에러 미기록 수리는 FTFR 분모에서 빠지고 재방문율에는 들어간다
const ROS = [['테스트일', 'FS EAST', 'T2'], ['테스트이', 'FS EAST', 'T1'], ['테스트삼', 'FS EAST', 'T2'], ['테스트사', 'FS EAST', 'T1']];
const C = F.kpiCore(R.recs, ROS, { teams: ['FS EAST'] });
const x = C.rows.find(o => o.r === r1);
ok(x.noErr === true && x.AE === null && x.credits.length === 2, 'kpiCore: 에러 미기록 표시·동반자 인정');
const rt = C.rates(C.rows);
ok(rt.ftfr === null && rt.n_rv === 3, 'FTFR 분모 0(에러 미기록만) · 재방문율 분모에는 포함');
console.log('test_ncrm: OK ' + n + '항목');
