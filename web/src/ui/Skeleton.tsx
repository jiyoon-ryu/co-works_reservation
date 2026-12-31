import type { ReactNode } from "react";
import { Icon } from "./Icon";

type Size = number | string;

export const Bone = ({
  w,
  h = 12,
  r,
}: {
  readonly w?: Size;
  readonly h?: Size;
  readonly r?: Size;
}) => <span className="sk" style={{ width: w, height: h, borderRadius: r }} aria-hidden="true" />;

export const LoadingNote = ({ label }: { readonly label: string }) => (
  <span className="sr" role="status">
    {label}
  </span>
);

export const BOOT_LABEL = "코웍스를 여는 중이에요";

export const LoadError = ({
  message,
  retry,
}: {
  readonly message: string;
  readonly retry: () => void;
}) => (
  <div className="load-error" role="alert">
    <Icon name="alert" />
    <span>{message} 인터넷 연결을 확인해 주세요.</span>
    <button type="button" className="btn btn-secondary btn-sm" onClick={retry}>
      다시 시도
    </button>
  </div>
);

const WIDTHS = [
  ["38%", "70%"],
  ["46%", "58%"],
  ["42%", "64%"],
] as const;

/** BookingRow와 같은 클래스로 그려 실제 목록과 높이·여백이 그대로 맞는다. */
export const RowsSkeleton = ({
  rows,
  label,
}: {
  readonly rows: number;
  readonly label: string;
}) => (
  <div className="list" aria-busy="true">
    <LoadingNote label={label} />
    {Array.from({ length: rows }, (_, i) => {
      const [main, sub] = WIDTHS[i % WIDTHS.length] ?? WIDTHS[0];
      return (
        <div key={i} className="row sk-row" aria-hidden="true">
          <div className="main">
            <Bone w={main} h={16} />
            <Bone w={sub} h={12} />
            <Bone w={main} h={11} />
          </div>
        </div>
      );
    })}
  </div>
);

/** 모바일 홈의 첫 카드 자리. 높이는 mobile.css에서 실제 카드와 함께 정한다. */
export const NextSkeleton = ({ label }: { readonly label: string }) => (
  <div className="m-card sk-next" aria-busy="true">
    <LoadingNote label={label} />
    <Bone w="78%" h={26} r={8} />
    <Bone w="52%" h={14} />
    <Bone w="40%" h={14} />
  </div>
);

export const DetailSkeleton = () => (
  <div className="stack sk-detail" aria-busy="true">
    <LoadingNote label="예약 정보를 불러오는 중이에요" />
    <div className="sk-lines">
      <Bone w="38%" h={22} />
      <Bone w="46%" h={22} />
    </div>
    <div className="sk-lines">
      <Bone w="28%" h={14} />
      <Bone w="48%" h={14} />
      <Bone w="52%" h={14} />
    </div>
    <div className="sk-chips">
      {[0, 1, 2, 3].map((i) => (
        <Bone key={i} w={96} h={34} r={999} />
      ))}
    </div>
    <Bone w="100%" h={46} r={12} />
  </div>
);

export const TableRowsSkeleton = ({
  cols,
  rows,
}: {
  readonly cols: readonly Size[];
  readonly rows: number;
}) => (
  <>
    {Array.from({ length: rows }, (_, r) => (
      <tr key={r} className="sk-tr" aria-hidden="true">
        {cols.map((w, c) => (
          <td key={c}>
            <Bone w={w} h={12} />
          </td>
        ))}
      </tr>
    ))}
  </>
);

export const TableError = ({
  cols,
  children,
}: {
  readonly cols: number;
  readonly children: ReactNode;
}) => (
  <tr>
    <td colSpan={cols}>{children}</td>
  </tr>
);
