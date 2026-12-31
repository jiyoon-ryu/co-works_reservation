import { Link } from "react-router";
import { LoginPanel } from "./LoginPanel";

export const LoginPage = () => (
  <main className="login">
    <div className="login-box">
      <div>
        <h1>코웍스</h1>
        <p>로그인하면 예약하고 내 예약을 볼 수 있어요.</p>
      </div>
      <LoginPanel />
      <Link className="btn btn-ghost btn-block" to="/">
        로그인하지 않고 예약 현황 보기
      </Link>
    </div>
  </main>
);
