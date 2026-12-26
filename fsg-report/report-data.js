#!/usr/bin/env node
/* FSG 월간·분기 보고서 데이터 — CRM 내보내기 xlsx에서 바로 계산한다 (Google Sheets 불필요).
 *
 *   node fsg-report/report-data.js --period 2026-09 --dir "C:\Users\me\Google Drive\CRM_원본"
 *   node fsg-report/report-data.js --period FY2026Q2 --activity "2. 모든 약속_활동 2026_10_12.xlsx" --out out
 *
 * 옵션
 *   --period   2026-09 | 2026-07~2026-09 | FY2026Q2   (필수)
 *   --dir      CRM 파일 폴더. 파일명으로 종류를 구분해 가장 최신(파일명 날짜 → 수정 시각)을 쓴다. 활동 파일이 같은 날짜로 여럿이면 시작 시간 범위로 판정한다 — 이어 붙으면(40,000행 상한 → 기간 나눠 내보내기) 합치고, 같은 기간을 다시 내보낸 것이면 가장 새 파일 하나만 쓴다
 *   --activity 「2. 모든 약속_활동 …xlsx」 직접 지정 (--dir 보다 우선)
 *   --serial   「Serial No …xlsx」 자산대장 (가동 장비 기준 지표: 운영건전성·집중관리대상). --dir 에 있으면 자동
 *   --calendar 설치 공유캘린더 내보내기 「시스템설치_공유캘린더_YYYYMMDD.xlsx」 (4장 설치 현황). --dir 에 있으면 자동
 *   --roster   로스터 CSV(fsg-roster 형식: 번호,팀,직급,성명,…). 없으면 ../fsg-kpi.html 의 ROSTER 상수(대시보드와 같은 명단)
 *   --eq       「FSG_FSR_담당기관관리표_YYYYMMDD_정리본.xlsx」 FSR 담당기관 관리표 정리본(담당 장비, 「담당기관 마스터」 시트의 수식 계산값). --dir 에 있으면 자동.
 *              없거나 못 읽으면 json 의 peopleKpi.units.equip 은 비고 meta.warnings 에 이유만 남긴다(멈추지 않는다). 담당자·기관명이 있어 Drive 로 올리지 않는다
 *   --weights  KPI 가중치 설정(대시보드 「가중치 설정」에서 바꾼 값). 기본 = Firebase(kpi-dashboard/weights)에서 읽음(익명 로그인, 읽기만).
 *              파일 경로(대시보드 저장 형식 {items:{'2026-12':{score,grade}}} 또는 [{from,score,grade}]) 를 주면 그 파일, none 이면 코드 기본값만.
 *              못 읽으면 기본값으로 계산하고 meta.warnings 에 남긴다(환경변수 FSG_NO_NET=1 이면 읽지 않음 — 테스트용)
 *   --cut      CRM 추출일 YYYY-MM-DD. 없으면 활동 파일명의 날짜, 그것도 없으면 오늘. 그 뒤로 잡힌 예정 약속을 뺀다
 *   --out      출력 폴더(기본 fsg-report/out). report-data_<기간>.json 과 검산_<기간>.xlsx 를 쓴다
 *
 * 출력 숫자는 월간보고 시트의 정제 탭(KPI · KPI월별추이 · 팀별실적 · 케이스분석 · 트렌드비교 · 수도권 · 엔지니어생산성 · 병원TOP5 ·
 * 반복고장TOP5 · 장애요인TOP4 · 장비군에러율 · 운영건전성 · 집중관리대상)과 같은 기준이다. 설치 현황(캘린더 기준)만 남았다. */
'use strict';
const fs = require('fs'), path = require('path');
const XLSX = require('xlsx');
const R = require('./lib/read-crm');
const { buildReport } = require('./lib/report-core');
const { parsePeriod } = require('./lib/period');
const INS = require('./lib/install');
const EQC = require('./equip-core');
const { buildCheckWorkbook } = require('./lib/write-check');

function args(argv) {
  const o = {}; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) { const k = a.slice(2); const v = argv[i + 1]; if (v === undefined || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; } } }
  return o;
}
function loadRosterCsv(p) {
  const txt = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''), lines = txt.split(/\r?\n/).filter(l => l.trim());
  const head = lines[0].split(','), iT = head.indexOf('팀'), iG = head.indexOf('직급'), iN = head.indexOf('성명');
  if (iT < 0 || iG < 0 || iN < 0) throw new Error('로스터 CSV에 팀·직급·성명 열이 있어야 합니다: ' + p);
  return lines.slice(1).map(l => l.split(',')).filter(c => c[iN]).map(c => [c[iN].trim(), c[iT].trim(), c[iG].trim()]);
}
function loadRosterFromDashboard() {
  const html = path.join(__dirname, '..', 'fsg-kpi.html');
  const src = fs.readFileSync(html, 'utf8'), m = src.match(/const ROSTER = (\[[\s\S]*?\]\]);/);
  if (!m) throw new Error('fsg-kpi.html 에서 ROSTER 상수를 찾지 못했습니다');
  return JSON.parse(m[1]);
}
/* 대시보드 부서원 KPI 탭과 같은 점수를 내기 위한 상수(거점·진급 이력·신입·퇴사자) — fsg-kpi.html 에서 그대로 읽는다 */
function loadProdConsts() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'fsg-kpi.html'), 'utf8'), grab = re => { const m = src.match(re); return m ? m[1] : null; };
  const office = grab(/const OFFICE = (\{[\s\S]*?\});/), gh = grab(/const GRADE_HIST=(\[[\s\S]*?\]\]);/), nb = grab(/const NEWBIE=(\[[^\]]*\]);/), lf = grab(/^const LEFT=(\{[^}\n]*\});/m);
  return { office: office ? eval('(' + office + ')') : {}, gradeHist: gh ? eval('(' + gh + ')') : [], newbie: nb ? eval(nb) : [], left: lf ? eval('(' + lf + ')') : {} };
}
/* 가중치 설정 → [{from,score,grade}] (시작월 순). 대시보드가 저장한 모양과 배열 모양을 모두 받는다 */
function parseWeights(w) {
  if (!w) return [];
  const list = Array.isArray(w) ? w : Object.keys(w.items || {}).map(k => Object.assign({ from: k }, w.items[k]));
  return list.filter(x => x && /^\d{4}-(0[1-9]|1[0-2])$/.test(x.from)).map(x => ({ from: x.from, score: x.score || {}, grade: x.grade || {} })).sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : 0);
}
async function loadWeightSettings(o) {
  if (o.weights === 'none' || process.env.FSG_NO_NET === '1') return { list: [], source: '기본값(코드)', warn: null };
  if (typeof o.weights === 'string' && o.weights !== 'firebase') {
    try { return { list: parseWeights(JSON.parse(fs.readFileSync(o.weights, 'utf8').replace(/^\uFEFF/, ''))), source: path.basename(o.weights), warn: null }; }
    catch (e) { throw new Error('--weights 파일을 읽지 못했습니다: ' + e.message); }
  }
  const html = fs.readFileSync(path.join(__dirname, '..', 'fsg-kpi.html'), 'utf8'), g = k => (html.match(new RegExp("const " + k + " = '([^']*)'")) || [])[1];
  const url = g('FIREBASE_URL'), key = require('./server-key').serverKey(g('FIREBASE_API_KEY')), dp = g('DATA_PATH') || 'kpi-dashboard';
  try {
    const a = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + key, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }), signal: AbortSignal.timeout(15000) });
    if (!a.ok) throw new Error('익명 로그인 ' + a.status);
    const tok = (await a.json()).idToken;
    const r = await fetch(url.replace(/\/$/, '') + '/' + dp + '/weights.json?auth=' + tok, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error('읽기 ' + r.status);
    return { list: parseWeights(await r.json()), source: 'Firebase kpi-dashboard/weights', warn: null };
  } catch (e) {
    return { list: [], source: '기본값(코드)', warn: '가중치 설정을 읽지 못해 기본값(코드)으로 계산했습니다 — 대시보드 점수와 다를 수 있음(' + e.message + '). 화면에서 가중치를 바꿨다면 --weights 파일을 지정하거나 네트워크를 확인하세요' };
  }
}
async function main() {
  const o = args(process.argv.slice(2));
  if (!o.period || o.help) { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^\/\*|^ \* ?/gm, '')); process.exit(o.period ? 0 : 1); }
  const period = parsePeriod(o.period);
  let actPath = o.activity, serPath = o.serial, picked = null;
  if (!actPath || (!serPath && o.dir)) {
    if (!o.dir && !actPath) throw new Error('--activity 파일 또는 --dir 폴더 중 하나는 필요합니다');
    if (o.dir) {
      picked = R.pickLatest(o.dir);
      if (!actPath) { if (!picked.ACT) throw new Error('폴더에서 활동 파일(이름에 "약속_활동")을 찾지 못했습니다: ' + o.dir); actPath = picked.ACT.path; }
      if (!serPath && picked.SER) serPath = picked.SER.path;
    }
  }
  let calPath = o.calendar, eqPath = o.eq && o.eq !== true ? o.eq : null;
  if (o.dir) { picked = picked || R.pickLatest(o.dir);
    if (!calPath && picked.CAL) calPath = picked.CAL.path;
    if (!eqPath && picked.EQ) eqPath = picked.EQ.path;
  }
  const table = p => { const t = R.xlsxRows(fs.readFileSync(p), null); if (!t) throw new Error('읽을 수 없습니다: ' + p); return t; };
  const rosterSrc = o.roster ? path.resolve(o.roster) : 'fsg-kpi.html ROSTER';
  const roster = o.roster ? loadRosterCsv(o.roster) : loadRosterFromDashboard();
  const cut = o.cut || R.fileDateKey(path.basename(actPath)) || null;
  const actFiles = (!o.activity && picked && picked.ACT_ALL && picked.ACT_ALL.length > 1) ? picked.ACT_ALL : [{ path: actPath, name: path.basename(actPath), mtime: fs.statSync(actPath).mtimeMs }];
  const act = R.loadActivity(actFiles);
  const serial = serPath ? R.parseSerial(fs.readFileSync(serPath)) : null;
  const calendar = calPath ? INS.readCalendarRows(table(calPath), R.toMs) : null;
  const prod = o.roster ? null : loadProdConsts();
  const wset = prod ? await loadWeightSettings(o) : { list: [], source: '', warn: null };
  if (prod) prod.weights = wset.list;
  /* 담당 장비(관리표 정리본) — 못 읽어도 보고서 전체는 만든다: 이유를 meta.warnings 에 남기고 equip 은 비운다 */
  const warnings = wset.warn ? [wset.warn] : []; let equip = null;
  if (!prod) { /* --roster 로 명단을 따로 준 경우 부서원 KPI 를 계산하지 않으므로 담당 장비도 생략 */ }
  else if (!eqPath) warnings.push('관리표 없음 — 담당 장비 생략(폴더에 「…담당기관관리표…정리본.xlsx」가 없음)');
  else { try { equip = EQC.parseEq(fs.readFileSync(eqPath), path.basename(eqPath)); } catch (e) { warnings.push('관리표를 읽지 못함 — 담당 장비 생략: ' + e.message); } }
  const left = (prod || loadProdConsts()).left;   /* 퇴사자(마지막 근무일) — 보고 기간 시작 전에 퇴사한 사람은 인원·1인당 분모에서 뺀다 */
  const rep = buildReport({ raw: act.rows, roster, period, cut, serial, calendar, prod, equip, left });
  rep.meta.warnings = (rep.meta.warnings || []).concat(warnings, equip ? ['담당 장비는 현재 관리표 기준(' + equip.src + ') — 과거 기간과 시점이 다름'] : []);
  rep.meta.inputs = { equip: !!equip };
  if (prod) rep.meta.weights = { source: wset.source, from: wset.list.map(x => x.from) };
  /* 덱 10장 「8월 대비」 등 전월 비교용: 같은 입력으로 전월(한 달) 기준을 한 번 더 계산해 필요한 부분만 붙인다 */
  if (period.months.length === 1) {
    const pm = require('./lib/period').prevMonth(period), pp = parsePeriod(pm.y + '-' + String(pm.m).padStart(2, '0'));
    const pr = buildReport({ raw: act.rows, roster, period: pp, cut, serial, calendar: null, left });
    rep.prev = { label: pr.meta.period.label, kpi: pr.kpi, health: pr.health, fleet: pr.fleet, team: pr.team.rows.map(r => ({ team: r.team, pm: r.pm, as_: r.as_, sum: r.sum })) };
  }
  rep.meta.files = { activity: (act.used || [path.basename(actPath)]).join(' + '), serial: serPath ? path.basename(serPath) : '',
    calendar: calPath ? path.basename(calPath) : '',
    equip: equip ? path.basename(eqPath) : '',
    roster: path.basename(rosterSrc), header: { hasAtt: act.hasAtt, hasFormType: act.hasFormType } };

  const out = path.resolve(o.out || path.join(__dirname, 'out')); fs.mkdirSync(out, { recursive: true });
  const stem = rep.meta.period.key.replace(/[^\w가-힣~-]/g, '_');
  fs.writeFileSync(path.join(out, 'report-data_' + stem + '.json'), JSON.stringify(rep, null, 2));
  XLSX.writeFile(buildCheckWorkbook(rep), path.join(out, '검산_' + stem + '.xlsx'));

  const k = rep.kpi, m = rep.meta;
  console.log(`[${m.period.label}] 활동 ${rep.meta.files.activity} · 추출일 ${cut || '(오늘)'} · 로스터 ${path.basename(rosterSrc)}` + (act.merged ? ` · 활동 파일 ${act.merged}개 합침(똑같은 행 ${act.dup}개 제외)` : '') + (act.superseded && act.superseded.length ? ` · ⚠ 같은 기간을 다시 내보낸 파일 ${act.superseded.length}개는 쓰지 않음(최신 파일만 사용): ${act.superseded.join(', ')}` : ''));
  console.log(`행 ${m.rows.raw} → 예정 제외 ${m.excluded.future} · 시각 없음 ${m.excluded.notime} · 취소 ${m.excluded.cancel} · 온라인 정기점검 ${m.excluded.online} → 집계 ${m.rows.counted}` + (act.hasAtt ? '' : '  ⚠ 필수 참석자 열 없음(담당자만 인정)'));
  console.log(`FSG  FTFR ${k.ftfr}% · 재방문율 ${k.revisitRate}% · MTTR ${k.mttr}분 · 예방정비지수 ${k.pmRatio}% · 고장수리 ${k.repairCount} · PM ${k.pmCount} · 재방문(FTFR 실패) ${k.revisitCount}`);
  k.teams.forEach(t => console.log(`  ${t.team.padEnd(10)} FTFR ${t.ftfr ?? '-'} · 재방문율 ${t.revisit ?? '-'} · MTTR ${t.mttr ?? '-'}`));
  rep.team.rows.forEach(r => console.log(`  ${r.team.padEnd(10)} 인원 ${r.count} · PM ${r.pm} · A/S ${r.as_} · 설치 ${r.inst}` + (rep.team.instSource === 'CRM 활동' ? '(CRM 활동)' : `(캘린더 기준 기관 수 · 참고 CRM 활동 ${r.instCrm})`) + ` · 합계 ${r.sum} · 1인당 ${r.perHead}`));
  if (rep.team.unmapped) console.log(`  로스터에 없는 담당자 ${rep.team.unmappedPeople}명 · 활동 ${rep.team.unmapped}건 — 팀별 합계에서 제외 (이름은 검산 xlsx 「로스터미매핑」 탭 — 새 입사자면 로스터에 추가)`);
  const H = rep.health;
  console.log(H ? `가동 장비 ${H.activeCount}대 · PM 커버리지 ${H.pmCoverage}% · 점검 고르기 ${H.pmCV}% · 100대당 고장 ${H.per100}건 · MTBF ${H.mtbfDays == null ? '-' : H.mtbfDays + '일'} · 반복 고장 장비 ${H.chronicRatio}% · 집중관리 후보 ${rep.focus.candidateCount}곳`
    : '가동 장비 지표 없음 — Serial No 파일을 --serial 또는 --dir 로 주면 운영건전성·집중관리대상이 계산됩니다');
  const IB = rep.installBlock;
  if (IB) { const D = IB.detail; console.log(`설치(캘린더 기준): 작업 ${D.rows.length}건 · 단품 ${IB.install.total}대(캘린더 표기 ${IB.install.calUnits}) · System ${IB.systems.list.length}세트 · 캘린더 미등록 ${D.orphan.length}대 · 중복 제외 ${(D.dupOrphan || []).length}대 · 예정 ${D.tentative.length}건` + (IB.links.length ? ` · 이름 다른 짝 자동 연결 ${IB.links.length}건(검산 xlsx 「자동연결」)` : '') + (D.partSkipped ? ` · 부품 행 제외 ${D.partSkipped}` : '')); }
  else console.log(serial ? '설치 현황 없음 — 설치 공유캘린더 내보내기를 --calendar 또는 --dir 로 주면 4장 설치 현황이 계산됩니다' : '설치 현황 없음 — Serial No 파일과 설치 공유캘린더가 모두 필요합니다');
  const EQ = rep.peopleKpi && rep.peopleKpi.units && rep.peopleKpi.units.equip;
  if (EQ) { const T = EQ.total, sy = T.systems; console.log(`담당 장비(관리표 ${EQ.asOf || '날짜 미상'}): ${T.equip}대 · 기관 ${T.accounts}곳 · ${T.nPeople}명(팀장 제외, 팀장 포함 ${T.nPeopleInclLead}명) · 시스템 ${sy.blood + sy.urine + sy.coag}(혈액 ${sy.blood}·유린 ${sy.urine}·응고 ${sy.coag}) · 장비 100대당 처리 ${T.per100 ?? '-'}건(전월 ${T.per100Prev ?? '-'}) · 1인당 ${T.equipPerHead}대(팀장 제외 인원 기준, 팀장 포함 시 ${T.equipPerHeadInclLead}대)`
    + (EQ.unmatched.equip || EQ.unmatched.accounts ? ` · 로스터 밖 담당자의 장비 ${EQ.unmatched.equip}대·기관 ${EQ.unmatched.accounts}곳은 합계에서 빠짐` : '')); }
  const RDV = rep.repairDrivers;
  if (RDV) { const a = RDV.windows.pre, b = RDV.windows.post, d = RDV.increase, pm = x => x.bucketsPerMonth;
    console.log(`A/S 증가 요인(월평균 ${a.perMonth} → ${b.perMonth}건, ${d.deltaPct == null ? '-' : (d.deltaPct > 0 ? '+' : '') + d.deltaPct + '%'}): 개편 후 설치 12개월 이내 ${pm(b).install12} · 반복 고장 ${pm(b).repeat} · PM 후 30일 ${pm(b).pm30} · 그 외 ${pm(b).other}`
      + ` (개편 전 ${pm(a).install12}·${pm(a).repeat}·${pm(a).pm30}·${pm(a).other}) · PM 100건당 PM 후 30일 내 수리 ${a.pmFollow.per100Pm ?? '-'} → ${b.pmFollow.per100Pm ?? '-'}`);
    const gt = (RDV.groupsDetail || []).filter(g => g.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 4);
    if (gt.length) console.log('  장비군별 증가(월평균): ' + gt.map(g => `${g.family} +${g.delta}(${g.shareOfIncrease ?? '-'}%)`).join(' · ') + (RDV.otherModels && RDV.otherModels.length ? ` · 「기타」 안 ${RDV.otherModels.slice(0, 2).map(m => m.model + ' +' + m.delta).join(', ')}` : ''));
    const rw = (rep.meta.warnings || []).filter(w => /^repairDrivers/.test(w)); if (rw.length) console.log(`  repairDrivers 주의 ${rw.length}건 — json meta.warnings 참고`); }
  (rep.meta.warnings || []).filter(w => /관리표/.test(w) && !EQ).forEach(w => console.log('⚠ ' + w));
  console.log(`출력: ${out}`);
}
if (require.main === module) { main().catch(e => { console.error('오류:', e.message); process.exit(1); }); }
module.exports = { loadRosterCsv, loadRosterFromDashboard, loadProdConsts, parseWeights };
