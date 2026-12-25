import {
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

type Press = { readonly date: string; readonly x: number; moved: boolean };
export type CellDrag = {
  readonly dragging: boolean;
  readonly onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
};

const cellOf = (el: Element | null): { date: string; x: number } | null => {
  const cell = el?.closest<HTMLElement>("[data-cell]");
  const date = cell?.dataset["date"];
  const x = cell?.dataset["x"];
  return date !== undefined && x !== undefined ? { date, x: Number(x) } : null;
};

/**
 * 그리드 칸 위에서 누르고 떼면 탭, 같은 날짜 안에서 위아래로 끌면 범위 선택.
 * 칸은 data-cell, data-date, data-x 속성으로 표시한다.
 */
export const useCellDrag = (
  onTap: (date: string, x: number) => void,
  onRange: (date: string, start: number, end: number) => void,
): CellDrag => {
  const press = useRef<Press | null>(null);
  const [dragging, setDragging] = useState(false);
  const tap = useEffectEvent(onTap);
  const range = useEffectEvent(onRange);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const p = press.current;
      const cell = p && cellOf(document.elementFromPoint(e.clientX, e.clientY));
      if (!p || !cell || cell.date !== p.date || (!p.moved && cell.x === p.x)) return;
      p.moved = true;
      setDragging(true);
      range(p.date, Math.min(cell.x, p.x), Math.max(cell.x, p.x) + 1);
    };
    const up = () => {
      const p = press.current;
      press.current = null;
      setDragging(false);
      if (p && !p.moved) tap(p.date, p.x);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    return () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
    };
  }, []);

  return {
    dragging,
    onPointerDown: (e) => {
      const cell = cellOf(e.target instanceof Element ? e.target : null);
      if (!cell || e.button !== 0) return;
      e.preventDefault();
      press.current = { ...cell, moved: false };
    },
  };
};
