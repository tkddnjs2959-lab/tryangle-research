# JAUT 매체연기 어드민 · TRYANGLE 리서치 백엔드

배우 퍼스널 브랜딩용 이미지/퍼스널리티 리서치 수집·집계 시스템.

> **이 문서가 이 저장소의 유일한 정리 문서다.**
> 별도 메모·체인지로그 파일을 만들지 말고, 구조가 바뀌면 본문을 고치고
> 진행 상황은 [작업 기록](#작업-기록)에 이어서 적는다. 다른 PC·다른 AI 세션이
> 이 파일만 읽고 이어받을 수 있어야 한다. 줄 단위 diff 는 `git log` 에 맡긴다.
> (홈페이지 저장소는 `tryangle-homepage/README.md` 가 같은 역할을 한다.)

## 현재 운영 기준 — 2026-11-28

### 2026-12-25 수업 일지·학생 카드·휴강·보강·2:1 빈자리

- `/lessons/<수업 id>`에서 출결과 일지(한 것·보완할 점·다음에 할 것·사용한 대본)를 함께 저장한다. 관리자와 소속 선생님이 같이 쓰며, 선생님은 본인 수업과 담당 학생만 열 수 있다. 2:1의 `한 것`은 한 번 적으면 출석한 두 학생에게 저장된다.
- 월간 커리큘럼은 표와 PNG·인쇄 형식을 그대로 두고 바뀐 칸을 한 번에 저장한다. 이번 달·지난달의 다른 커리큘럼 불러오기, 한 달 치 붙여넣기, 자주 쓴 문구, 일지의 `다음에 할 것`으로 빈칸을 채운다. 이미 쓴 칸은 덮어쓰지 않는다. 일지에서는 그날 커리큘럼을 `한 것`으로 옮길 수 있다.
- `/lessons/students/<학생 id>`는 학생 카드와 지난 일지, `/lessons/scripts`는 대본 보관함이다. 대본 전문은 저장하지 않고 제목과 파일 주소만 적는다.
- `/admin/makeups`는 하루 휴강과 보강 대기를 관리한다. 2:1 휴강·결석만 보강 대기에 나온다. 보강은 `lesson_makeups`로 원래 수업과 잇고, 시간표에서 보강 수업을 지우면 다시 대기로 돌아간다.
- `/admin/seats`는 앞으로 4주 중 2번 이상 한 명뿐인 2:1 자리와 시간이 맞는 학생(`coaching_students.preferred_slots`)을 보여 준다.
- `scripts`, `lesson_logs`, `student_cards`, `lesson_makeups` 표가 필요하고 백업 엑셀에도 들어가므로 `20261225090644_lesson_logs_and_makeups.sql`을 코드보다 먼저 적용한다. 일지가 있는 수업은 삭제되지 않는다.

### 2026-12-25 업체 정보

- `경영 > 업체 정보`(`/admin/vendors`)에서 임대인·광고·촬영 등 거래 업체를 여러 곳 등록·검색·수정·삭제한다. owner·admin만 볼 수 있고 화면과 저장 동작 모두 서버에서 확인한다.
- `vendors` 표는 RLS를 켜고 anon·authenticated 권한을 회수했다. 업체 이름은 중복될 수 없다. 자료 백업 엑셀에도 포함되므로 코드보다 마이그레이션을 먼저 적용한다.

### 2026-12-25 학생 임시 비밀번호

- 학생 계정 발급·초기화 시 학생별 임시 비밀번호를 무작위로 만들어 관리자 화면에 한 번만 표시한다. 과거 공통 초기 비밀번호로는 로그인할 수 없으며, 아직 비밀번호를 바꾸지 않은 학생은 관리자가 초기화해 새 임시 비밀번호를 전달한다.

### 2026-12-05 커리큘럼·출결·수납

- 관리자 메뉴는 운영·재무, 수업 운영, 학생·선생님, 상담·공지의 상위 메뉴와 각 업무의 하위 메뉴로 표시한다. 기존 페이지 주소와 페이지 안의 세부 탭은 유지한다.

- 어드민 전체 탭의 브랜드·제목·탐색·입력 도구 스타일을 통일한다. 학생 신규 등록과 상담 신청은 접어 목록을 먼저 살필 수 있고, 중복 로그아웃 버튼은 제거한다.

- 월간 커리큘럼은 반별로 학생 이름을 먼저 표시하고 펼쳐서 주차·요일별 달력에서 담당 트레이너가 내용을 작성한다. 강의실 항목은 표시하지 않으며 달력 형식으로 다운로드한다.
- 커리큘럼 달력의 수업 입력은 내용 한 칸으로 구성한다. 관리자는 펼친 반에서 반 이름과 학생 구성을 수정한다.
- 월간 커리큘럼 PNG 다운로드의 표 안 글자는 각 셀의 가로·세로 가운데에 배치한다.
- 학생의 매주 고정 수업 시간은 변경 적용 시작일과 함께 이력으로 저장한다. 지정일 전 수업은 이전 배정을 유지하고, 지정일 이후 자동 시간표에 새 배정을 사용한다.

- 반 배정과 학생 이동은 `/admin/coaching`에서 처리한다. `/learning`은 배정된 반의 월간 커리큘럼 작성과 다운로드에 집중한다. 학생 상세는 날짜별 수업·출결 이력을, 시간표 카드의 학생 이름은 출결 입력창을 연다.

- `/learning`에서 관리자는 월별 반과 학생 1~2명을 배정한다. 실제 시간표의 날짜·시간·담당 선생님을 가져와 커리큘럼을 작성한다. 담당 선생님은 자기 수업을 작성하며, 반별 PNG 다운로드와 인쇄/PDF 저장을 제공한다.
- 출석·지각은 차감, 결석·취소는 관리자 결정 대기, 학원 휴강은 미차감이다. 보강은 동일 학생의 미차감 원래 회차에 연결한다. 출결 수정은 이력을 기록하며 보강의 중복 차감을 DB에서 막는다.
- 1:1은 4회 수강권을 등록하고 첫 결제분 시작일부터 확정 차감을 합산한다. 잔여 1회면 결제 예정, 0회 이하면 결제 필요다. 기존 학생은 현재 결제분을 먼저 등록하고 해당일부터 출결을 입력한다. 자동으로 과거 월 수납을 회차 수강권으로 전환하지 않는다.
- 2:1은 월별 정액 수납을 사용한다. 수업 횟수·출결은 월 청구액을 변경하지 않는다. 1:1 결제를 월 수납 입력 경로에서 차단한다.
- 선생님 비밀번호 연속 5회 실패 시 계정이 잠기고 세션을 종료한다. 관리자가 선생님 관리에서 새 비밀번호를 설정하면 해제한다. 관리자 Google 로그인은 유지한다. IP별 실패 제한과 계정별 실패 기록은 DB 트랜잭션으로 처리한다.
- 검증: `npm run check`, `scripts/verify-learning.sql` (전체 롤백하는 계정 잠금·보강·감사 이력·접근 권한 검증).

- GitHub `main`이 유일한 운영 소스다. 운영 주소는 `https://app.tryangle-official.co.kr`이다.
- 어드민 로그인 화면은 `JAUT 매체연기 / 매체연기 어드민`이며 **승인된 Google 계정 로그인만** 제공한다. 비밀번호 로그인 화면을 복구하지 않는다.
- `/admin`은 `/admin/dashboard`로 이동하며 첫 화면은 오늘 할 일을 모은 `홈`이다. 메뉴는 홈, 시간표, 학생, 수납, 경영, 설정 순서다. 시간표·수업, 수납·미수, 비용·수익성, 월 마감, 상담문의 탭을 매체연기 운영 화면으로 사용한다.
- 주간 시간표 위에 월·주차를 표시한다. 지난 주나 지난 달을 마감하고 해제할 수 있으며, 마감된 기간의 수업 추가·이동·삭제·담당 변경을 DB에서 차단한다. 시간표 위 독립 선생님 범례와 중복 상태 문구는 표시하지 않는다.
- 주간 시간표는 시간별 요일 격자이며 학생을 시간 칸에 놓으면 그 날짜와 시간으로 1시간 회차를 즉시 저장하고 화면에 표시한다. 날짜 제목은 시간 없는 드롭 대상으로 사용하지 않는다. 월간 시간표는 7열 달력으로 표시한다. 같은 시간·선생님의 학생은 한 수업 카드로 묶고 카드에서 학생별 배정 취소를 연다. 학생을 희망 날짜로 놓으면 가능한 2:1 빈자리 또는 희망 시간의 1시간 회차에 배정한다. 월 이동은 이전 달·다음 달 버튼으로 수행한다.
- 학생의 월 수강료와 수강 구분을 등록한다. 첫 배정일을 수강 시작일로 표시하며 월 마감에서는 배정 회차 × 월 수강료/4 또는 /8의 예정 매출을 결제와 별도로 표시한다. 신규 회차는 배정 당시 수강료를 보존한다. 과거 회차는 현재 수강료를 적용해 표시한다.
- 홈에서 시작한 수업의 출결을 날짜별로 한 번에 저장한다. 이미 입력된 출결은 덮어쓰지 않는다. 납부 안내 문구는 복사만 하며 자동 발송하지 않는다.
- `/admin/backup`에서 대표 계정이 운영 자료를 엑셀로 내려받는다. 새 업무 표를 만들면 `src/lib/backup.ts`에도 추가한다.
- 상담문의 화면 상단에서 홈페이지 방문을 오늘·어제·최근 7일로 확인한다. 한국 시간 기준, 브라우저별 하루 1회 익명 집계다.
- `agent/ops-hardening-backup`과 과거 배포는 비교·복구용일 뿐 운영 기준이 아니다. 해당 브랜치에서 프로덕션 배포하지 않는다.
- 시간표 카드는 학생 이름순으로 표시하고 아래 학생 목록은 현재 주 또는 월의 미배정·배정 학생을 나누어 이름순으로 표시한다.
- 학생 목록은 이름순으로 검색할 수 있다. 주간 수업 집계는 타임 단위로 표시하고 전체 학생 수만 표시한다. 이주아 T 카드는 연분홍, 김유리 T 카드는 연파랑으로 구분한다. 월 매출은 배정 수업일이 지난 타임의 확정액과 오늘 이후 타임의 예상액을 별도 표시한다.
- 학생 등록·수정에서 담임과 부담임을 선택한다. 주 2회 수업은 두 회차 모두 담임 또는 두 회차 모두 부담임이 맡을 수 있으며, 각 회차의 담당자는 시간표에서 선택한다. 한 주에 배정할 수 있는 회차 수는 최대 2회로 유지한다. 주간 시간표의 수업 카드를 다른 칸으로 옮기거나 회차 담당을 바꿀 수 있고, 현재 주간 시간표를 PNG로 저장한다.
- 상담·시작일 달력에서 월별 상담 예정일과 첫 수업일을 구분해 확인하고 상담자를 추가한다. 새 상담자는 미등록 학생으로 생성하며 상담 내용·상태·담당·후속 조치를 학생 상세에서 이어서 기록한다. 학생 첫 시작일은 직접 입력값이 우선이고, 없으면 배정된 수업 중 가장 이른 날짜로 계산한다. 학생 상세의 선호시간 입력은 숨기되 기존 저장값은 보존한다.
- 학생 이름을 누르면 상세 창에서 학생 상태(수강생·대기생·미등록·휴학생·퇴원생)를 수정한다. 목록의 이름 바로 옆에 상태를 색상 배지로 표시한다.
- 관리자 계정 관리 탭에서 트레이너 아이디·초기 비밀번호·담당 선생님을 등록하거나 비활성화한다. 트레이너는 별도 /trainer/login에서 로그인하고 /trainer에서 전체 시간표를 조회하되 담당(담임·부담임) 학생의 상세·수납 여부만 확인한다. 담당 학생 납부일 저장은 변경 이력을 남긴다. 트레이너 세션은 관리자 세션과 분리되므로 관리자용 등록·매출·마감 화면에 접근하지 못한다.
- 학생 담임·부담임 변경 시 오늘 이후 기존 회차의 선생님을 함께 갱신한다. 지난 수업과 마감된 기간은 보존하고, 다른 수업과 충돌하면 변경을 거부한다. 시간표 첫 수업 카드에는 학생의 직접 시작일 또는 최초 배정일을 표시한다.
- 월 마감·비용 화면은 이전/다음 월 이동을 제공한다. 매출 그래프는 조회 연도의 1~12월을 고정 표시하고 담당 선생님별 배정 매출을 구분한다. 비용·수익성 탭의 운영 비용은 발생일 기준으로 입력·수정·삭제하며 기존 광고 집행 기록은 별도 합산한다. 현금일보는 별도 장부에서 관리한다.
- 모든 PC에서 GitHub `main`의 최신 SHA와 파일을 직접 조회한 뒤 `AGENTS.md`에 따라 반영한다.
- 변경은 `main`에 커밋·푸시하고 Vercel Git 자동 배포로 반영한다. 커밋하지 않은 작업 폴더를 CLI로 직접 배포하지 않는다.
- 확정 운영본은 `admin-final-YYYY-MM-DD` 태그로 남긴다. 태그는 복구용이며 후속 작업은 항상 최신 `main`에서 한다.
- GitHub 직접 편집에는 로컬 동기화가 필요 없다. 전용 로컬 작업 폴더를 선택한 경우에만 `scripts/sync-main.ps1`을 사용한다.
- Vercel 프로덕션 빌드는 `scripts/assert-production-source.mjs`가 GitHub `main` 배포인지 검사한다. 과거 브랜치나 로컬 CLI 직접 배포는 빌드 단계에서 차단한다.
- Vercel 프로젝트의 `Ignored Build Step`도 Git clone의 GitHub `main` 프로덕션 배포만 허용한다. 이 외부 차단은 오래된 컴퓨터에 최신 스크립트가 없어도 적용된다.
- 저장소 전체 작업 규칙은 `AGENTS.md`에 있으며, 새 Codex 세션은 수정 전에 반드시 따른다.

## Supabase 프로젝트

| | |
|---|---|
| 이름 | `tryangle-personal-research` |
| Project ref | `xvpqjawckzdkzkohhbdg` |
| 리전 | `ap-northeast-2` (서울) |
| 요금 | 무료 티어 (월 $0) |

대시보드 → https://supabase.com/dashboard/project/xvpqjawckzdkzkohhbdg

## 접근 원칙

**브라우저는 DB에 직접 붙지 않는다.**

```
브라우저 → Next.js 서버 라우트 → Supabase (service key, 서버에만 존재)
```

모든 테이블에 RLS를 켜되 정책은 만들지 않았다. 정책이 없으면 `anon` / `authenticated`
는 아무것도 읽지 못하고, `service_role`만 RLS를 우회한다. anon key가 유출돼도
읽히는 것이 없다.

Supabase 린터가 `rls_enabled_no_policy`를 INFO로 표시하는데, **의도된 설계다.**
정책을 추가하지 말 것.

## 테이블

| 테이블 | 용도 |
|---|---|
| `actors` | 배우. 등록 시 `progress_token`(`/s/`) 자동 발급 |
| `keywords` | 키워드 사전. 현재 여자 ver 111개 (이미지 48 · 퍼스널리티 63) |
| `surveys` | 리서치. 배우 1명당 self·image·personality 3건 자동 생성 |
| `responses` | 응답 1건. **이름·연락처를 받지 않는다** |
| `response_keywords` | 응답 × 키워드. 표 키워드는 `keyword_id`, 자유 입력은 `custom_label` |
| `snapshots` | 확정 결과. 렌더 설정을 `config` jsonb에 통째로 보관 |
| `survey_progress` (뷰) | 진행 현황. **키워드를 포함하지 않는다 — 숫자만** |
| `cohort_weeks` | 기수별 1~12주차. 제목과 기수 단위 공개 여부 |
| `actor_week_overrides` | 배우별 주차 예외. 행이 없으면 기수 설정을 따른다 |
| `coaching_students` | 1:1 코칭 학생. `actor_id` 로 퍼스널 브랜딩 배우와 연동된다 |
| `actor_accounts` | 배우 카카오 연결과 배우가 등록한 프로필. `actors.note` 와 분리 |

### 자동 동작

- 배우 등록 → 리서치 3건 + 토큰 4개 자동 발급 (트리거 `trg_actor_create_surveys`)
- 배우 삭제 → 리서치·응답·키워드까지 연쇄 삭제
- 토큰은 `gen_token(8)`. 혼동되는 글자(I·O·0·1)를 뺀 32자 알파벳, 8자리 ≈ 1.1조 가지.
  `gen_random_bytes()` 기반이라 예측 불가

## 주차 공개 규칙 (1~12주차)

캐릭터 포지셔닝 클래스는 12주 과정이고, 대표가 주차를 하나씩 열어준다.
공개 판정은 두 단계이며 규칙 자체는 `src/lib/weeks.ts` 에 모여 있다.

```text
유효 공개 = 배우 예외(actor_week_overrides) 가 있으면 그 값
          = 없으면 기수 공개(cohort_weeks.is_open)
          = 둘 다 없으면 비공개
```

- **기수 단위** — `/admin/cohort/[기수]` 에서 열면 그 기수 배우 전원에게 열린다.
- **배우 예외** — `/admin/[배우]` 에서 특정 배우만 미리 열거나 막는다.
  `actor_week_overrides` 는 **행의 유무로 3-state 를 표현한다.** 행이 없으면
  "기수 설정을 따른다" 는 뜻이고, `is_open=false` 행은 "기수가 열려 있어도 이 배우는
  막는다" 는 뜻이다. 되돌릴 때는 값을 바꾸지 말고 행을 지운다.
- 기수가 없는(`cohort is null`) 배우는 기수 공개가 적용되지 않아 예외로만 열린다.
- 주차 제목은 커리큘럼이 확정되지 않아 어드민에서 편집한다. 비워두면 `N주차` 로
  표시된다. 1주차 기본값만 `퍼스널 리서치 툴` 로 깔려 있다 (`DEFAULT_WEEK_TITLE`).

배우 화면(`/s/[token]`)에는 **공개된 주차의 번호와 이름만** 나간다. 검수 결과물
(말풍선·보고서)은 자동으로 뜨지 않고 담당자가 직접 전달한다 — 프라이버시 규칙과
같은 이유다.

### 인원 기준

| 리서치 | `min_n` (가이드 최소) | `cap_n` (자동 잠금) |
|---|---|---|
| 셀프 체크 | 1 | 1 |
| 이미지 | 8 | 20 |
| 퍼스널리티 | 5 | 15 |

최소 인원을 넘겨 받는 건 환영이므로 `min_n`이 아니라 넉넉한 `cap_n`에서 잠근다.

## 프라이버시 규칙

퍼스널리티 리서치는 가족·연인·친한 지인이 체크한다. 5명 중 누가 무엇을 체크했는지는
사실상 특정 가능하므로 **배우에게 개별 응답을 절대 노출하지 않는다.**

- `/s/` 라우트는 `survey_progress` 뷰만 조회한다. 키워드를 조회하는 코드를 넣지 말 것
- 응답자 이름·연락처를 받지 않는다
- `device_hash`는 중복 제출 탐지 전용 단방향 해시. 원본을 저장하지 않는다
- 결과는 대표가 검수·확정한 뒤 직접 전달한다

## 자주 쓰는 쿼리

배우 등록 (토큰은 자동 발급):

```sql
insert into actors (name, birth_year, cohort) values ('김자두', 1996, '1기');
```

발급된 링크 확인:

```sql
select a.name, a.progress_token as progress, s.type, s.token
from actors a join surveys s on s.actor_id = a.id
where a.name = '김자두' order by s.type;
```

진행 현황:

```sql
select a.name, sp.type, sp.n, sp.min_n, sp.met, sp.is_open
from survey_progress sp join actors a on a.id = sp.actor_id
order by a.name, sp.type;
```

집계 (어드민 검수용):

```sql
select coalesce(k.label, rk.custom_label) as label,
       (k.id is null) as is_custom,
       count(distinct r.id) as raw
from surveys s
join responses r on r.survey_id = s.id
join response_keywords rk on rk.response_id = r.id
left join keywords k on k.id = rk.keyword_id
where s.actor_id = '<actor uuid>' and s.type = 'image'
group by 1,2 order by raw desc;
```

## 실행 방법

Node.js가 필요합니다. 아직 설치돼 있지 않다면:

```bash
winget install OpenJS.NodeJS.LTS
```

설치 중 관리자 권한(UAC) 창이 뜨면 허용해야 하고, 끝나면 **터미널을 새로 열어야**
`node` 명령이 잡힙니다.

그다음:

```bash
cd tryangle-research
npm install
```

`.env.local.example`을 `.env.local`로 복사하고 값을 채웁니다.
`SUPABASE_SERVICE_ROLE_KEY`는 아래에서 복사합니다:

https://supabase.com/dashboard/project/xvpqjawckzdkzkohhbdg/settings/api

```bash
npm run dev
```

배우를 한 명 등록하고 발급된 토큰으로 `http://localhost:3000/r/<토큰>`에 접속하면
응답 페이지가 뜹니다.

## 남은 일

- [x] 스키마 + 키워드 시딩 (여자 ver 111개)
- [x] 응답 제출 RPC (`submit_response`)
- [x] 응답 페이지 `/r/[token]` — 코드 작성 완료, **로컬 실행 검증 전**
- [x] 어드민 — 배우 목록·등록·링크 발급·응답 열람
- [x] 어드민 — 검수·렌더 이식 (1주차 퍼스널 리서치 툴)
- [x] 1~12주차 공개 구조
- [ ] 2~12주차 커리큘럼 확정 및 각 주차 툴 (지금은 공개 여부만 관리)
- [ ] 남자 ver 키워드 시딩 (`gender='male'`) — 표 받는 대로
- [ ] Vercel 배포 — 코드는 준비됨, [배포](#배포-vercel) 순서대로 진행 필요
- [ ] 카카오톡 알림 연동 (주차 공개 시 배우에게 자동 안내)

## 배포 (Vercel)

현재 저장소에는 홈페이지와 달리 `.vercel/project.json`이 포함되어 있지 않습니다. 따라서 Vercel에서 저장소를 연결하거나 CLI로 링크할 때 **`tryangle-research` 프로젝트를 새로 선택**해야 하며, `tryangle-homepage`의 project/org ID를 복사하면 안 됩니다. 연결 후 생성되는 `.vercel` 디렉터리는 비밀값이 아니지만 로컬 연결 정보이므로 Git에 커밋하지 않습니다.

이 앱은 **정문이 없다.** 루트는 안내만 띄우고, 실제 진입은 토큰 링크와
어드민 로그인뿐이다. `robots.ts` 가 전체를 검색엔진에서 막는다.

### 순서

1. **Vercel 에 저장소 임포트** — `tkddnjs2959-lab/tryangle-research`.
   Next.js 로 자동 인식되므로 빌드 설정은 건드릴 필요가 없다.
2. **환경변수 등록** (Production + Preview). 값은 `.env.local.example` 참고.

   | 변수 | 필수 | 비고 |
   | --- | --- | --- |
   | `SUPABASE_URL` | ✅ | `https://xvpqjawckzdkzkohhbdg.supabase.co` |
   | `SUPABASE_SERVICE_ROLE_KEY` | ✅ | **마스터 키.** `NEXT_PUBLIC_` 붙이지 말 것 |
   | `ADMIN_PASSWORD` | 레거시·사용 안 함 | Google 전용 로그인 화면에서는 사용하지 않음 |
   | `ADMIN_LOGIN_ID` | 레거시·사용 안 함 | Google 전용 로그인 화면에서는 사용하지 않음 |
   | `ADMIN_TOTP_SECRET` | 선택 | Google 계정에 추가 MFA를 적용할 때만 사용 |
   | `ADMIN_MFA_REQUIRED` | 선택 | 추가 MFA를 쓸 때만 `true` |
   | `GOOGLE_ADMIN_LOGIN_ENABLED` | ✅ | 운영에서는 `true` |
   | `GOOGLE_ADMIN_CLIENT_ID` | ✅ | Google Cloud OAuth 웹 클라이언트 ID |
   | `GOOGLE_ADMIN_CLIENT_SECRET` | ✅ | 서버 전용, 공개 금지 |
   | `GOOGLE_ADMIN_REDIRECT_URI` | ✅ | `https://app.tryangle-official.co.kr/api/admin/google/callback` |
   | `SESSION_SECRET` | ✅ | 긴 랜덤 문자열 |
   | `CONSULTATION_ENCRYPTION_KEY` | ✅ | 상담 원문 AES-256-GCM 암호화 키 |
   | `KAKAO_REST_API_KEY` | 배우 로그인용 | |
   | `KAKAO_ACTOR_REDIRECT_URI` | 배우 로그인용 | `https://<도메인>/api/actor/kakao/callback` |
   | `KAKAO_CLIENT_SECRET` | 콘솔에서 켠 경우만 | |
   | `KAKAO_ACTOR_SCOPES` | 알림 쓸 때만 | 아래 [주차 공개 알림](#주차-공개-알림-카카오) 순서를 먼저 볼 것 |
   | `PUBLIC_BASE_URL` | 알림 링크용 | `https://<도메인>` |
   | `DEEPSEEK_API_KEY` | 현재 사용 안 함 | 외부 AI 자동 전송을 중단했으므로 비워둔다 |
   | `DEEPSEEK_MODEL` | 상담 AI를 켤 때만 | 기본값 `deepseek-chat` |
   | `DEEPSEEK_ANALYSIS_ENABLED` | ✅ | 현재 `false` 고정 |
   | `KAKAO_PRIMARY_ADMIN_KEY` | 연결 해제 웹훅 사용 시 | Kakao Developers 대표 어드민 키(일반 REST 키 아님) |
   | `KAKAO_APP_ID` | 연결 해제 웹훅 사용 시 | 웹훅 `app_id` 검증용 Kakao 앱 ID |

3. **도메인 연결** — `.env.local.example` 은 `app.tryangle-official.co.kr` 을
   전제로 적어뒀다. 다른 주소로 붙이면 아래 카카오 설정도 같이 맞춰야 한다.
4. **카카오 디벨로퍼스** — 앱 설정 > 플랫폼 > Web 에 도메인 등록,
   카카오 로그인 > Redirect URI 에 `https://<도메인>/api/actor/kakao/callback`
   등록 (`KAKAO_ACTOR_REDIRECT_URI` 와 **한 글자도 다르면 안 된다**).
5. **배포 후 확인** — 아래 점검 목록.

### 배포 후 점검 목록

아직 아무도 실물 화면을 못 봤다. 배포하면 이 순서로 한 번 훑는다.

- [ ] `/` 안내 문구만 뜨는지 · `/robots.txt` 가 `Disallow: /` 인지
- [ ] `/admin/login`에 Google 로그인 버튼만 표시되는지
- [ ] 승인된 Google 계정은 로그인되고 허용 목록 밖 계정은 차단되는지
- [ ] `/admin`이 `/admin/dashboard`로 이동하고 JAUT `홈` 화면에 오늘 할 일이 뜨는지
- [ ] `/admin/<배우>` 응답 삭제 → 집계에서 빠지는지 → **복구**되는지
- [ ] `/admin/<배우>` 변경 이력에 방금 한 일이 쌓이는지
- [ ] `/admin/inquiries` 유입 경로 집계가 뜨는지
- [ ] `/admin/inquiries` 상단에 오늘·어제·최근 7일 홈페이지 방문 수가 뜨는지
- [ ] `/admin/inquiries` 유입·상담 전환 요약에서 문의 상태별 숫자가 맞는지
- [ ] `/admin/inquiries` 유입 경로별 신규·연락·상담 완료 분류가 맞는지
- [ ] `/admin/inquiries` 유입 경로별 연락률·상담률 계산이 맞는지
- [ ] `/admin/inquiries?days=7` 및 `?days=30` 기간 필터가 적용되는지
- [ ] `/admin/inquiries` CSV 내려받기가 로그인 상태에서 작동하는지
- [ ] `/admin/inquiries` 화면 내 퍼널·KPI가 기간 필터와 함께 맞는지
- [ ] `/admin/inquiries` UTM 조합별 상담률 표가 맞는지
- [ ] `/admin/inquiries` 문의별 예약·결제·후속 연락 메모 저장이 되는지
- [ ] 문의 메모를 `예약: 상태 | 결제: 상태 | 다음: 조치` 형식으로 기록하는지
- [ ] `/admin/inquiries?view=open` 및 `?view=followup` 필터가 적용되는지
- [ ] `/admin/inquiries?view=priority`에서 신규·미완료 문의가 우선 정렬되는지
- [ ] `/admin`에서 신규·진행 중·후속 기록 문의 바로가기가 맞는지
- [ ] TypeScript 검사: `npx tsc --noEmit --incremental false`
- [ ] 어드민 프로덕션 빌드: `npm run build`

## 2026-08-13 Marketing Admin Analysis

- `/admin/inquiries` now supports period filters, funnel KPIs, source and UTM-combination conversion tables, inquiry memo tracking, follow-up/priority views, and authenticated CSV export.
- Memo convention for local reservation and payment tracking: `예약: 예정/완료/취소 | 결제: 미정/완료 | 다음: 후속 조치`.
- These metrics are based on inquiry records and do not replace confirmed booking or payment records.
- Current local verification passed with `npx tsc --noEmit --incremental false` and `npm run build`.

### Weekly operating sequence

1. `/admin/inquiries?days=7&view=priority`에서 미완료 문의를 먼저 처리한다.
2. 각 문의의 상태를 `연락 완료` 또는 `상담 완료`로 업데이트한다.
3. 예약·결제 결과를 문의 메모에 `예약: 완료 | 결제: 완료 | 다음: -` 형식으로 기록한다.
4. `/admin/inquiries?days=7`에서 전체 퍼널과 유입 경로별 상담률을 확인한다.
5. UTM 조합별 상담률이 높은 캠페인·콘텐츠를 다음 주 운영 후보로 기록한다.
6. 홈페이지의 `docs/marketing-scorecard-template.md`에 주간 수치를 옮겨 실제 결제 결과와 대조한다.

### Interpretation rules

- 문의는 많지만 상담률이 낮으면 응답 속도와 상담 안내 문구를 점검한다.
- 상담률은 높지만 예약·결제가 낮으면 서비스 설명과 예약 절차를 점검한다.
- `unknown`이 많은 채널은 게시물 링크에 UTM이 빠졌는지 확인한다.
- 문의 데이터의 예약·결제 메모는 운영용 보조 기록이며, 확정 매출 장부를 대체하지 않는다.
- [ ] 문의 메모의 `예약: 완료`·`결제: 완료`가 KPI에 반영되는지
- [ ] `/admin/cohort/<기수>` 주차 제목 저장 · 기수 전체 공개 토글
- [ ] `/admin/<배우>` 12주차 목록 · 개별 공개/차단/기수 따르기
- [ ] `/admin/<배우>` 1:1 코칭 연동 버튼 → 코칭 탭에 나타나는지
- [ ] `/s/<진행토큰>` 공개된 주차만 보이는지
- [ ] 삭제·보관 버튼 확인창
- [ ] 카카오 로그인 (Redirect URI 불일치가 가장 흔한 실패)

## 주차 공개 알림 (카카오)

주차를 열면 배우 카카오톡으로 알림이 나간다. **배우 본인의 토큰으로
'나에게 보내기'(`talk/memo/default/send`)** 를 호출해서 배우의 '나와의 채팅' 에
메시지를 넣는 방식이라 **건당 비용이 없다.** (알림톡은 비즈니스 채널 + 템플릿
심사 + 건당 과금이 필요해서 쓰지 않았다.)

보내려면 배우마다 아래를 전부 만족해야 하고, 하나라도 빠지면 조용히 건너뛴다.

1. 배우가 카카오 로그인을 했고
2. 로그인 때 `talk_message` 동의를 받아 refresh_token 이 저장돼 있고
3. `notify_enabled` 가 켜져 있고
4. 그 주차를 아직 안 보냈다 (`notified_weeks`)

**알림 실패는 주차 공개를 되돌리지 않는다.** 공개는 이미 반영된 사실이고
알림은 부가 기능이라, `actor-notify.ts` 는 예외를 밖으로 던지지 않는다.

### 켜는 순서 (순서를 지켜야 한다)

`KAKAO_ACTOR_SCOPES` 가 비어 있으면 지금처럼 알림 없이 로그인만 동작한다.
**동의항목을 콘솔에서 켜기 전에 스코프를 요청하면 카카오가 인가를 거부해서
배우 로그인 자체가 막힌다.** 그래서 코드에 박지 않고 환경변수로 뒀다.

1. Kakao Developers > 카카오 로그인 > 동의항목에서
   `카카오톡 메시지 전송(talk_message)` 사용 설정
2. `KAKAO_ACTOR_SCOPES=talk_message` 설정
3. `PUBLIC_BASE_URL` 설정 (메시지에 진행 현황 링크를 넣으려면.
   같은 도메인을 카카오 앱 설정 > 플랫폼 > Web 에도 등록해야 한다)
4. **이미 로그인한 배우는 다시 로그인해야 한다** — 기존 동의에는 메시지 권한이
   없어서 토큰이 저장돼 있지 않다. 어드민 배우 상세의 `주차 공개 알림` 항목에서
   배우별로 보낼 수 있는 상태인지 확인할 수 있다.

## 배우 상태 (어드민 목록)

`src/lib/actor-status.ts` 가 배우마다 "지금 대표가 할 일" 한 줄을 만든다.
순수 함수라 DB 를 모른다 — 리서치 응답 수와 공개된 주차만 보고 판정한다.

| 상태 | 뜻 | 대표가 할 일 |
| --- | --- | --- |
| `collecting` | 최소 인원 미달이거나 셀프 체크 미완료 | 리서치 링크를 더 돌린다 |
| `ready` | 다 모였는데 아직 공개된 주차가 없음 | **검수 후 1주차 공개** |
| `running` | 1~11주차 진행 중 | 다음 주차 공개 |
| `done` | 12주차까지 공개 | 없음 |

목록은 이 순서(`ready` → `collecting` → `running` → `done`)로 정렬되고,
`ready` 인 배우는 카드 테두리를 진하게 해서 눈에 띄게 한다.
상단 요약 줄에 상태별 인원이 나온다.

## actors.note 규칙 (중요)

**`actors.note` 는 대표가 쓰는 사람용 메모 칸이다. 기계가 읽는 값을 넣지 말 것.**

한동안 카카오 ID·배우 프로필·1주차 공개 여부를 `[[kakao_user_id:...]]` 같은
마커 문자열로 note 에 넣어뒀는데, 두 가지가 실제로 문제였다.

1. 조회가 `note LIKE '%...%'` 라 인덱스를 못 탄다.
2. 대표가 메모를 편집하다 마커를 지우면 그 배우의 카카오 로그인이 조용히 끊긴다.

지금은 전부 테이블로 나갔다 — 카카오·프로필은 `actor_accounts`,
주차 공개는 `cohort_weeks` / `actor_week_overrides`.
새 상태값이 필요하면 컬럼이나 테이블을 만들지, note 에 얹지 말 것.

## 두 트랙의 관계

배우는 두 트랙을 거친다. 데이터는 별개 테이블이고 `actor_id` 로만 이어져 있다.

```text
캐릭터 포지셔닝 클래스 (actors)   →   1:1 매체연기 코칭 (coaching_students)
  기수 · 리서치 · 1~12주차              회차 · 메모 · 결제
```

- 배우 상세의 **1:1 코칭으로 연동** 버튼이 `coaching_students` 행을 만들고
  `actor_id` 로 잇는다. 이름·생년·연락처는 그 시점에 복사한다.
- 이미 연동된 배우는 다시 만들지 않는다. 보관 처리된 학생이 있으면 되살린다.
- 코칭 탭에서는 연동된 학생에게 기수·리서치 응답 수·공개 주차를 함께 보여주고
  배우 상세로 넘어갈 수 있다.
- **연동 해제는 `actor_id` 만 지운다.** 코칭 메모·기록은 남는다.
  배우를 삭제해도 `on delete set null` 이라 코칭 기록은 살아남는다.

## 작업 기록

새 항목은 이 줄 바로 아래에 추가한다 (최신이 위).

### 2026-12-14 — 트레이너 상담 기록 · 출결 오류 진단

- 트레이너 학생 상세에서 담당 학생별 상담 내용과 후속 조치를 저장하고 이력을 확인한다. 서버에서 담당 학생 여부를 검사한다.
- 시간표 출결 창은 조회 오류와 HTTP 상태를 보여주고, 다시 열 때 이전 오류를 초기화한다.
- 검증: `npm run check` 통과.


### 2026-12-09 — 학생 이메일·시간표 갱신·1:1 회차 표시

- 학생 신규 등록과 상세 수정에서 이메일을 선택 입력하고 학생 정보에 저장한다. 원격 DB에 길이 제한을 둔 `coaching_students.email` 열을 추가했다.
- 반복 시간표 변경 시 출결 또는 보강 참조가 있는 미래 수업은 보존하고, 나머지 변경된 반복 배정은 정리한 뒤 새 배정을 만든다. 기존 주차 수업 수 때문에 변경 배정이 누락되지 않게 했다.
- 담당 트레이너가 시간표에서 출결을 확인할 때 관리자 전용 API 권한 검사로 거부되던 문제를 수정했다. 같은 결석 상태에서 사유를 비워 저장해도 기존 사유를 유지한다.
- 1:1 수업 이력과 수납 관리에 수강권별 회차·완료 표기를 연결했다.
- 검증: `npm run check` 통과.


### 2026-08-10 — 문의 유입(UTM) 마이그레이션 적용

홈페이지 쪽에서 만든 `20260810000001_inquiry_attribution.sql` 을 **원격 DB 에 적용**했다.
적용 전에 확인해보니 그대로 두면 **운영 중인 홈페이지가 깨지는 문제**가 있어
`drop function` 한 줄을 덧붙였다.

- 기존 `submit_inquiry` 는 인자 3개, 새 정의는 7개(기본값 4개)라
  `create or replace` 가 교체가 아니라 **오버로드**를 만든다.
- 그러면 인자 3개 호출이 두 함수 모두에 매칭되어
  `function submit_inquiry(...) is not unique` 로 실패한다.
  구버전 홈페이지가 아직 배포 중이므로 **적용하는 순간 문의 접수가 끊긴다.**
- 옛 3인자 버전을 지우면 7인자 버전이 기본값으로 그 호출을 흡수한다.
  트랜잭션으로 시험해 확인했다 — 구버전 호출은 `homepage/unknown`,
  신버전 호출은 `instagram/paid` 로 정상 저장된다.
- 덕분에 **마이그레이션과 홈페이지 배포의 순서를 맞출 필요가 없다.**
  홈페이지 쪽 코드 변경(`AttributionCapture` 등)은 아직 커밋 전이며 건드리지 않았다.

### 2026-08-10 — 배우 조회 최적화 · 검색

어드민 점검 4순위. 배우가 늘었을 때 무너질 구조를 미리 정리했다.

- `getActor(id)` 가 `listActors()` 로 **전체 배우를 읽고 그중 하나를 찾던** 구조였다.
  배우 한 명만 읽도록 바꿨다. `listCoachingStudents()` 도 전체 대신
  연동된 배우만 읽는다 (`listActorsByIds`).
- 배우 행에 진행 현황·주차·계정을 붙이는 부분을 `buildActorRows()` 하나로 모았다.
  **배우가 몇 명이든 딸린 조회는 4번**이고, 넘겨받은 배우 범위로만 좁혀 읽는다.
  세 진입점(`listActors` / `getActor` / `listActorsByIds`)이 같은 코드를 쓴다.
- `/admin` 에 이름·기수 검색 추가 (`?q=`). 목록 자체는 그대로 두고 걸러서 보여준다.
- 검증: `tsc --noEmit`, `npm run build` 통과. 원격 DB 에서 좁힌 조회가 예전
  전체 조회와 같은 집합을 주는지 확인했다.
  **화면 실물 확인은 여전히 못 했다** — 배포 후 점검 목록으로 확인이 필요하다.

### 2026-08-10 — 응답 소프트 삭제 · 변경 이력

어드민 점검 3순위. 사고가 나기 전에 되돌릴 수단을 만든다.

- 마이그레이션 `20260810000002_soft_delete_and_audit.sql` — **원격 DB 에 적용 완료**.
- 응답 삭제가 완전 삭제였다. 이제 `responses.deleted_at` 만 찍는다.
  **집계가 걸린 곳을 전부 같이 고쳤다** — `survey_progress` 뷰의 count 와
  `submit_response` 의 정원 계산. 하나라도 빠뜨리면 지운 응답이 숫자에 남아
  최소 인원이 부풀려진다.
  - `submit_response` 를 다시 만들 때 **시그니처가 원본과 같아야 한다.**
    `p_device_hash text default null` 의 기본값을 빼면
    `cannot remove parameter defaults` 로 실패한다 (한 번 겪음).
- 배우 상세의 개별 응답 목록에 삭제된 응답이 흐리게 남고 **복구** 버튼이 붙는다.
- `admin_audit_log` + `audit.ts` — 주차 공개/비공개, 배우별 예외, 응답 삭제·복구,
  코칭 연동·해제, 배우 등록을 기록한다. 배우 상세에 최근 이력을 보여준다.
  어드민 계정이 하나라 '누가' 는 아직 안 남긴다. 계정을 나누면 컬럼을 추가한다.
  **기록 실패가 본 작업을 막지 않는다** — 로그 때문에 주차 공개가 실패하면 안 된다.
- 검증: `tsc --noEmit`, `npm run build` 통과. 원격 DB 에서 응답 추가 → 2건 삭제 →
  복구를 거치며 집계가 7 → 10 → 8 → 10 으로 움직이는지 확인하고 롤백했다.

### 2026-08-10 — 알림 발송 결과 표시 · 문의 유입 표시

어드민 점검 2순위. 이미 있는 정보를 화면에 안 보여주던 것들.

- 주차를 공개하면 발송 결과(`sent`/`skipped`/`failed`)를 리다이렉트 쿼리로 넘겨
  `NotifyBanner` 로 띄운다. 그전에는 `notifyActorsWeekOpen()` 의 반환값을
  호출부에서 그냥 버려서, 대표가 몇 명에게 갔는지 알 수 없었다.
- 상담 문의 화면에 문의별 유입 태그와 **유입 경로 집계**를 추가했다.
  `inquiries.source` 는 진작 저장되고 있었는데 표시하지 않고 있었다.
- **`listInquiries()` 는 컬럼을 나열하지 않고 `select('*')` 를 쓴다.**
  홈페이지 쪽에서 준비 중인 `medium`/`campaign`/`content` 가 아직 DB 에 없어서,
  나열하면 마이그레이션 적용 전에 조회가 깨진다. 값이 `unknown` 이면 없는 것으로 친다.
- 검증: `tsc --noEmit`, `npm run build` 통과. 원격 DB 에 문의 3건을 넣어
  UTM 컬럼이 없는 상태에서도 조회와 유입 집계가 동작하는지 확인하고 롤백했다.

### 2026-08-09 — 배포 준비 (로그인 시도 제한 · robots 차단)

배포하면 어드민이 공개 인터넷에 노출된다. 올리기 전에 막아둔 것들.

- 마이그레이션 `20260809000006_admin_login_attempts.sql` — **원격 DB 에 적용 완료**.
- `login-throttle.ts` 신설 — IP 기준 15분 안에 5번 틀리면 15분 잠금.
  Vercel 은 서버리스라 메모리에 카운트를 둘 수 없어 테이블을 쓴다.
  제한 장치가 고장 나도 로그인 자체를 막지는 않는다 (조회 실패 시 통과).
- `robots.ts` — 앱 전체 검색엔진 차단. 경로를 나열하지 않는다(공개 파일이라
  적으면 숨은 주소를 알려주는 꼴). 실제 통제는 토큰과 로그인이 한다.
- README 에 [배포](#배포-vercel) 순서와 **배포 후 점검 목록** 추가.
- 검증: `tsc --noEmit`, `npm run build` 통과(`/robots.txt` 생성 확인).
  원격 DB 에서 잠김·창 만료·잠금 해제 3가지 판정을 확인하고 롤백했다.

### 2026-08-09 — 주차 공개 시 배우에게 카카오 알림

주차를 열어도 배우가 우연히 링크를 들어와야 알 수 있었다. 켜는 순서와 조건은 위
[주차 공개 알림](#주차-공개-알림-카카오) 참고.

- 마이그레이션 `20260809000005_actor_kakao_notify.sql` — **원격 DB 에 적용 완료**.
  `actor_accounts` 에 `kakao_refresh_token` / `kakao_refresh_expires_at` /
  `notify_enabled` / `notified_weeks` 추가.
- `kakao-login.ts` 가 refresh_token 을 받아오고, 토큰 갱신·메모 발송 함수를 갖는다.
- `actor-notify.ts` 신설 — 대상 선별, 토큰 갱신(회전 시 저장), 중복 발송 방지.
- 기수 전체 공개와 배우 개별 공개 양쪽에 연결. 닫을 때는 보내지 않는다.
- 어드민 배우 상세에 `주차 공개 알림` 상태, 기수 화면에 알림 가능 인원 표시.
- **`KAKAO_ACTOR_SCOPES` 가 비어 있으면 알림 없이 기존 동작 그대로다** — 콘솔에서
  동의항목을 켜기 전에 스코프를 요청하면 로그인이 막히므로 일부러 opt-in 으로 뒀다.
- 검증: `tsc --noEmit`, `npm run build` 통과. 원격 DB 에서 트랜잭션으로 발송 대상
  선별 4가지 분기(토큰 없음 / 알림 끔 / 이미 보낸 주차 / 정상)를 확인하고 롤백했다.
  **실제 카카오 발송은 시험하지 못했다** — 동의항목이 아직 꺼져 있고 토큰이 없다.

### 2026-08-09 — 어드민 목록에 다음 할 일 표시 · 확인창

어드민 점검 3번 항목. 목록에 응답 숫자만 있어서 "지금 손댈 배우"를 고르려면
일일이 들어가 봐야 했다. 판정 규칙은 위 [배우 상태](#배우-상태-어드민-목록) 참고.

- `src/lib/actor-status.ts` 신설 — 상태·할 일 문장·정렬 순서를 만드는 순수 함수.
- `/admin` 상단에 상태별 인원 요약, 카드마다 상태 뱃지와 할 일 한 줄,
  조치가 필요한 배우가 기수 안에서 위로 오도록 정렬.
- `ConfirmButton` 클라이언트 컴포넌트 추가. 응답 삭제·문의 삭제·학생 보관·
  연동 해제에 확인창을 붙였다 (서버 컴포넌트라 onClick 을 직접 못 단다).
- 상담 문의 화면의 `← 배우 목록` 을 `← 캐릭터포지셔닝 관리` 로 맞췄다.
- 검증: `tsc --noEmit`, `npm run build` 통과. `actor-status.ts` 는 컴파일해서
  7가지 상태 조합과 정렬 순서를 node 로 직접 돌려 전부 확인했다.

### 2026-08-09 — 배우 계정·프로필을 actors.note 에서 분리

어드민 점검에서 가장 시급한 항목으로 꼽힌 것. 배경과 규칙은 위
[actors.note 규칙](#actorsnote-규칙-중요) 참고.

- 마이그레이션 `20260809000004_actor_accounts.sql` — **원격 DB 에 적용 완료**.
  이관 SQL 이 들어 있지만 적용 시점에 마커가 달린 배우는 0명이라 옮겨진 행은 없다.
- `actor-account.ts` 를 테이블 기반으로 재작성. 카카오 조회가 `LIKE` 에서
  인덱스가 걸린 `kakao_user_id` 정확 일치로 바뀌었다.
- 카카오 계정 중복 연결 방지가 앱 코드에서 **DB unique 제약**으로 내려갔다.
- `admin-data.ts` 의 `kakaoLinked` / `actorProfile` 도 테이블에서 읽는다.
- 검증: `tsc --noEmit`, `npm run build` 통과. 원격 DB 에서 트랜잭션으로
  (1) 메모에 가짜 마커를 넣고 편집해도 카카오 연결이 유지되는지,
  (2) 같은 카카오 ID 를 다른 배우에게 붙이면 unique 위반으로 막히는지
  확인하고 모두 롤백했다.

### 2026-08-09 — 퍼스널 브랜딩 ↔ 1:1 코칭 연동

두 트랙이 완전히 분리돼 있어 같은 배우를 코칭 탭에 손으로 다시 등록해야 했다.
`coaching_students.actor_id` 로 잇고 화면을 연결했다. 규칙은 위
[두 트랙의 관계](#두-트랙의-관계) 참고.

- 마이그레이션 `20260809000003_coaching_actor_link.sql` — **원격 DB 에 적용 완료**.
- 배우 상세에 `1:1 코칭 연동` 블록과 버튼 추가. 연동 후에는 코칭 탭 링크로 바뀐다.
- 코칭 탭의 연동된 학생에게 배우 요약(기수·리서치 진행·공개 주차)과
  배우 상세 링크, 연동 해제 버튼 추가.
- 검증: `tsc --noEmit`, `npm run build` 통과. 컬럼 추가 확인.
  **화면 실물 확인은 못 했다** (아래 2026-08-09 주차 항목과 같은 이유).

### 2026-08-09 — 기수별 1~12주차 공개 구조

대표가 주차를 하나씩 열어주는 구조를 만들었다. 규칙은 위
[주차 공개 규칙](#주차-공개-규칙-112주차) 참고.

- 마이그레이션 `20260809000002_program_weeks.sql` — `cohort_weeks`,
  `actor_week_overrides` 생성. **원격 DB 에 적용 완료** (배우 1명, 기수 `샘플`,
  1주차 행만 시딩된 상태).
- 기존 1주차 공개 여부를 `actors.note` 안에 `[[week1_open]]` 문자열로 들고 있던
  임시 구현을 걷어내고 테이블로 옮겼다. 마이그레이션에 이관 SQL 이 들어 있지만
  적용 시점에 마커가 달린 배우는 0명이라 실제로는 아무것도 옮기지 않았다.
- 신규 화면 `/admin/cohort/[기수]` — 주차 제목 편집 + 기수 전체 공개 토글.
- `/admin` 기수 헤더에 `주차 관리 (n/12 공개)` 링크, 배우 카드에 1~12 진행 표시.
- `/admin/[배우]` 의 1주차 전용 블록을 12주차 목록으로 교체. 주차마다 유효 공개
  상태와 근거(기수 공개 / 이 배우만 공개 / 비공개)를 보여주고, 개별 공개·개별
  차단·기수 설정 따르기를 고를 수 있다.
- `/s/[token]` 은 공개된 주차의 번호와 이름만 보여준다.
- 검수 툴 제목을 `1주차 · 퍼스널 리서치 툴` 로 바꿨다 — 이 툴이 1주차 프로그램이다.
- 검증: `npx tsc --noEmit` 과 `npm run build` 통과, 새 테이블 조회 SQL 확인.
  **어드민 화면 실물 확인은 못 했다** — 이 체크아웃에 `.env.local` 이 없어
  service_role 키 없이는 로컬 실행이 안 된다. 배포 후 화면 확인이 필요하다.

## 관련 파일

- `../퍼스널리서치_말풍선툴.html` — Phase 0 로컬 툴.
  집계·말풍선·보고서 렌더가 순수 함수로 들어있어 어드민으로 그대로 이식한다.
  인터넷이 안 되거나 종이 응답지를 받았을 때의 대비책으로도 남겨둔다.

## 상담 CRM

배우 상세 어드민에서 상담 세션, 상담 원문, AI 분석 초안, 검수 상태와 후속 조치를 관리한다. 원문은 `actors.note`가 아니라 `consultation_transcripts`에 저장하며, 브라우저 localStorage에는 저장하지 않는다. AI 분석은 자동 확정되지 않고 담당자가 승인해야 한다.

### 상담 CRM 환경변수

- `DEEPSEEK_API_KEY`: 서버 전용 DeepSeek API 키
- `DEEPSEEK_MODEL`: 사용할 모델(기본 `deepseek-chat`)
- `DEEPSEEK_ANALYSIS_ENABLED`: 운영 환경에서 분석 기능을 켤 때 사용하는 설정값

Vercel에서는 위 세 변수와 `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
Google 관리자 로그인 변수, `SESSION_SECRET`을 최소 Production에 등록한다.
`SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_ADMIN_CLIENT_SECRET`, `SESSION_SECRET`,
`DEEPSEEK_API_KEY`, `KAKAO_PRIMARY_ADMIN_KEY`는
절대 `NEXT_PUBLIC_` 접두사를 붙이지 않는다. Preview에서 실제 카카오/DeepSeek를 시험할 때는
Preview 도메인을 Kakao Developers에 별도로 등록하고, 운영 키와 분리된 값을 사용한다.

DeepSeek 키가 없어도 상담 원문 저장과 빌드는 정상 동작하며, 분석 요청은 실패 상태로 기록된다. 분석 요청 전 전화번호·이메일·주민등록번호·카카오 ID 등을 마스킹하고 배우 이름은 `ACTOR_001`로 치환한다. 결과는 내부 검수용 초안이다.

클로바노트는 비공식 API나 공유 링크를 사용하지 않는다. 클로바노트에서 텍스트를 복사해 상담 원문에 붙여넣거나 `.txt` 파일을 등록하고 출처를 `클로바노트 가져오기`로 선택한다. 향후 CLOVA Speech API를 붙일 수 있도록 세션/트랜스크립트 구조를 분리했다.

### 상담 CRM 마이그레이션

배포 전 Supabase SQL Editor 또는 마이그레이션 도구로 `supabase/migrations/20260813000001_consultation_crm.sql`과 `supabase/migrations/20260813000002_consultation_fk_indexes.sql`을 기존 마이그레이션 이후에 적용한 다음 앱을 배포한다. 두 마이그레이션은 원격 프로젝트에 적용 완료되었으며, 기존 데이터는 삭제하거나 초기화하지 않는다.
### 카카오 연결 해제 웹훅

배우가 카카오 설정 화면에서 직접 연결을 해제한 경우에도 어드민의 연결 상태를 자동으로 동기화한다.

- Kakao Developers에서 연결 해제 웹훅 URL을 `https://<도메인>/api/actor/kakao/unlink`로 등록한다.
- `KAKAO_PRIMARY_ADMIN_KEY`에는 웹훅 인증에 사용할 Kakao Developers 대표 어드민 키를, `KAKAO_APP_ID`에는 카카오 앱 ID를 설정한다.
- 엔드포인트는 카카오의 웹훅 인증 헤더를 확인하고, `app_id`와 `user_id`가 일치할 때만 연결 정보와 알림 토큰을 초기화한다.
- 카카오의 재시도 방지를 위해 잘못된 요청이나 처리 오류에도 HTTP 200을 반환하며, 서비스의 배우 프로필/상담 데이터는 삭제하지 않는다.
> 운영 주의: `KAKAO_PRIMARY_ADMIN_KEY`는 일반 REST API 키가 아니라 Kakao Developers의 대표 어드민 키를 사용한다.
### 배포 전 반복 점검

`npm run check`로 TypeScript 검사와 프로덕션 빌드를 한 번에 실행한다.
