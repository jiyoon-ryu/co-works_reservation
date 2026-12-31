export type HandoverStep = {
  readonly where: "app" | "outside";
  readonly title: string;
  readonly detail: string;
};

export const HANDOVER_STEPS: readonly HandoverStep[] = [
  {
    where: "app",
    title: "새 담당자가 학교 계정으로 한 번 로그인",
    detail: "새 담당자가 @korea.ac.kr 구글 계정으로 코웍스에 로그인해 계정이 정상인지 확인해요.",
  },
  {
    where: "app",
    title: "새 담당자를 관리자로 추가",
    detail: "슈퍼 관리자가 권한 관리에서 새 담당자 이메일을 관리자로 추가해요.",
  },
  {
    where: "app",
    title: "슈퍼 관리자 넘기기",
    detail:
      "권한 관리에서 새 담당자 행의 '슈퍼 관리자 넘기기'를 눌러요. 넘긴 사람은 관리자로 남아요.",
  },
  {
    where: "app",
    title: "쓰지 않는 관리자 권한 해제",
    detail: "새 슈퍼 관리자가 이전 담당자와 더 이상 활동하지 않는 관리자의 권한을 해제해요.",
  },
  {
    where: "outside",
    title: "Firebase 프로젝트 소유자 이전",
    detail:
      "Google Cloud 콘솔 IAM에서 co-works-reservation-system 프로젝트에 새 담당자를 소유자로 추가하고 이전 담당자를 빼요.",
  },
  {
    where: "outside",
    title: "GitHub 저장소 권한 이전",
    detail:
      "저장소 Admin 권한을 새 담당자에게 주고, 배포용 시크릿 FIREBASE_SERVICE_ACCOUNT_CO_WORKS_RESERVATION_SYSTEM이 그대로 있는지 확인해요.",
  },
  {
    where: "outside",
    title: "학생회 공식 구글 계정 인계",
    detail:
      "메일·캘린더를 보내는 Apps Script는 학생회 공식 계정 소유예요. 계정 비밀번호와 2단계 인증 수단을 넘겨요.",
  },
  {
    where: "outside",
    title: "Apps Script 설정 확인",
    detail:
      "Apps Script 스크립트 속성(FIREBASE_API_KEY, FIREBASE_PROJECT_ID, CALENDAR_ID, LEGACY_MIGRATED_FROM)이 그대로인지, 웹 앱 배포가 공식 계정 소유인지 확인해요.",
  },
];
