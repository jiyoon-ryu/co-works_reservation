import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import { SessionProvider } from "./auth/session";
// oxlint-disable-next-line import/no-unassigned-import -- 앱 전체 스타일을 불러오는 부수 효과 import이다
import "./styles/index.css";
import { ToastProvider } from "./ui/overlays";

const root = document.getElementById("root");
if (root === null) throw new Error("#root element is missing from index.html");

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
