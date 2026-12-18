# AGENTS.md — 코드 에이전트(Codex 등) 작업 지침

이 저장소는 Sysmex Korea FS그룹이 함께 쓰는 웹 페이지 4개를 담고 있다. 이 문서는 Codex 같은 코드 에이전트가 검토나 수정을 할 때 지킬 규칙이다.
더 자세한 운영 기록과 결정 이력은 `CLAUDE.md`에 있고, 그 파일이 원본이다. 두 문서가 다르면 `CLAUDE.md`를 따른다.
사람에게 보내는 보고는 한국어로 쓴다.

## 반드시 지킬 것
- **공개 저장소다.** 커밋, PR 본문, 댓글, 코드 주석, 테스트 자료에 아래 것을 넣지 않는다.
  - 실제 직원 이름, 병원·거래처 이름, 전화번호
  - 실제 KPI 숫자나 건수
  - 접근 코드, 비밀번호, 토큰
  - 운영 화면 캡처

  테스트 자료는 가명 합성 자료(예: `테스트일`, `가나병원`)만 쓴다. 단, 코드 안의 명단 상수(`ROSTER` 등)는 기존 그대로 두고 새로 늘리지 않는다.
- **`main` 브랜치에 푸시하면 즉시 운영에 배포된다**(GitHub Pages). 수정은 브랜치를 만들고 PR로만 올린다. 머지와 배포는 저장소 소유자가 한다.
- 운영 데이터는 Firebase(`sysmex-system-schedule`)에 있다. KPI 자료는 접근 코드로 암호화돼 있다. 에이전트는 운영 DB에 접속하거나 쓰지 않는다. 그 데이터를 요청하지도 않는다.
- 전체 데이터를 읽어 통째로 다시 쓰는(`set`) 코드를 만들지 않는다. 바뀐 키만 `update`한다. 과거에 이 방식 때문에 데이터를 두 번 잃었다.
- `restore*.html`, `fss복구.html`, `bulk_*_tool.html`, `backup restore.html`은 데이터를 통째로 쓰는 관리자 도구다. 요청이 없으면 고치지 않는다.
- 순수 HTML/CSS/JS를 유지한다. 프레임워크나 빌드 도구를 들이지 않는다.

## 구조
| 파일 | 내용 |
|---|---|
| `index.html` | 설치일정(공유 캘린더) |
| `work-schedule.html` | 근무일정 |
| `voc-dashboard.html` | 방문 서비스 만족도 |
| `fsg-kpi.html` | FSG KPI 대시보드(접근 코드, 관리자 업로드) |
| `fsg-report/` | 월간보고 엔진. `kpi-core.js`는 `fsg-kpi.html`에서 함수를 떼어 낸 사본이다 |
| `apps-script/`, `apps-script-calendar/` | Google Apps Script 원본 |
| `firebase/` | DB 규칙. 콘솔에 사람이 붙여 넣어야 적용된다 |
| `tests/` | 시험. 가명 합성 자료만 쓴다 |

## 검증
- `npm ci` 다음 `npm test`를 실행한다. `tests/*.js`가 모두 실행되고, 하나라도 실패하면 멈춘다.
- `fsg-kpi.html`의 `kpiCore`·`buildProdData`를 고치면 `node fsg-report/tools/extract-kpi-core.js`로 `fsg-report/kpi-core.js`를 다시 만든다. 두 파일이 글자 단위로 같아야 `tests/test_kpi_core_sync.js`를 통과한다.
- 직원용 사본 코드(`STAFF-CORE-BEGIN`부터 `STAFF-CORE-END`까지)도 같은 방식이다. `fsg-report/staff-core.js`와 `tests/test_staff.js`가 같은지 확인한다.
- 화면은 저장소 루트에서 `python -m http.server 8770`을 띄워 휴대폰 390×844와 PC 1280×800으로 본다. 외부 CDN을 쓸 수 없는 환경이면 Chart.js와 xlsx를 `node_modules`의 파일로 대신한다.

## KPI 대시보드 계산 규칙 (검토 기준)
- 대상 행은 취소된 것, 온라인 정기점검, 시작 시각이 없는 것을 뺀 나머지다. 인정 인원은 담당자와 필수 참석자 중 명단(`ROSTER`)에 있는 사람이다.
- 재방문율과 FTFR은 같은 S/N에서 종료 시각 기준 직전 14일을 본다. 거래처별 비율을 구한 뒤, 전체 기간에 방문이 3건 이상인 거래처의 평균을 낸다.
- FTFR 실패는 직전 14일 안에 같은 Error 1로 고장 수리를 한 번 더 한 경우다. 새 CRM 고장 수리 중 에러가 없는 건(`err='~에러 미기록'`)은 FTFR의 분모와 분자에서 뺀다. 재방문율에는 넣는다.
- MTTR은 고장 수리의 작업 시간이며, 0~500분인 것만 쓴다.
- 가중 업무량은 `SCORE_W` 가중치에 직급 가중치를 곱해 낸다. 화면에서 바꾼 가중치는 Firebase `weights`에 저장된다.
- 새 CRM(Salesforce, 2026-12-07부터)은 관리자가 A 작업주문·B 서비스 약속·C 케이스·D 에러코드를 올리고, `kpi-dashboard/ncrm`에 암호화해 저장한다. 처리 규칙은 아래와 같다.
  - 한 행은 작업주문 × 방문일이다.
  - 한 서비스 약속이 작업주문 여러 건을 묶으면 방문 시간을 순서대로 나눈다.
  - 2026-12-07 이후 같은 날·같은 사람·같은 기관(또는 같은 S/N) 기록이 기존 CRM에도 있으면 새 CRM 쪽을 뺀다.
  - 데이터 기준일(`dataCutoff`)은 기존 CRM 추출일과 새 CRM 업로드일 중 늦은 날이다.
  - 코드는 `ncBuild`·`ncStore`·`ncrmMerge`·`applyNcrm`, 시험은 `tests/test_ncrm.js`다.
- 직원용 사본(`staffBundle`)에는 실제 이름이 남으면 안 된다. 단위(팀·사무소) 합계는 원본과 같아야 한다.

## 검토를 맡았을 때 보고하는 형식
- 지적마다 다음을 적는다: 심각도(Critical·High·Medium·Low), `파일:줄`, 문제, 재현 조건, 가장 작은 수정안.
- 주로 볼 것은 아래와 같다.
  - 계산식·분모의 변화
  - 데이터 덮어쓰기
  - 이름 노출
  - `innerHTML`에 `esc` 없이 외부 값이 들어가는 곳
  - 사본 파일과 원본의 불일치
  - 휴대폰 390px에서 가로 스크롤이 생기는 곳
- 정적으로 읽기만 하고 실행해 보지 않은 것은 그렇다고 밝힌다.
- 검토만 요청받았으면 파일을 고치지 않는다. PR도 만들지 않는다.
