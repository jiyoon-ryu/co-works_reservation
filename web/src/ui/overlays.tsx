import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Icon } from "./Icon";

const ToastContext = createContext<(text: string) => void>(() => undefined);

export const ToastProvider = ({ children }: { readonly children: ReactNode }) => {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((t: string) => {
    setText(t);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setText(null), 2600);
  }, []);
  return (
    <ToastContext value={show}>
      {children}
      {text !== null && (
        <div className="toast" role="status">
          <Icon name="alert" />
          {text}
        </div>
      )}
    </ToastContext>
  );
};

export const useToast = () => use(ToastContext);

const useEscape = (onClose: () => void) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);
};

type DialogProps = {
  readonly title: string;
  readonly children: ReactNode;
  readonly actions: ReactNode;
  readonly onClose: () => void;
};

export const Dialog = ({ title, children, actions, onClose }: DialogProps) => {
  useEscape(onClose);
  return (
    <>
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <div
        className="dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dlg-t"
        tabIndex={-1}
      >
        <h2 id="dlg-t">{title}</h2>
        {children}
        <div className="row-actions">{actions}</div>
      </div>
    </>
  );
};

export const Sheet = ({ title, children, onClose }: Omit<DialogProps, "actions">) => {
  useEscape(onClose);
  return (
    <>
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-t">
        <div className="grabber" />
        <h2 className="p-title" id="sheet-t">
          {title}
        </h2>
        {children}
      </div>
    </>
  );
};
