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
- Google Apps Script — 예약/취소 이메일 발송 (`google-apps-script/emailWebApp.gs`)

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
│  └─ emailWebApp.gs        # 이메일 발송용 Apps Script 소스 (script.google.com에 붙여넣는 코드)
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

## 관리자 권한과 인수인계

> 아래의 슈퍼 관리자/관리자 구조는 리뉴얼 버전에 도입할 설계입니다. 화면은 `prototype/index.html` 데모의 **관리 → 권한 관리 / 인수인계**에서 볼 수 있습니다. 지금 배포된 `admin.html`은 아직 이메일 목록 방식이므로, 리뉴얼 전까지는 [현재 배포 버전의 관리자 변경](#현재-배포-버전의-관리자-변경) 절차를 따르세요.

### 권한 구조

| 역할 | 인원 | 할 수 있는 일 |
|---|---|---|
| 슈퍼 관리자 | 항상 1명 | 관리자의 모든 기능 + 관리자 추가·권한 해제 + 슈퍼 관리자 넘기기 |
| 관리자 | 여러 명 | 전체 예약 조회(마스킹 없음), 강제 취소, 취소 기록 조회 |

- 관리 페이지는 PC에서만 제공합니다. 모바일에서는 관리 메뉴가 보이지 않습니다.
- 관리자는 `@korea.ac.kr` 계정만 지정할 수 있습니다.
- 슈퍼 관리자는 자기 권한을 해제할 수 없습니다. 그만둘 때는 먼저 다른 관리자에게 넘깁니다.
- 슈퍼 관리자는 이미 관리자인 사람에게만 넘길 수 있고, 넘긴 사람은 관리자로 남습니다. 넘기기는 두 사람의 역할을 한 트랜잭션에서 함께 바꿉니다.
- 권한은 Firestore `admins/{email}` 문서(`role: "super" | "admin"`)에 저장하고, 실제 검사는 `firestore.rules`가 서버에서 합니다. 화면에서 메뉴를 숨기는 것은 보안 장치가 아닙니다.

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
8. (선택) `emailConfig.js`의 시크릿과 Apps Script의 `SHARED_SECRET`을 같은 값으로 함께 바꾸고 다시 배포합니다.

**알아 둘 것**

- 슈퍼 관리자는 항상 1명입니다. 그만두는 사람은 해제되기 전에 반드시 넘겨야 합니다.
- `firestore.rules`는 GitHub Actions가 배포하지 않습니다. 바꿨다면 `firebase deploy --only firestore:rules`로 직접 배포합니다.

### 현재 배포 버전의 관리자 변경

1. Firebase 콘솔 → Authentication → 이메일/비밀번호 로그인 활성화 후 관리자 계정 생성
2. `admin.js`의 `ADMIN_EMAILS`와 `firestore.rules`의 `isAdmin()` 이메일 목록을 관리자 이메일로 맞추기 (두 곳을 항상 함께 수정)
3. `firestore.rules` 배포

---

## 이메일 알림 설정

예약 확정 / 취소 시 학생 회 공식 구글 계정으로 발송되는 Google Apps Script 웹앱을 사용합니다.

1. 학생회 공식 구글 계정으로 [script.google.com](https://script.google.com) 접속 후 새 프로젝트 생성
2. `google-apps-script/emailWebApp.gs` 내용을 그대로 붙여넣고, `SHARED_SECRET` 값을 임의의 문자열로 변경
3. 배포 → 새 배포 → 웹 앱 (실행 계정: 나, 액세스 권한: 모든 사용자)로 배포
4. 발급된 웹 앱 URL과 2번에서 정한 시크릿을 `emailConfig.js`의 `webAppUrl` / `secret`에 입력

---

## 향후 개발 예정 기능

- Google Calendar API 연동
- 예약 승인 시스템
- 실시간 예약 반영(Socket.IO 등)

---

## 제작 목적

학생회 공간 예약 과정을 보다 효율적으로 관리하고,  
중복 예약 및 예약 착오를 최소화하기 위해 개발하였습니다.
