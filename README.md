# Co-Works Reservation System

자유전공학부 학생회 코웍스(Co-Works) 공간 예약 시스템입니다.  
기존 Google Calendar 기반 예약 방식의 불편함을 개선하기 위해 제작되었습니다.

---

## 배포 링크

- https://co-works-reservation-system.web.app/
- 관리자 페이지: https://co-works-reservation-system.web.app/admin.html

---

## 프로젝트 소개

기존 예약 시스템은 Google Calendar를 기반으로 운영되어 다음과 같은 문제가 존재했습니다.

- 전체 예약 현황을 한눈에 보기 어려움
- 중복 예약 발생 가능
- 예약 착오 발생
- 장시간 예약 관리의 어려움

본 프로젝트는 이러한 문제를 해결하기 위해 개발된 웹 기반 회의실/공간 예약 시스템입니다.

---

## 주요 기능

### 예약 기능

- 드래그(PC) / 터치 드래그(모바일) 기반 시간 선택
- 최대 6시간 예약 제한 (1인 하루 최대 6시간)
- 24시간제 지원
- 중복 예약 방지
- 예약 취소 기능 (취소 사유 입력 가능)
- 예약/취소 시 이메일 알림 발송

### 사용자 입력 정보

- 학번
- 이름
- Gmail 계정
- 이용 목적

### 예약 현황 시각화

달력에서 날짜별 예약 현황을 색상으로 표시합니다.

| 상태 | 색상 |
|---|---|
| 예약 없음 | 🔵 파란색 |
| 예약 적음 | 🟢 초록색 |
| 절반 이상 예약 | 🟠 주황색 |
| 거의 마감 | 🔴 빨간색 |

### 관리자 페이지 (`admin.html`)

- Firebase Auth 로그인 (지정된 관리자 이메일만 접근 가능)
- 전체 예약 목록 조회 (마스킹 없이 학번/이름/이메일/목적 표시)
- 통계 (전체/오늘/이번 달 예약 수, 날짜별 예약 수)
- 날짜/이름/학번 검색·필터
- 비밀번호 없이 강제 취소 (취소 사유 입력 필수, `cancellationLogs` 컬렉션에 기록)

### 기타 기능

- 예약자 이름 마스킹 표시 (예: 이*원)
- 새로고침 후에도 예약 유지
- 월별 달력 이동
- 모바일 반응형 레이아웃

---

## 기술 스택

### Frontend

- HTML / CSS / Vanilla JavaScript (빌드 도구 없이 정적 파일로 동작)

### Backend / Infra

- Firebase Hosting — 정적 파일 배포
- Firebase Firestore — 예약 데이터 저장 (별도 백엔드 서버 없이 클라이언트에서 직접 접근)
- Firebase Authentication — 관리자 페이지 로그인
- Google Apps Script — 기존 사이트의 예약/취소 이메일 발송 (`google-apps-script/emailWebApp.gs`), 리뉴얼 앱의 메일 발송과 구글 캘린더 동기화 (`google-apps-script/webApp.gs`)

### CI/CD

- GitHub Actions — PR 시 미리보기 배포, `main` 머지 시 Firebase Hosting 자동 배포

> `server/` 디렉터리는 초기에 검토했던 Node.js/Express/MySQL 백엔드 구조이며, 현재 배포된 서비스에서는 사용하지 않습니다.

---

## 프로젝트 구조

```text
co-works_reservation/
├─ index.html              # 예약 페이지
├─ script.js
├─ admin.html               # 관리자 페이지
├─ admin.js
├─ admin.css
├─ style.css
├─ emailConfig.js           # Google Apps Script 웹앱 URL / 시크릿 설정
├─ google-apps-script/
│  ├─ emailWebApp.gs        # 기존 사이트의 이메일 발송용 Apps Script 소스 (script.google.com에 붙여넣는 코드)
│  └─ webApp.gs             # 리뉴얼 앱의 메일·캘린더 Apps Script 소스
├─ firebase.json
├─ firestore.rules
└─ server/                  # 미사용 (레거시 백엔드 초안)
```

---

## Firestore 컬렉션 구조

### `reservations`

| 필드 | 설명 |
|---|---|
| date | 예약 날짜 (`YYYY-MM-DD`) |
| time / endTime | 시작/종료 시간 (`HH:00`) |
| studentId | 학번 |
| name | 이름 |
| email | Gmail 주소 |
| purpose | 이용 목적 |
| passwordHash | 취소 비밀번호 해시(SHA-256) |
| createdAt | 생성 시각 |

### `reservationSlots`

시간 단위(`{date}_{hour}`) 중복 예약 방지를 위한 보조 컬렉션입니다.

### `cancellationLogs`

관리자 강제 취소 시 기록되는 로그입니다 (취소 사유, 취소한 관리자 이메일, 원본 예약 정보 포함). 관리자만 read/create 가능합니다.

---

## 실행 방법

### 로컬 실행

`index.html` 또는 `admin.html`을 Live Server 등으로 실행합니다. 별도 백엔드 서버 실행이 필요 없습니다.

### 배포

`main` 브랜치에 머지되면 GitHub Actions가 자동으로 Firebase Hosting에 배포합니다. Firestore 보안 규칙은 별도로 배포해야 합니다.

```bash
firebase deploy --only firestore:rules
```

---

## 리뉴얼 앱 (`web/`)

`refactor/vite-react` 브랜치에서 만드는 새 앱입니다. main에 합치기 전까지 지금 배포된 서비스(루트의 `index.html`, `admin.html`)는 그대로 돕니다. 합치기 전 main은 `backup/main-20261204` 브랜치에 남겨 두었습니다.

- Vite + React 19 + TypeScript, Bun, oxlint/oxfmt
- Google 로그인(`@korea.ac.kr`만), 30분 단위 예약(한 번에·하루 최대 6시간, 오늘부터 90일 뒤까지), 30분 단위 부분 취소
- PC는 주간 그리드, 모바일은 iOS(Liquid Glass)·Android(Material 3 Expressive) 스타일의 일간 타임라인
- 관리 페이지는 PC 전용: 예약 관리·통계·CSV, 강제 취소와 취소 기록, 권한 관리, 인수인계

### 폴더

```text
web/
├─ src/domain/    # 시간·선택 규칙·부분 취소 계획 (순수 함수, 단위 테스트)
├─ src/data/      # Firestore 읽기·쓰기, Zod 스키마
├─ src/auth/      # 로그인 세션과 역할
├─ src/desktop/   # PC 화면
├─ src/mobile/    # 모바일 화면
├─ src/admin/     # 관리 페이지 (PC 전용)
├─ src/lib/       # Firebase 초기화, 메일·캘린더 알림
├─ tests/rules/   # 보안 규칙 테스트 (에뮬레이터)
└─ scripts/       # 에뮬레이터 시드, 기존 예약 옮기기
```

### 로컬 실행

[Bun](https://bun.sh)과 JDK 21 이상이 필요합니다(Firebase 에뮬레이터용, macOS는 `brew install openjdk@21`). 운영 Firestore는 건드리지 않고 에뮬레이터만 씁니다.

터미널 1에서 Auth·Firestore 에뮬레이터를 띄웁니다(UI: http://127.0.0.1:4000).

```bash
cd web
bun install
bun run emulators
```

터미널 2에서 예시 데이터(`minsu22@korea.ac.kr` 슈퍼 관리자, 예약 몇 건)를 넣고 앱을 띄웁니다(http://localhost:5173). 에뮬레이터를 다시 켜면 데이터가 비므로 `seed`도 다시 실행합니다.

```bash
cd web
bun run seed
VITE_USE_EMULATORS=true bun run dev
```

에뮬레이터 모드에서는 로그인 화면에 **개발용 로그인**이 보여, 아무 `@korea.ac.kr` 이메일로 바로 들어갈 수 있습니다. 운영 빌드에는 나오지 않습니다.

### 검사와 테스트

`check`는 oxlint, oxfmt, 타입 검사, 단위 테스트를, `test:rules`는 에뮬레이터를 띄워 보안 규칙 테스트를, `build`는 `web/dist` 빌드를 돌립니다.

```bash
bun run check
bun run test:rules
bun run build
```

PR을 열면 GitHub Actions가 위 세 가지를 돌리고 미리보기 채널에 배포합니다. 미리보기는 주소만 다르고 **운영 Firestore에 연결**되므로, 기능 확인은 아래 "테스트 사이트"에서 합니다.

### 환경 변수

빌드할 때 읽습니다. CI에서는 GitHub 저장소 **Variables**(Settings → Secrets and variables → Actions → Variables)에 넣습니다. 모두 브라우저로 나가는 값이라 비밀이 아닙니다. Apps Script는 시크릿 대신 로그인 토큰으로 요청자를 확인합니다. 로컬에서는 `web/.env.local`에 넣고, 이 파일은 커밋하지 않습니다.

| 변수 | 뜻 |
|---|---|
| `VITE_APPS_SCRIPT_URL` | 메일·캘린더 Apps Script 웹 앱 주소 (아래 "Apps Script 설정"). 비우면 메일과 캘린더를 모두 보내지 않음 |
| `VITE_CALENDAR_SYNC` | `true`일 때만 캘린더 동기화. 전환 전에는 비워 둠 |
| `VITE_USE_EMULATORS` | 로컬 개발에서만 `true` |
| `VITE_FIREBASE_ENV` | `test`면 테스트 프로젝트(`coworks-test`)에 연결. 비우면 운영. `bun run deploy:test`가 알아서 넣음 |

### 새 Firestore 컬렉션

기존 컨렉션(`reservations`, `reservationSlots`, `cancellationLogs`)은 건드리지 않고 아래를 씁니다. 규칙은 `firestore.rules` 아래쪽에 덧붙여 있습니다.

| 컨렉션 | 내용 | 읽기 |
|---|---|---|
| `bookings` | 날짜, 30분 칸 시작·끝(0~48), uid, 가린 이름, 목적 | 학교 계정 |
| `slots/{날짜}_{칸}` | 칸마다 하나, 중복 예약 방지. `q`는 차지한 하루 한도 자리 | 학교 계정 |
| `publicDays/{날짜}` | 그날 찬 칸 번호(`taken`)만 모은 공개 요약. uid와 예약 ID가 없음 | 학교 계정, 로그인하지 않으면 오늘부터 한 번에 일주일치까지 목록만 |
| `dayClaims/{uid}_{날짜}` | 하루 한도 자리 12개(`held`). 칸마다 한 자리를 차지해 하루 6시간을 넘지 못하게 함 | 본인·관리자 |
| `bookingDetails` | 실명·이메일·학번 | 본인·관리자 |
| `users/{uid}` | 다음 예약에 채울 학번 | 본인 |
| `admins/{이메일}` | 관리자 목록 | 관리자(본인 문서는 본인도) |
| `meta/roles` | `superEmail` 한 명, 마지막 권한 변경 기록 `lastLog` | 관리자 |
| `roleLogs` | 관리자 추가·해제·슈퍼 관리자 넘기기 기록, 고칠 수 없음 | 관리자 |
| `meta/handover` | 인수인계 체크 상태 | 관리자 |
| `cancelLogs/{예약 ID}` | 강제 취소 기록. 날짜·시간·이름·이메일은 지운 예약과 같아야 하고, 고칠 수 없음 | 관리자 |

로그인하지 않아도 `publicDays`로 찬 시간을 볼 수 있고, 예약할 때 로그인합니다. 규칙이 비로그인 조회를 오늘부터 일주일치씩만 허용하므로 달력에는 예약 밀도가 나오지 않습니다. 누가 잡았는지 알 수 없어 맞붙은 예약은 한 덩어리로 보입니다. 이름과 목적은 `bookings`에만 있어 로그인해야 보입니다. 카카오톡 안의 브라우저에서는 Google 로그인이 막히므로 예약을 기본 브라우저로 넘깁니다.

인스타그램 안의 브라우저에서는 로그인 버튼 대신 Safari나 Chrome으로 열라는 안내를 보여 줍니다. 로그인하는 도중에 브라우저를 옮기면 Firebase가 탭에 저장한 상태가 사라져 `missing initial state` 오류가 나기 때문입니다.

규칙이 서버에서 막는 것: 학교 계정이 아니거나 Google이 아닌 방식(이메일/비밀번호 등)으로 로그인한 접근(찬 칸 조회만 예외), 6시간을 넘는 예약, 한 사람의 하루 합계 6시간 초과, 지난 시간(한국 시각) 예약, 오늘(한국 날짜)부터 90일 뒤를 넘는 날짜의 예약, 칸 문서 없이 만든 예약(=겨친 예약), 이미 가진 칸을 새 예약으로 돌려 같은 시간에 겹쳐 쌓은 예약, 남의 예약 수정·취소, 지난 칸 취소, 슈퍼 관리자가 아닌 사람의 권한 변경, 기록(`roleLogs`)을 남기지 않은 권한 변경, 기록(`cancelLogs`)을 남기지 않은 강제 취소, 지운 예약과 날짜·시간·이름·이메일이 다른 취소 기록, 예약자 정보(`bookingDetails`)를 남겨 둔 예약 삭제, 실제 칸과 다른 공개 요약(`publicDays`) 변경(관리자가 한 번에 12칸 넘게 빼는 것만 예외. 6시간보다 긴 기존 예약을 강제 취소할 때 쓰며, 칸마다 확인하지 않음), 로그인 토큰의 이름과 다른 예약자 이름, 그 이름을 가린 모양이 아닌 `maskedName`.

### 테스트 사이트

https://coworks-test.web.app 은 별도 Firebase 프로젝트(`coworks-test`)를 씁니다. 운영 예약과 데이터가 완전히 나뉘어 있어 마음껏 예약하고 취소해도 됩니다. 아래 명령이 테스트용으로 빌드해 보안 규칙과 사이트를 테스트 프로젝트에만 배포합니다. 이 프로젝트에 권한이 있는 계정으로 `bunx firebase login`을 먼저 해 둡니다.

```bash
cd web
bun run deploy:test
```

메일과 캘린더까지 시험하려면 테스트용 Apps Script를 따로 만들고(아래 "Apps Script 설정", 스크립트 속성은 `coworks-test`의 값, 캘린더는 시험용으로 새로 만든 것), 웹 앱 주소를 `VITE_APPS_SCRIPT_URL`로 넣어 다시 배포합니다.

### 배포와 전환 절차

호스팅은 `web/dist`를 서빙하도록 바뀌어 있어, 이 브랜치가 main에 합쳐지는 순간 새 앱이 운영에 나갑니다. 그 전에 아래를 순서대로 끝내세요.

**미리 해 둘 것** (기존 사이트에 영향 없음)

1. 다음 테스트 배포(`bun run deploy:test`) 뒤 전환 전에, 테스트 사이트에서 브라우저 개발자 도구 콘솔을 열어 둔 채 로그인·예약·취소·관리자 화면·CSV 내보내기·메일·캘린더를 확인합니다. 콘솔에 `Content-Security-Policy` 오류가 나오면 그 기능이 실제로 막힌 것이니 전환 전에 고칩니다(아래 "보안 설정").
2. 운영 Firebase 콘솔 → Authentication에서 **Google** 로그인을 켜고, 승인된 도메인에 배포 주소가 있는지 확인합니다. 새 보안 규칙과 `webApp.gs`는 Google로 로그인한 학교 계정만 받습니다.
3. 아래 "Apps Script 설정"대로 운영용 `webApp.gs`를 배포하고 GitHub 변수 `VITE_APPS_SCRIPT_URL`을 넣습니다. 캘린더도 쓸 거라면 `VITE_CALENDAR_SYNC=true`로 켭니다.
4. 아래 "보안 설정"대로 Firebase 브라우저 API 키에 API 제한을 겁니다.
5. 운영 Firestore 콘솔에서 첫 슈퍼 관리자를 직접 만듭니다. `meta/roles` 문서에 `superEmail: "이름@korea.ac.kr"`, `admins/이름@korea.ac.kr` 문서에 `name`, `grantedBy: "console"`, `grantedAt`(timestamp)을 넣습니다. 이후 관리자 추가는 앱의 권한 관리에서 합니다.
6. 서비스 계정 키를 `GOOGLE_APPLICATION_CREDENTIALS`로 지정하고 `cd web && bun scripts/migrate-legacy.ts`로 옮길 예약을 미리 봅니다(쓰지는 않음).
7. PR을 열어 CI가 통과하는지 확인하고, 전환 시각을 공지합니다.

**전환** (7번에서 공지한 시각에 이어서 진행. 8번부터 10번 배포가 끝날 때까지 예약 중단)

8. 보안 규칙을 배포합니다: `firebase deploy --only firestore:rules --project default`. 이 규칙은 기존 컬렉션(실명·학번·이메일이 누구에게나 열려 있던 `reservations` 등)을 잠가서, **배포하는 순간 기존 사이트는 더 이상 동작하지 않습니다**. 먼저 잠가야 옮기는 도중에 기존 사이트로 들어온 예약이 빠지지 않습니다.
9. 규칙이 퍼지는 데 몇 분 걸릴 수 있으니, 기존 사이트를 새로고침해 예약 현황이 더 이상 뜨지 않는지 확인합니다. 그다음 `web` 폴더에서 `bun scripts/migrate-legacy.ts --apply`로 남은 기존 예약을 옮깁니다. 관리자 권한(Admin SDK)으로 실행돼 규칙에 막히지 않습니다. 겹치는 건은 건너뛰고 알려 주니 관리자가 조율합니다. 이미 옮긴 예약은 건너뛰므로 여러 번 실행해도 됩니다.
   - 캘린더를 쓴다면, 건너뛴 건까지 조율한 뒤 PR을 합치기 전에 운영용 Apps Script의 스크립트 속성 `LEGACY_MIGRATED_FROM`에 `--apply`를 실행한 날짜(한국 날짜, 예: `2027-01-15`)를 넣습니다. 여러 번 실행했다면 오류 없이 끝난 첫 실행의 날짜입니다. 그날부터의 옛 자동 일정은 각 날짜가 처음 동기화될 때 새 일정으로 바뀝니다. 넣지 않으면 옛 일정이 지워지지 않아 새 일정과 겹쳐 보입니다. 이관하지 않은 지난 날짜의 일정은 어느 쪽이든 남습니다.
10. PR을 main에 합칩니다. GitHub Actions가 새 앱을 운영에 배포합니다.

**전환 뒤**

11. 운영 주소에서 로그인·예약·취소·메일·캘린더를 한 번씩 확인합니다.
12. 기존 메일 스크립트(`emailWebApp.gs`)와 코드에 시크릿이 공개돼 있는 기존 캘린더 스크립트를 "배포 관리"에서 보관 처리해 아무도 부르지 못하게 합니다.
13. 운영 Firebase 콘솔 → Authentication → 로그인 방법에서 **이메일/비밀번호**가 켜져 있으면 끕니다. 기존 `admin.html`만 쓰던 방식입니다. 새 보안 규칙이 이미 이 방식의 접근을 막지만, 쓰지 않는 로그인 통로를 남겨 두지 않기 위해서입니다.

**되돌리기**: 기존 예약은 옮긴 뒤에도 지워지지 않습니다. main에 합치기 전이라면 `git checkout origin/main -- firestore.rules && firebase deploy --only firestore:rules --project default`로 기존 사이트가 다시 동작합니다. 합친 뒤라면 합친 커밋을 되돌려(revert) main에 올리고, 되돌린 `firestore.rules`를 배포합니다. 13번에서 이메일/비밀번호 로그인을 껐다면 다시 켜야 기존 `admin.html`에 로그인할 수 있습니다. 새 앱에서 만든 예약은 기존 사이트에 나오지 않습니다. 되돌린 뒤에는 `web` 폴더에서 `bun scripts/migrate-legacy.ts --undo`로 옮겨 둔 예약을 새 앱에서 지웁니다. 그대로 두면 다시 전환할 때, 그사이 기존 사이트에서 취소된 예약이 남아 자리를 막습니다. 새 앱에서 강제 취소한 예약은 기록이 남아 있어 다시 전환해도 옮기지 않고, 스크립트가 건수를 알려 줍니다. 캘린더를 썼다면 스크립트 속성 `LEGACY_MIGRATED_FROM`도 지우고, 다시 전환할 때 새 날짜를 넣습니다.

### 알려진 한계

- **예약자 이름**은 로그인 토큰의 이름과 같아야 하지만, Firebase는 로그인한 사용자가 자기 표시 이름을 API로 직접 바꾸는 것을 허용합니다(`updateProfile`). 앱에는 그런 화면이 없지만, 마음먹고 바꾸면 토큰의 이름도 따라 바뀌어 규칙이 알아챌 수 없습니다. 본인 확인은 이름이 아니라 함께 남는 이메일로 하세요. 이모지나 결합 문자가 든 이름은 규칙이 글자 경계를 알 수 없어, 자기 이름을 덜 가리는 것까지는 막지 못합니다.
- **공개 요약**(`publicDays`)은 앱이 예약·취소와 같은 요청에서 고칩니다. 규칙은 거짓으로 바꾸는 것은 막지만 빠뜨리는 것은 막지 않습니다(문서 접근 20회 한도 때문). 앱을 거치지 않고 요약을 빠뜨리면 로그인하지 않은 사람에게만 그 칸이 틀리게 보이고, 로그인한 화면과 중복 예약 방지는 그대로입니다. 틀어졌거나 요약이 생기기 전 데이터가 있으면 `web` 폴더에서 `bun scripts/migrate-legacy.ts --rebuild-public`으로 다시 만듭니다. 기본 대상은 운영이고, 테스트 사이트는 앞에 `GCLOUD_PROJECT=coworks-test`를 붙입니다.
- **하루 6시간 합산**은 새로 만든 예약만 셉니다. 옮긴 기존 예약은 하루 한도 자리를 차지하지 않아, 그날 기존 예약이 있는 사람은 새 예약을 6시간 더 할 수 있습니다.
- **캘린더**에는 실명 대신 가린 이름과 사용 목적만 올립니다. 직접 넣은 일정은 건드리지 않습니다.
- **본인 취소 메일**은 예약이 이미 지워진 뒤라 시간을 브라우저가 알려 줍니다. 받는 사람은 언제나 요청한 본인이라 남에게 보낼 수는 없습니다. 메일 요청은 한 사람당 10분에 30번(캘린더 동기화는 따로 셈), 예약·본인 취소 메일은 20통으로 제한하고, 마지막 메일 뒤 6시간이 지나면 다시 셉니다.
- **캘린더 동기화**는 한 사람당 15번까지 하고, 마지막 동기화 뒤 10분이 지나면 다시 셉니다. 한 번에 하나씩 처리하므로 요청이 몰리면 메일도 최대 30초 기다리고, 그래도 차례가 오지 않으면 그 요청은 처리되지 않습니다. 빠진 날짜는 그날 예약이 다시 바뀔 때 맞춰집니다. 강제 취소를 이어서 15건 넘게 하면 그 뒤의 취소는 메일은 가지만 캘린더에는 바로 반영되지 않습니다.
- **부분 취소**는 남는 시간이 네 조각 이상으로 나뉘면 한 번에 하지 못할 수 있습니다(긴 예약일수록 먼저 걸리고, 세 조각까지는 언제나 됨). Firestore가 묶음 요청 하나에 규칙의 문서 접근을 20회까지만 받기 때문입니다. 앱이 미리 막고 나눠서 취소하라고 안내합니다. 계산은 `web/src/domain/cancelPlan.ts`에 있습니다.
- **문서 접근 한도**는 운영과 같은 환경에서 확인하지 못했습니다. Firestore 문서에는 묶음 전체 20회와 별도로 쓰기 하나마다 10회 한도가 있습니다. 4시간 30분 이상 예약은 만들 때, 5시간 이상 예약은 통째로 취소할 때 예약 문서 하나를 검사하며 다른 문서를 10개 넘게 읽는데, 에뮬레이터는 같은 요청에서 쓰는 문서를 세지 않는 것으로 보여 통과합니다. 운영도 그런지는 문서에 없습니다. 전환 전에 테스트 사이트에서 6시간 예약, 통째 취소, 강제 취소, 마지막 30분 취소, 세 조각으로 나누는 취소가 되는지 꼭 확인하세요.
- **강제 취소 메일**은 관리자 한 사람당 30통까지 보내고, 마지막 메일 뒤 6시간이 지나면 다시 셉니다. 한도를 넘으면 예약은 취소되지만 메일은 가지 않고, 화면에는 표시되지 않습니다(브라우저 콘솔에만 남음). 한꺼번에 30건 넘게 취소할 때는 나머지 예약자에게 직접 알려 주세요.
- `webApp.gs`는 실제 Gmail·구글 캘린더에서는 아직 돌려 보지 않았습니다. 첫 배포 뒤 예약 하나를 만들고 취소해 메일과 캘린더에 반영되는지 확인하세요.
- **옮긴 기존 예약**은 로그인 계정과 연결돼 있지 않아 본인의 '내 예약'에 나오지 않고, 취소는 관리자가 대신합니다.

### 보안 설정

- **보안 헤더**는 `firebase.json`에 있습니다. 다른 사이트가 이 사이트를 프레임에 넣는 것(클릭재킹)과 MIME 추측을 막고, 다른 사이트로 주소 전체가 넘어가지 않게 하며, 카메라·위치 같은 기능을 끕니다.
- **CSP(콘텐츠 보안 정책)**는 `Content-Security-Policy`로 실제 적용됩니다. 허용하지 않은 주소의 스크립트·연결·이미지와 인라인 스크립트·스타일은 브라우저가 막습니다. 로컬에서는 빌드한 화면과 Google 계정 선택 창이 열리는 것까지만 확인했고, 로그인 완료와 메일·캘린더 응답은 테스트 사이트에서 확인해야 합니다. 콘솔에 오류가 나오면 막힌 주소를 `firebase.json`의 해당 항목(`connect-src` 등)에 더합니다. `img-src`의 `cleardot.gif`는 Firestore SDK가 연결이 끊겼을 때 인터넷 상태를 확인하는 이미지입니다. 개발자 도구 Issues 탭에 `eval` 차단이 한 건 보일 수 있는데, zod가 `eval`을 쓸 수 있는지 시험하는 것이라 기능에는 영향이 없습니다. `unsafe-eval`은 넣지 마세요.
- **Firebase API 키**는 브라우저에 공개되는 값입니다. Google Cloud 콘솔 → API 및 서비스 → 사용자 인증 정보에서 이 키를 열고 **API 제한사항**을 Identity Toolkit API, Token Service API, Cloud Firestore API로만 좁힙니다. **웹사이트(HTTP 리퍼러) 제한은 걸지 마세요.** Apps Script가 같은 키로 Google 서버에서 로그인 토큰을 확인하는데, 이 요청에는 리퍼러가 없어 막힙니다.
- **App Check**는 넣지 않았습니다. Firestore에 App Check를 시행하면 Apps Script의 Firestore 읽기가 막혀 메일과 캘린더가 멈춥니다. 남용은 규칙(학교 계정, 하루 6시간)과 Apps Script 요청 한도로 막습니다.
- **의존성 감사**: Dependabot은 GitHub Actions 버전만 올립니다(`.github/dependabot.yml`). 액션은 태그가 아니라 커밋 SHA로 고정하고, Dependabot이 SHA와 뒤의 버전 주석을 함께 올립니다. `web/` 패키지는 Dependabot이 아직 Bun 1.4 lockfile을 읽지 못해, `Dependency audit` 워크플로가 매주와 의존성을 바꾸는 PR에서 `bun audit`으로 배포 패키지의 high 이상 취약점을 검사합니다. 개발 도구(firebase-tools)의 취약점은 배포되지 않아 검사에서 뺍니다.

---

## 관리자 권한과 인수인계

> 아래의 슈퍼 관리자/관리자 구조는 리뉴얼 앱(`web/`)에 구현돼 있습니다. 지금 배포된 `admin.html`은 아직 이메일 목록 방식이므로, 전환 전까지는 [현재 배포 버전의 관리자 변경](#현재-배포-버전의-관리자-변경) 절차를 따르세요.

### 권한 구조

| 역할 | 인원 | 할 수 있는 일 |
|---|---|---|
| 슈퍼 관리자 | 항상 1명 | 관리자의 모든 기능 + 관리자 추가·권한 해제 + 슈퍼 관리자 넘기기 |
| 관리자 | 여러 명 | 전체 예약 조회(마스킹 없음), 강제 취소, 취소 기록 조회 |

- 관리 페이지는 PC에서만 제공합니다. 모바일에서는 관리 메뉴가 보이지 않습니다.
- 관리자는 `@korea.ac.kr` 계정만 지정할 수 있습니다.
- 슈퍼 관리자는 자기 권한을 해제할 수 없습니다. 그만둘 때는 먼저 다른 관리자에게 넘깁니다.
- 슈퍼 관리자는 이미 관리자인 사람에게만 넘길 수 있고, 넘긴 사람은 관리자로 남습니다. 넘기기는 두 사람의 역할을 한 트랜잭션에서 함께 바꿉니다.
- 관리자는 Firestore `admins/{email}` 문서가 있는 사람이고, 슈퍼 관리자는 `meta/roles` 문서의 `superEmail` 한 명입니다. 실제 검사는 `firestore.rules`가 서버에서 합니다. 화면에서 메뉴를 숨기는 것은 보안 장치가 아닙니다.

### 인수인계 체크리스트

담당자가 바뀔 때 순서대로 진행합니다. 관리 페이지의 **인수인계** 화면에도 같은 목록이 있습니다.

**앱 안에서**

1. 새 담당자가 `@korea.ac.kr` 구글 계정으로 코웍스에 한 번 로그인해 계정이 정상인지 확인합니다.
2. 슈퍼 관리자가 **권한 관리**에서 새 담당자 이메일을 관리자로 추가합니다.
3. 새 담당자 행의 **슈퍼 관리자 넘기기**를 누르고, 확인란에 상대 이메일을 입력해 넘깁니다.
4. 새 슈퍼 관리자가 이전 담당자와 더 이상 활동하지 않는 관리자의 권한을 해제합니다.

**앱 밖에서 (콘솔 · 계정)**

5. Google Cloud 콘솔 IAM에서 `co-works-reservation-system` 프로젝트에 새 담당자를 소유자로 추가하고 이전 담당자를 뺍니다.
6. GitHub 저장소 Admin 권한을 새 담당자에게 주고, 배포용 시크릿 `FIREBASE_SERVICE_ACCOUNT_CO_WORKS_RESERVATION_SYSTEM`이 그대로 있는지 확인합니다.
7. 메일·캘린더를 보내는 Apps Script는 학생회 공식 구글 계정 소유입니다. 공식 계정 비밀번호와 2단계 인증 수단을 넘깁니다.
8. Apps Script 프로젝트 설정의 스크립트 속성(`FIREBASE_API_KEY`, `FIREBASE_PROJECT_ID`, `CALENDAR_ID`, `LEGACY_MIGRATED_FROM`)이 그대로인지, 웹 앱 배포가 공식 계정 소유인지 확인합니다. 교체할 공유 시크릿은 없습니다.

**알아 둘 것**

- 슈퍼 관리자는 항상 1명입니다. 그만두는 사람은 해제되기 전에 반드시 넘겨야 합니다.
- `firestore.rules`는 GitHub Actions가 배포하지 않습니다. 바꿨다면 `firebase deploy --only firestore:rules`로 직접 배포합니다.

### 현재 배포 버전의 관리자 변경

1. Firebase 콘솔 → Authentication → 이메일/비밀번호 로그인 활성화 후 관리자 계정 생성
2. `admin.js`의 `ADMIN_EMAILS`와 `firestore.rules`의 `isAdmin()` 이메일 목록을 관리자 이메일로 맞추기 (두 곳을 항상 함께 수정)
3. `firestore.rules` 배포

---

## 이메일 알림 설정 (기존 사이트)

기존 사이트는 예약 확정 / 취소 시 학생 회 공식 구글 계정으로 발송되는 Google Apps Script 웹앱을 사용합니다.

1. 학생회 공식 구글 계정으로 [script.google.com](https://script.google.com) 접속 후 새 프로젝트 생성
2. `google-apps-script/emailWebApp.gs` 내용을 그대로 붙여넣고, `SHARED_SECRET` 값을 임의의 문자열로 변경
3. 배포 → 새 배포 → 웹 앱 (실행 계정: 나, 액세스 권한: 모든 사용자)로 배포
4. 발급된 웹 앱 URL과 2번에서 정한 시크릿을 `emailConfig.js`의 `webAppUrl` / `secret`에 입력

## Apps Script 설정 (리뉴얼 앱 메일·캘린더)

리뉴얼 앱은 예약·취소 때마다 `google-apps-script/webApp.gs`를 부릅니다. 브라우저는 시크릿 대신 Firebase 로그인 토큰과 문서 ID만 보내고, 스크립트가 토큰을 Google에 확인한 뒤 그 사람 권한으로 Firestore를 읽어 메일 받는 사람과 내용, 그날 캘린더 일정을 정합니다. 그래서 주소가 알려져도 남에게 임의의 메일을 보내거나 캘린더를 실제 예약과 다르게 바꿀 수 없습니다.

| 요청 | 누가 | 받는 사람·내용 |
|---|---|---|
| 예약 확정 메일 | 예약한 본인, 만든 지 10분 안, 한 번만 | Firestore의 예약·예약자 정보 |
| 본인 취소 메일 | 로그인한 학교 계정 | 요청자 본인 주소로만 |
| 강제 취소 메일 | 그 취소 기록을 남긴 관리자, 10분 안, 한 번만, 한 사람당 30통까지 | Firestore의 취소 기록(보안 규칙이 지운 예약의 예약자 정보와 같은지 확인) |
| 캘린더 동기화 | 로그인한 학교 계정은 오늘부터의 날짜, 관리자는 지난 날짜도. 한 사람당 10분에 15번 | Firestore의 그날 예약 |

1. 학생회 공식 구글 계정(캘린더를 쓸 거라면 그 캘린더 편집 권한이 있는 계정)으로 [script.google.com](https://script.google.com)에서 새 프로젝트를 만듭니다.
2. `google-apps-script/webApp.gs` 내용을 그대로 붙여넣습니다.
3. 프로젝트 설정 → 스크립트 속성에 아래 값을 넣습니다.

   | 속성 | 값 |
   |---|---|
   | `FIREBASE_API_KEY` | `web/src/lib/firebase.ts`의 `apiKey` |
   | `FIREBASE_PROJECT_ID` | `co-works-reservation-system` |
   | `CALENDAR_ID` | 캘린더를 쓸 때만. 캘린더 설정 → 캘린더 통합의 캘린더 ID |
   | `LEGACY_MIGRATED_FROM` | 처음에는 비워 둠. 전환 9번에서 기존 예약을 옮긴 뒤 그 날짜(`YYYY-MM-DD`)를 넣음. 비어 있거나 날짜가 아니면 옛 자동 일정을 지우지 않음 |

4. 캘린더에서 기존 자동 일정의 제목을 확인하고, `[CO-WORKS]`로 시작하지 않으면 스크립트의 `LEGACY_TITLE_PREFIXES`를 그 제목 앞부분으로 고칩니다. 그래야 전환 뒤 `LEGACY_MIGRATED_FROM`부터의 옛 일정이 새 일정으로 바뀌고 중복되지 않습니다.
5. 배포 → 새 배포 → 웹 앱(실행 계정: 나, 액세스 권한: 모든 사용자)으로 배포하고 권한을 승인합니다.
6. 웹 앱 URL을 GitHub 변수 `VITE_APPS_SCRIPT_URL`에 넣고, 캘린더를 쓸 거라면 `VITE_CALENDAR_SYNC=true`로 켭니다.

`webApp.gs`가 바뀌면 script.google.com에 새 내용을 다시 붙여넣고(고쳐 둔 `LEGACY_TITLE_PREFIXES`는 유지) 배포 → 배포 관리 → 수정 → 버전 "새 버전"으로 배포합니다. 이렇게 하면 웹 앱 주소가 그대로입니다. 저장만 하면 반영되지 않습니다.

예상하지 못한 오류는 브라우저에 "요청을 처리하지 못했습니다."로만 알리고, 자세한 내용은 Apps Script의 **실행** 기록에 남깁니다.

스크립트는 자기가 만든 일정(태그 `coworksBookingId`)과 `LEGACY_MIGRATED_FROM`부터의 옛 자동 일정만 고치고, 학과가 직접 넣은 일정은 그대로 둡니다. 일정 제목은 `[코웍스] 사용 목적 (가린 이름)`입니다.

---

## 향후 개발 예정 기능

- Google Calendar API 연동
- 예약 승인 시스템
- 실시간 예약 반영(Socket.IO 등)

---

## 제작 목적

학생회 공간 예약 과정을 보다 효율적으로 관리하고,  
중복 예약 및 예약 착오를 최소화하기 위해 개발하였습니다.
