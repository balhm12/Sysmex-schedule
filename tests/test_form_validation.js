/* 폼 기관명 입력 검증 — 패턴 시험
 *
 * 2026-12-12 에 기관명이 "@" 한 글자인 응답이 들어왔다(저점수 응답이라 어느 기관인지
 * 알아야 했는데, 설문에는 응답자를 특정할 수단이 없어 CRM 방문 기록을 뒤져야 했다).
 * 그래서 폼 기관명 칸에 "한글·영문 글자 3자 이상"을 요구한다.
 *
 * 이 시험이 지키는 것:
 *  1) 실제 기관명 표기(띄어쓰기·숫자·괄호·영문이 섞인 것)가 막히지 않을 것
 *     — 정상 응답이 막히면 응답 자체를 잃는다. 오입력 몇 건보다 그게 더 나쁘다.
 *  2) 글자가 3개가 안 되는 입력은 막힐 것
 *  3) Google Forms 는 RE2 를 쓰므로 미리보기(lookahead)·역참조를 쓰지 않을 것
 *  4) Contains(문자열 안에서 찾기)로 걸 것 — Matches(전체 일치)로 걸면 거의 모든
 *     정상 응답이 막힌다
 */
const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'apps-script', 'survey_analysis.gs');
const code = fs.readFileSync(SRC, 'utf8');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } };

/* ---------- 1. 있어야 할 것 ---------- */
['orgNameBadRows_', 'setOrgNameValidation'].forEach(f =>
  ok(code.indexOf('\nfunction ' + f + '(') !== -1, f + ' 가 없음'));

const pm = /^const ORG_NAME_PATTERN = '([^']+)';$/m.exec(code);
ok(!!pm, 'ORG_NAME_PATTERN 을 찾지 못함');
const PATTERN = pm[1];
const hm = /^const ORG_NAME_HELP = '([^']+)';$/m.exec(code);
ok(!!hm, 'ORG_NAME_HELP 를 찾지 못함');
ok(/3글자|3자/.test(hm[1]), '오류 문구에 글자 수 기준이 없음: ' + hm[1]);

/* 메뉴에서 부를 수 있어야 한다 */
const menu = /function onOpen\(\)[\s\S]*?addToUi\(\);/.exec(code);
ok(!!menu && menu[0].indexOf("'setOrgNameValidation'") !== -1, '메뉴에 setOrgNameValidation 이 없음');

/* ---------- 2. Forms 쪽 제약 ---------- */
ok(code.indexOf('requireTextContainsPattern(ORG_NAME_PATTERN)') !== -1,
  'Contains 가 아님 — Matches 로 걸면 전체 일치라 정상 응답이 막힌다');
ok(code.indexOf('requireTextMatchesPattern') === -1, 'Matches 를 쓰고 있음');
/* Google Forms 의 정규식은 RE2 라 미리보기·역참조를 지원하지 않는다 */
ok(!/\(\?[=!<]/.test(PATTERN), '패턴에 미리보기(lookahead)가 있음 — RE2 에서 동작하지 않는다: ' + PATTERN);
ok(!/\\[1-9]/.test(PATTERN), '패턴에 역참조가 있음 — RE2 에서 동작하지 않는다');

/* 폼은 읽기만 하는 것이 아니라 고치므로, 고치기 전에 기존 응답을 확인해야 한다 */
const fn = /function setOrgNameValidation\(\)[\s\S]*?\n\}/.exec(code)[0];
ok(fn.indexOf('orgNameBadRows_') < fn.indexOf('setValidation'),
  '검증을 걸기 전에 기존 응답을 검사하지 않음');
ok(/ButtonSet\.YES_NO/.test(fn), '사람에게 묻지 않고 바로 적용함');
const chkFn = /function orgNameBadRows_\([\s\S]*?\n\}/.exec(code)[0];
ok(!/setValue|setValues|clear|deleteRow/.test(chkFn), 'orgNameBadRows_ 가 시트를 쓰고 있음(읽기만 해야 함)');

/* ---------- 3. 실제 기관명이 막히지 않는가 ----------
 * 아래는 설문지 응답 시트에 실제로 들어온 표기에서 가려 낸 까다로운 모양이다
 * (짧은 이름, 영문, 숫자·괄호·밑줄·겹친 띄어쓰기가 섞인 것). */
const re = new RegExp(PATTERN);
[
  'SCL', 'GCCL', '그린벳', '양병원', '구병원', '온병원', '곽병원', '동아대', '대한항공',
  'Kim Clinic', 'Sd의학연구소', 'Nk세종병원', 'Pmc 박병원', '부산 kmi', '강남kmi',
  '대구 W병원', '동탄삼성 365', 'the큰병원(김해)', '한마음병원_창원', '제일병원_진주',
  '경북대학교병원(본원)', '전북특별자치도  남원의료원', '하나로 리더스 강남2센터',
  'KMI 한국의학연구소 대구', '서울의과학연구소 SCL 제주의원', '노을주식회사',
  '서울성모병원', '씨젠의료재단 부산경남검사센터 혈액경검팀 ', '의료법인인당의료재단부민병원',
].forEach(v => ok(re.test(v), '정상 기관명이 막힘: "' + v + '"'));

/* ---------- 4. 오입력은 막히는가 ---------- */
[
  ['@', '이번에 실제로 들어온 값'],
  ['.', ''], ['-', ''], ['/', ''], ['?', ''],
  ['1', ''], ['123', ''], ['00', ''],
  ['ㅇㅇ', '자모는 [가-힣] 에 들어가지 않는다'],
  ['ㅋㅋㅋ', '자모'], ['ㅏㅏㅏ', '자모'],
  ['', '빈 값'], ['  ', '공백만'],
  ['병원', '두 글자'], ['가나', '두 글자'], ['ab', '두 글자'], ['A1', ''],
].forEach(([v, why]) => ok(!re.test(v),
  '막아야 할 입력이 통과함: "' + v + '"' + (why ? ' (' + why + ')' : '')));

/* 글자 사이에 다른 문자가 끼어도 통과해야 한다(붙어 있는 3자를 요구하면 안 된다) */
ok(re.test('A 1 B 2 C'), '글자가 떨어져 있으면 막힘 — 실제 표기에서 정상 응답이 막힌다');
ok(re.test('가 나 다'), '한글이 떨어져 있으면 막힘');

console.log(fail ? '\n폼 기관명 검증: ' + pass + ' 통과 / ' + fail + ' 실패'
  : '폼 기관명 검증: ' + pass + '항목 통과');
process.exit(fail ? 1 : 0);
