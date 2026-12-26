/* 퇴사자 「퇴사일 기준」 처리(2026-12) — 합성 데이터(가명)만 쓴다.
 * 규칙: 집계 기간의 시작일이 마지막 근무일 다음 날 이후면 그 사람을 인원·1인당 분모·사람 목록에서 뺀다.
 *       퇴사 전 기간·퇴사일이 든 기간은 그대로 포함하고, 활동 합계와 거래처→팀 배정은 바꾸지 않는다.
 * ① buildProdData opt.left(대시보드·월간보고 엔진 공통) ② 대시보드 rosterFor·rosterNow ③ 보고서 엔진 팀별 인원·1인당
 * ④ 직원용 사본(staffBundle) ⑤ 상수 표기(보고서 엔진·PC 올리기가 정규식으로 읽음)
 * 실행: node tests/test_left.js */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { buildProdData } = require('../fsg-report/kpi-core');
const { buildReport, rosterInfo } = require('../fsg-report/lib/report-core');
const SC = require('../fsg-report/staff-core'), PD = require('../fsg-report/push-dashboard');
const html = fs.readFileSync(path.join(__dirname, '..', 'fsg-kpi.html'), 'utf8');
let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; };
const near = (a, b) => Math.abs(a - b) < 0.0051;   /* 엔진은 소수 2자리(짝수 쪽 반올림) */

/* 합성 명단: 테스트A(팀장)·테스트B·테스트C·테스트D(퇴사, 마지막 근무일 2026-12-24) = FS EAST, 테스트E·테스트F = FS WEST */
const ROSTER = [['테스트A', 'FS EAST', '팀장'], ['테스트B', 'FS EAST', 'T2'], ['테스트C', 'FS EAST', 'T1'], ['테스트D', 'FS EAST', 'T1'], ['테스트E', 'FS WEST', 'T2'], ['테스트F', 'FS WEST', 'T1']];
const LEFT = { '테스트D': '2026-12-24' };
const TEAMS = ['FS WEST', 'FS EAST'];
const T = (y, m, d, h) => Date.UTC(y, m - 1, d, h || 10);
const rec = (own, t, purp, acct, att) => ({ st: '완료됨', t, e: t + 90 * 60000, own, att: att || '', err: 'E1', acct, sn: 'XN-' + acct, prod: 'XN-1000', purp, subj: acct + '/XN-1000/' + own + '/' + purp, ft: '서비스' });
const raw = [];
/* 11월: 모두 2건, 12월: 모두 2건(퇴사자는 12/20·12/24 = 마지막 근무일), 1월: 퇴사자 빼고 2건 */
[[2026, 11], [2026, 12], [2027, 1]].forEach(([y, m]) => ROSTER.forEach(([n], i) => {
  if (n === '테스트D' && y === 2027) return;
  const d1 = n === '테스트D' && m === 12 ? 20 : 5 + i, d2 = n === '테스트D' && m === 12 ? 24 : 12 + i;
  raw.push(rec(n, T(y, m, d1), '고장 수리', '병원' + (i % 3)), rec(n, T(y, m, d2), 'PM', '병원' + (i % 3)));
}));
/* 퇴사자가 거의 혼자 맡던 거래처 — 명단에서 빼면 거래처의 팀이 바뀌는지 확인용 */
raw.push(rec('테스트D', T(2026, 11, 2), '고장 수리', '병원9'), rec('테스트D', T(2026, 11, 20), '고장 수리', '병원9'), rec('테스트D', T(2026, 12, 2), 'PM', '병원9'), rec('테스트E', T(2027, 1, 3), '고장 수리', '병원9'));
raw.push(rec('테스트F', T(2027, 1, 20), '장비 설치', '병원1'));   /* 같은 직급(T1) 두 사람 점수를 다르게 — 중앙값 확인용 */

const exclAvg = ROSTER.filter(r => r[2] === '팀장').map(r => r[0]), gradeNow = Object.fromEntries(ROSTER.map(r => [r[0], r[2]]));
const run = (sel, cmp, left) => buildProdData(raw, ROSTER, { teams: TEAMS, gradeNow, exclAvg, sel, cmp, trend: [], labels: {}, left });
const PR = '이번 년도', PV = '직전 년도';

/* ① buildProdData */
{
  /* opt.left 가 없거나 해당자가 없으면 예전과 같은 결과(글자 그대로) */
  const base = JSON.stringify(run(['2027-01'], ['2026-12']));
  ok(JSON.stringify(run(['2027-01'], ['2026-12'], {})) === base, 'left = {} 이면 결과가 같아야 함');
  ok(JSON.stringify(run(['2027-01'], ['2026-12'], { '없는사람': '2026-01-01' })) === base, '명단에 없는 퇴사자는 결과에 영향 없음');

  /* 퇴사 전 기간(11월) — 포함 */
  const nov = run(['2026-11'], ['2026-10'], LEFT);
  ok('테스트D' in nov.person && nov.team['FS EAST'].members.length === 4, '퇴사 전 기간: 사람 목록·인원에 포함');
  ok(nov.team['FS EAST'].n_core === 3, '퇴사 전 기간: 비교 인원(팀장 제외) 3명');

  /* 퇴사일이 든 기간(12월) — 포함, 마지막 근무일 활동도 그대로 */
  const dec = run(['2026-12'], ['2026-11'], LEFT);
  ok('테스트D' in dec.person && dec.team['FS EAST'].members.length === 4, '퇴사일이 든 기간: 포함');
  ok(dec.person['테스트D'].total_case[PR] === 3, '퇴사일이 든 기간: 마지막 근무일 활동까지 3건 ' + dec.person['테스트D'].total_case[PR]);
  ok(near(dec.team['FS EAST'].score_avg[PR], dec.team['FS EAST'].score[PR] / 4), '퇴사일이 든 기간: 1인당 분모 4명');

  /* 퇴사 다음 달(1월) — 제외. 비교 기간(12월)은 퇴사자가 있던 기간이라 분모·합계에 포함 */
  const jan = run(['2027-01'], ['2026-12'], LEFT), noL = run(['2027-01'], ['2026-12']);
  const E = jan.team['FS EAST'], E0 = noL.team['FS EAST'];
  ok(!('테스트D' in jan.person) && !('테스트D' in jan.ot.person), '퇴사 다음 달: 사람 목록(person·ot.person)에서 빠짐');
  ok(E.members.length === 3 && E0.members.length === 4 && E.members.indexOf('테스트D') < 0, '퇴사 다음 달: 인원 4 → 3');
  ok(E.n_core === 2 && E0.n_core === 3, '퇴사 다음 달: 비교 인원(팀장 제외) 3 → 2');
  ok(E.score[PR] === E0.score[PR] && E.total_case[PR] === E0.total_case[PR], '퇴사 다음 달: 팀 합계는 그대로(퇴사자 활동 없음)');
  ok(near(E.score_avg[PR], E.score[PR] / 3) && near(E0.score_avg[PR], E0.score[PR] / 4), '퇴사 다음 달: 1인당 분모 3명(퇴사자를 넣으면 4명으로 낮아짐)');
  ok(E.score_avg[PR] > E0.score_avg[PR] && E.score_avg_core[PR] > E0.score_avg_core[PR], '퇴사 다음 달: 퇴사자(0건)가 빠져 1인당 값이 바로잡힘');
  ok(E.score[PV] === E0.score[PV] && E.total_case[PV] === E0.total_case[PV], '비교 기간(12월) 합계에 퇴사자 활동 유지');
  ok(E.score_avg[PV] === E0.score_avg[PV] && E.score_avg_core[PV] === E0.score_avg_core[PV] && E.case_avg_core[PV] === E0.case_avg_core[PV], '비교 기간(12월) 1인당은 퇴사자를 넣어 계산(분모 4·3명)');
  ok(jan.company.score[PR] === noL.company.score[PR] && near(jan.company.score_avg[PR], jan.company.score[PR] / 5), 'FSG 1인당 분모 6 → 5명');
  /* 직급 보정 지수: 퇴사자(0점)가 T1 중앙값에서 빠진다 */
  { const sc = n => jan.person[n].score[PR], md = (sc('테스트C') + sc('테스트F')) / 2;   /* T1 = 테스트C·테스트F(퇴사자 테스트D 제외) */
    ok(near(jan.person['테스트C'].grade_index[PR], sc('테스트C') / md * 100) && jan.person['테스트C'].grade_index[PR] !== noL.person['테스트C'].grade_index[PR], '직급 중앙값에서 퇴사자 제외'); }
  /* 거래처 → 팀 배정·재방문율·FTFR 은 명단 전체 기준 그대로 */
  ok(JSON.stringify(jan.revisit) === JSON.stringify(noL.revisit), '재방문율·FTFR·거래처 팀 배정은 퇴사자 처리와 무관');
  /* 다른 팀은 영향 없음 */
  { const w = t => JSON.stringify(Object.assign({}, t, { index_avg: null }));   /* 직급 보정 지수는 FSG 같은 직급 중앙값이라 다른 팀도 바뀌는 게 맞음 */
    ok(w(jan.team['FS WEST']) === w(noL.team['FS WEST']), '다른 팀 인원·합계·1인당은 그대로'); }

  /* 명단에서 지워 버리면(잘못된 방법) 비교 기간 합계와 거래처 팀 배정이 흔들린다 — 이 방법을 쓰지 않는 이유 */
  const cut = buildProdData(raw, ROSTER.filter(r => r[0] !== '테스트D'), { teams: TEAMS, gradeNow, exclAvg, sel: ['2027-01'], cmp: ['2026-12'], trend: [], labels: {} });
  ok(cut.team['FS EAST'].score[PV] < E.score[PV], '명단에서 지우면 비교 기간(12월) 합계가 줄어듦 — opt.left 는 유지');
}

/* ② 대시보드 rosterFor·rosterNow (fsg-kpi.html 의 같은 줄을 떼어 가명 명단으로) */
{
  const a = html.indexOf('const kstDay='), b = html.indexOf('const rosterNow=');
  ok(a > 0 && b > a, 'fsg-kpi.html 에 퇴사자 도우미(kstDay~rosterNow)가 있어야 함');
  const code = html.slice(a, html.indexOf('\n', b));
  const api = new Function('ROSTER', 'LEFT', code + '\nreturn {leftBy,monthsStart,rosterFor,rosterOn,rosterNow};')(ROSTER, LEFT);
  ok(api.monthsStart(['2026-12', '2026-10', '2026-11']) === '2026-10-01', '기간 시작일 = 가장 이른 달 1일');
  ok(!api.leftBy('테스트D', '2026-12-24') && api.leftBy('테스트D', '2026-12-25'), '마지막 근무일까지는 재직, 다음 날부터 퇴사');
  ok(api.rosterFor(['2026-11']).length === 6 && api.rosterFor(['2026-12']).length === 6, '퇴사 전·퇴사일이 든 달: 6명');
  ok(api.rosterFor(['2027-01']).length === 5 && api.rosterFor(['2027-01', '2027-02', '2027-03']).length === 5, '퇴사 다음 달·분기: 5명');
  ok(api.rosterFor(['2026-10', '2026-11', '2026-12']).length === 6 && api.rosterFor(rangeFy(2026)).length === 6, '퇴사일이 든 분기·회계연도: 포함');
  ok(api.rosterOn(null).length === 6, '기간 없음: 전원');
  function rangeFy(fy) { const o = []; for (let i = 0; i < 12; i++) { const m = 4 + i, y = fy + (m > 12 ? 1 : 0); o.push(y + '-' + String(((m - 1) % 12) + 1).padStart(2, '0')); } return o; }
}

/* ③ 보고서 엔진 — 팀별 인원·1인당(③ 팀별 실적)과 부서원 KPI 가 같은 규칙 */
{
  const gone = n => n === '테스트D';
  ok(rosterInfo(ROSTER).teamInfo['FS EAST'].count === 4 && rosterInfo(ROSTER, gone).teamInfo['FS EAST'].count === 3 && rosterInfo(ROSTER, gone).map['테스트D'], 'rosterInfo: 인원에서만 빼고 map 에는 남김');
  const opt = p => ({ raw, roster: ROSTER, period: p, cut: '2027-01-31', teams: TEAMS, left: LEFT });
  const row = (r, t) => r.team.rows.find(x => x.team === t);
  const jan = buildReport(opt('2027-01')), jan0 = buildReport(Object.assign(opt('2027-01'), { left: {} })), dec = buildReport(opt('2026-12'));
  ok(row(jan, 'FS EAST').count === 3 && row(jan0, 'FS EAST').count === 4 && row(dec, 'FS EAST').count === 4, '월간보고 팀 인원: 1월 3명 · 12월 4명');
  ok(row(jan, 'FS EAST').sum === row(jan0, 'FS EAST').sum && Math.abs(row(jan, 'FS EAST').perHead - row(jan, 'FS EAST').sum / 3) < 0.051, '월간보고 1인당 분모 3명(합계는 그대로)');
  ok(jan.team.unmapped === 0 && dec.team.unmapped === 0, '퇴사자의 지난 활동이 「로스터 미매핑」으로 빠지지 않음');
  const q = buildReport(Object.assign(opt('2026-10~2026-12'), {}));
  ok(row(q, 'FS EAST').count === 4, '퇴사일이 든 여러 달 기간: 포함');
  /* 부서원 KPI(peopleKpi) = 대시보드 buildProdData 와 같은 값 */
  const pk = buildReport(Object.assign(opt('2027-01'), { prod: { office: {}, gradeHist: [], newbie: [], left: LEFT }, left: undefined })).peopleKpi;
  const dash = run(['2027-01'], ['2026-12'], LEFT);
  ok(pk.people === Object.keys(dash.person).filter(n => dash.person[n].score[PR] > 0).length && !pk.top.some(x => x.name === '테스트D'), '부서원 KPI 순위에 퇴사자 없음(퇴사 다음 달)');
}

/* ④ 직원용 사본: 퇴사자 번호는 마지막 근무일 뒤 기록을 받지 않고, 사본 명단에 퇴사일이 붙는다 */
{
  let s = 7; const rnd = n => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; a[i] = s & 255; } return a; };
  /* 같은 묶음(EAST·T1·일반)에 퇴사자 포함 2명 */
  const B = SC.staffBundle({ raw, roster: ROSTER, office: {}, newbie: [], left: LEFT, encodeAct: PD.encodeAct, rnd, made: 'x' });
  const ids = Object.keys(B.ros.left);
  ok(ids.length === 1 && B.ros.left[ids[0]] === '2026-12-24' && !/테스트/.test(JSON.stringify(B)), '사본: 퇴사일은 번호로만, 이름 없음');
  const rows = PD.rowsOfAct(B.act), cutT = Date.UTC(2026, 11, 25);
  ok(!rows.some(r => r.t >= cutT && (r.own === ids[0] || String(r.att).split(';').includes(ids[0]))), '사본: 퇴사자 번호에 마지막 근무일 뒤 기록 없음');
  ok(rows.filter(r => r.t >= cutT).every(r => r.own && r.own !== '~other'), '사본: 퇴사 뒤 기록이 「명단 밖」으로 새지 않음');
  const B0 = SC.staffBundle({ raw, roster: ROSTER, office: {}, newbie: [], encodeAct: PD.encodeAct, rnd: (s = 7, rnd), made: 'x' });
  ok(Object.keys(B0.ros.left).length === 0, '사본: 퇴사자가 없으면 left 비어 있음');
  /* 사본으로 계산해도 1월 EAST 인원은 3명 */
  const P = buildProdData(rows, B.ros.roster, { teams: TEAMS, sel: ['2027-01'], cmp: ['2026-12'], trend: [], labels: {}, left: B.ros.left });
  ok(P.team['FS EAST'].members.length === 3, '사본 계산: 퇴사 다음 달 인원 3명');
}

/* ⑥ 기간마다 인원이 다를 때의 가중 평균·직원용 분모(리뷰 지적 2건 회귀) — 비교 기간 EAST 2명 각 1건 · WEST 1명 3건, 선택 기간 전에 EAST 1명 퇴사 */
{
  const { sliceFunction } = require('../fsg-report/tools/extract-kpi-core');
  const R6 = [['테스트갑', 'FS EAST', 'T1'], ['테스트을', 'FS EAST', 'T1'], ['테스트병', 'FS WEST', 'T1']], L6 = { '테스트을': '2026-12-31' };
  const raw6 = [rec('테스트갑', T(2026, 12, 3), '고장 수리', '병원1'), rec('테스트을', T(2026, 12, 4), '고장 수리', '병원2'),
    rec('테스트병', T(2026, 12, 5), '고장 수리', '병원3'), rec('테스트병', T(2026, 12, 8), '고장 수리', '병원3'), rec('테스트병', T(2026, 12, 9), '고장 수리', '병원3'),
    rec('테스트갑', T(2027, 1, 5), '고장 수리', '병원1'), rec('테스트병', T(2027, 1, 6), '고장 수리', '병원3')];
  const opt6 = left => ({ teams: TEAMS, gradeNow: Object.fromEntries(R6.map(r => [r[0], r[2]])), exclAvg: [], sel: ['2027-01'], cmp: ['2026-12'], trend: [], labels: {}, left });
  const P6 = buildProdData(raw6, R6, opt6(L6)), P60 = buildProdData(raw6, R6, opt6());
  ok(P6.team['FS EAST'].n_core === 1 && P6.team['FS EAST'].n_core_p[PR] === 1 && P6.team['FS EAST'].n_core_p[PV] === 2 && P6.team['FS EAST'].n_p[PV] === 2 && P6.company.n_p[PR] === 2 && P6.company.n_p[PV] === 3, '기간별 인원(n_p·n_core_p) 보존');
  ok(JSON.stringify(buildProdData(raw6, R6, opt6({}))) === JSON.stringify(P60), 'left 없음 = left {} (글자 그대로)');
  /* 지적 1: Overview FSG 1인당 = 팀 값의 인원 가중 평균(renderOverview 의 wavg 를 떼어 씀) */
  const ov = html.slice(html.indexOf('function renderOverview('));
  const wl = ov.slice(ov.indexOf('  function wavg('), ov.indexOf('\n', ov.indexOf('  function wavg(')));
  const wavgOf = D => new Function('DATA', 'top', wl + '\nreturn wavg;')(D, TEAMS);
  const w = wavgOf(P6);
  ok(near(w('case_avg_core', PV), 5 / 3) && near(w('case_avg_core', PR), 1), 'FSG 1인당 처리 건수: 비교 기간 5/3(그 기간 인원 3명), 선택 기간 1 — 받은 값 ' + w('case_avg_core', PV));
  ok(near(wavgOf(P60)('case_avg_core', PV), 5 / 3), '퇴사자 없을 때도 같은 값');
  /* 지적 2: 직원용 화면 staffScrub — 단위 합계 ÷ 그 기간 인원 = 원본 값 */
  const W6 = { months: ['2026-12', '2027-01'], rev: '', u: {} };
  ['FS WEST', 'FS EAST'].forEach(u => { W6.u[u] = { a: [0, 0], c: [0, 0] }; });
  ['2026-12', '2027-01'].forEach((m, i) => { const Q = buildProdData(raw6, R6, Object.assign(opt6(L6), { sel: [m], cmp: [] }));
    Object.keys(Q.person).forEach(n => { const u = Q.person[n].team, v = Q.person[n].score[PR] || 0; W6.u[u].a[i] += v; W6.u[u].c[i] += v; }); });
  const scrub = new Function('STAFF_SW', 'WGT_REV', 'PROD_UNITS', 'ROSTER', sliceFunction(html, 'staffHasScore') + '\n' + sliceFunction(html, 'staffScrub') + '\nreturn staffScrub;');
  const S6 = JSON.parse(JSON.stringify(P6)); S6.sel_months = ['2027-01']; S6.cmp_months = ['2026-12'];
  scrub(W6, '', TEAMS, R6)(S6);
  ['score_avg', 'score_avg_core'].forEach(k => ok(near(S6.team['FS EAST'][k][PV], P6.team['FS EAST'][k][PV]) && near(S6.team['FS EAST'][k][PR], P6.team['FS EAST'][k][PR]), '직원용 EAST ' + k + ' = 원본(비교·선택 기간)'));
  ok(near(S6.company.score_avg[PV], P6.company.score_avg[PV]) && near(S6.company.score_avg[PR], P6.company.score_avg[PR]), '직원용 FSG 1인당 = 원본(비교 ' + P6.company.score_avg[PV] + ' / 받은 값 ' + S6.company.score_avg[PV] + ')');
}

/* ⑦ 직원용 사본의 관리표 담당자·직급 번호도 퇴사 상태를 지킨다(리뷰 지적 회귀) — 같은 사무소·분류에 퇴사자·재직자, 담당 지정은 오늘 기준(eqBase·rosterNow) */
{
  const R7 = [['테스트가', 'FS EAST', 'T3'], ['테스트나', 'FS EAST', 'T1'], ['테스트다', 'FS WEST', 'T2']], L7 = { '테스트나': '2026-12-24' };
  const row = (n, a, e) => [n, a, '서울', e, 0, 0, 0, e, 0, 0, 0, { XN: e }];
  const eqRows = [row('테스트가', '가병원', 4), row('테스트가', '나병원', 6), row('테스트나', '다병원', 3), row('테스트나', '라병원', 7), row('테스트다', '마병원', 5), row('', '바병원', 2)];
  const a = html.indexOf('const EQB_FLD='), b = html.indexOf('function eqOutside(');
  const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  const eqBaseOf = (ro, left, rows) => new Function('ROSTER', 'LEFT', 'EQ_FIELD', 'EQD', 'today',
    'const rosterNow=()=>ROSTER.filter(r=>!(LEFT[r[0]]&&today>LEFT[r[0]])); const wlTeam=n=>{ const r=ROSTER.find(x=>x[0]===n); return r?r[1]:null; };' + html.slice(a, b) + '; return eqBase();')(ro, left, { XN: 'CBC' }, { made: 'x', rows }, today);
  const B0 = eqBaseOf(R7, L7, eqRows);
  ok(B0.asg === 15 && B0.un === 12 && B0.fldTeam.CBC['FS EAST'] === 10, '원본: 퇴사자 장비는 담당 미지정');
  const gradeMix = (ro, left) => ro.filter(r => !(left[r[0]] && today > left[r[0]])).map(r => r[1] + r[2]).sort().join();
  let bad = 0, badG = 0;
  for (let seed = 1; seed <= 30; seed++) {
    let x = seed; const rnd = n => { const u = new Uint8Array(n); for (let i = 0; i < n; i++) { x = (x * 16807) % 2147483647; u[i] = x & 255; } return u; };
    const B = SC.staffBundle({ raw: [], roster: R7, office: {}, newbie: [], left: L7, encodeAct: PD.encodeAct, rnd, eq: { rows: eqRows, src: 's', made: 'x' }, made: 'x' });
    const S = eqBaseOf(B.ros.roster, B.ros.left, B.eq.rows);
    if (S.asg !== B0.asg || S.un !== B0.un || JSON.stringify(S.fldTeam) !== JSON.stringify(B0.fldTeam)) bad++;
    if (gradeMix(B.ros.roster, B.ros.left) !== gradeMix(R7, L7)) badG++;
  }
  ok(bad === 0, '직원용 관리표: 담당 지정·미지정·팀별 장비가 원본과 같음(30회 중 다른 결과 ' + bad + '회)');
  ok(badG === 0, '직원용 명단: 퇴사 뒤 팀 직급 구성이 원본과 같음(30회 중 다른 결과 ' + badG + '회)');
}

/* ⑧ 퇴사 표기(칩·설명 문구) — 선택 기간 안에 마지막 근무일이 있거나 선택·비교 기간 인원이 달라질 때만, 이름 없이 */
{
  const a8 = html.indexOf('const kstDay='), b8 = html.indexOf('function leftChipHtml(');
  const code = html.slice(a8, html.indexOf('\n', b8));
  const R8 = [['테스트가', 'FS CENTRAL', 'T3'], ['테스트나', 'FS CENTRAL', 'T1'], ['테스트다', 'FS CENTRAL', 'T1'], ['테스트라', 'FS WEST', 'T2'], ['테스트마', 'FS WEST', 'T1']];
  const O8 = { '테스트가': '광주', '테스트나': '광주', '테스트다': '대전' };
  const shiftMonth = (mk, n) => { let [y, m] = mk.split('-').map(Number); m += n; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return y + '-' + String(m).padStart(2, '0'); };
  const mkApi = left => new Function('ROSTER', 'LEFT', 'OFFICE', 'TEAMS', 'PROD_UNITS', 'shiftMonth', code + '\nreturn {leftNote,leftNotes,leftChipHtml};')(R8, left, O8, ['FS WEST', 'FS EAST', 'FS CENTRAL', 'FS SOUTH'], ['FS WEST', 'FS EAST', 'FS CENTRAL 대전', 'FS CENTRAL 광주', 'FS SOUTH 부산', 'FS SOUTH 대구'], shiftMonth);
  const A = mkApi({ '테스트나': '2026-12-24' });
  const fy = y => { const o = []; for (let i = 0; i < 12; i++) o.push(shiftMonth(y + '-04', i)); return o; };
  ok(Object.keys(A.leftNotes(['2026-11'], ['2026-10'])).length === 0 && Object.keys(A.leftNotes(['2026-10', '2026-11'], ['2026-08', '2026-09'])).length === 0, '퇴사 영향 없는 기간(10~11월): 표기 없음');
  ok(Object.keys(A.leftNotes(['2027-02'], ['2027-01'])).length === 0, '퇴사 뒤 두 기간 모두 제외(2월 vs 1월): 표기 없음');
  const dec = A.leftNotes(['2026-12'], ['2026-11']);
  ok(Object.keys(dec).sort().join() === 'FS CENTRAL,FS CENTRAL 광주,FSG' && dec.FSG.n === 1 && !dec.FSG.chg, '퇴사일이 든 달: FSG·CENTRAL·광주에만, 인원 변화 없음');
  ok(dec['FS CENTRAL 광주'].text === '12/24 퇴사 1명 — 2027-01부터 인원·1인당 값에서 제외. 퇴사 전 실적은 그대로 포함', '문구(날짜는 LEFT 에서): ' + dec['FS CENTRAL 광주'].text);
  const jan = A.leftNotes(['2027-01'], ['2026-12']);
  ok(jan['FS CENTRAL 광주'] && jan['FS CENTRAL 광주'].chg && /비교 기간과 인원이 달라/.test(jan.FSG.text) && !jan['FS CENTRAL 대전'] && !jan['FS WEST'], '퇴사 다음 달(비교 12월): 인원 변화 표기, 다른 사무소·팀은 없음');
  ok(/^2026\/12\/24 퇴사 1명/.test(jan.FSG.text), '선택 기간과 연도가 다르면 연도까지');
  ok(A.leftNote('FS CENTRAL', ['2027-01', '2027-02', '2027-03'], ['2026-10', '2026-11', '2026-12']).chg && A.leftNote('FSG', fy(2026), fy(2025)) && !A.leftNote('FSG', fy(2026), fy(2025)).chg, '분기(인원 변화)·회계연도(기간 안 퇴사) 판정');
  ok(A.leftNote('FS CENTRAL', ['2027-01'], []) === null && A.leftNote('FS CENTRAL', ['2026-12'], []).n === 1, '비교 기간 없음: 기간 안 퇴사만');
  /* 여러 명·여러 날짜 */
  const B = mkApi({ '테스트나': '2026-12-24', '테스트가': '2026-12-31', '테스트마': '2027-01-15' });
  const bj = B.leftNotes(['2027-01'], ['2026-12']);
  ok(bj['FS CENTRAL 광주'].n === 2 && /12\/24 퇴사 1명\(2027-01부터 제외\), 2026\/12\/31 퇴사 1명|12\/24 퇴사 1명/.test(bj['FS CENTRAL 광주'].text) && bj['FS WEST'].n === 1 && bj.FSG.n === 3, '여러 명: 단위별 인원 수(광주 2·WEST 1·FSG 3)');
  ok(Object.values(bj).every(v => !/테스트/.test(v.text)), '문구에 이름 없음');
  const chip = A.leftChipHtml(jan.FSG);
  ok(/class="lftchip"/.test(chip) && />퇴사 1<\/span>$/.test(chip) && !/테스트/.test(chip) && A.leftChipHtml(null) === '', '칩: 「퇴사 N」, 이름 없음, 해당 없으면 빈 문자열');
  ok(Object.keys(mkApi({}).leftNotes(['2027-01'], ['2026-12'])).length === 0, '퇴사자 없으면 표기 없음');
  /* 붙인 곳 */
  ok(/left_note:leftNotes\(S\.sel,S\.cmp\)/.test(html), '부서원 계산 결과에 표기 정보(선택·비교 기간 기준)');
  ok((html.match(/leftChipHtml\(\(PROD\.left_note\|\|\{\}\)/g) || []).length >= 4 && /leftChipHtml\(LN\[t\]\)/.test(html) && /leftChipHtml\(LNW\[u\]\)/.test(html) && /leftChipHtml\(\(P\.left_note\|\|\{\}\)\.FSG\)/.test(html), 'Organization 표·보고서 2쪽·팀 구성 카드·Workload 사무소 표·전기 대비 증감 표에 칩');
}

/* ⑤ 상수 표기 — 보고서 엔진·PC 올리기가 정규식으로 읽는다 */
{
  ok(/^const LEFT=\{[^}\n]*\};$/m.test(html), 'fsg-kpi.html: const LEFT={…}; 한 줄');
  ok(/const ROSTER = \[/.test(html) && /const OFFICE = \{/.test(html) && /const GRADE_HIST=\[/.test(html) && /const NEWBIE=\[/.test(html), 'ROSTER·OFFICE·GRADE_HIST·NEWBIE 표기 유지');
  const L = require('../fsg-report/report-data').loadProdConsts().left;
  ok(L && typeof L === 'object' && Object.values(L).every(d => /^\d{4}-\d\d-\d\d$/.test(d)), '보고서 엔진이 LEFT 를 읽음(날짜 형식 YYYY-MM-DD)');
  ok(/left: ?LEFT/.test(html.slice(html.indexOf('function prodOpts('), html.indexOf('function ensureProd('))), '대시보드 부서원 계산에 left 전달');
  ok(/rosterNow\(\)/.test(html.slice(html.indexOf('function renderOrg('), html.indexOf('function renderOrg(') + 2000)), '팀 구성 카드 = 현재 인원(rosterNow)');
}

console.log('test_left: OK (' + pass + '개 확인 — 퇴사일 기준: 퇴사 전·퇴사일 포함 기간은 포함, 다음 날 이후 시작 기간은 인원·1인당·사람 목록에서 제외, 합계·거래처 배정 유지)');
