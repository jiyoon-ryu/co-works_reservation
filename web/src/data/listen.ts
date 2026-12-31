import {
  type DocumentReference,
  type DocumentSnapshot,
  type FirestoreError,
  onSnapshot,
  type Query,
  type QuerySnapshot,
  type Unsubscribe,
} from "firebase/firestore";

// 메모리 캐시만 쓰므로 캐시에서 온 스냅숏은 서버가 확인하지 않은 값이다. 오프라인이면 빈 목록이,
// 다른 쿼리가 받아 둔 문서만으로는 일부만 찬 목록이 온다. 이를 "예약 없음"으로 그리지 않도록
// 서버가 확인한 스냅숏만 넘기고, 확인 여부만 바뀌는 순간도 받도록 메타데이터 변경을 구독한다.
const WITH_METADATA = { includeMetadataChanges: true } as const;

type OnError = (e: FirestoreError) => void;

export const listenQuery = (
  q: Query,
  next: (snap: QuerySnapshot) => void,
  onError: OnError,
): Unsubscribe =>
  onSnapshot(
    q,
    WITH_METADATA,
    (snap) => {
      if (!snap.metadata.fromCache) next(snap);
    },
    onError,
  );

export const listenDoc = (
  ref: DocumentReference,
  next: (snap: DocumentSnapshot) => void,
  onError: OnError,
): Unsubscribe =>
  onSnapshot(
    ref,
    WITH_METADATA,
    (snap) => {
      if (!snap.metadata.fromCache) next(snap);
    },
    onError,
  );
