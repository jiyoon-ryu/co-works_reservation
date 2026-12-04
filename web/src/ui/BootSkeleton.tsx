import { Bone, LoadingNote, RowsSkeleton } from "./Skeleton";

const LABEL = "코웍스를 여는 중이에요";

export const DesktopBoot = () => (
  <div className="d-shell" aria-busy="true">
    <LoadingNote label={LABEL} />
    <header className="topbar" aria-hidden="true">
      <span className="brand">코웍스</span>
      <div className="sk-nav">
        <Bone w={92} h={32} r={8} />
        <Bone w={76} h={32} r={8} />
      </div>
      <div className="spacer" />
      <div className="user">
        <Bone w={30} h={30} r="50%" />
        <Bone w={150} h={12} />
      </div>
    </header>
    <div className="d-home" aria-hidden="true">
      <aside className="d-side">
        <div className="sk-side">
          <Bone w={110} h={18} />
          <div className="sk-cal">
            {Array.from({ length: 35 }, (_, i) => (
              <Bone key={i} h={30} r={8} />
            ))}
          </div>
        </div>
        <div className="sk-side">
          <Bone w={64} h={12} />
          <Bone w="92%" />
          <Bone w="70%" />
          <Bone w="80%" />
        </div>
      </aside>
      <section className="d-main">
        <div className="week-head">
          <Bone w={52} h={32} r={8} />
          <Bone w={180} h={20} />
        </div>
        <div className="sk-board">
          <Bone h="100%" r={12} />
        </div>
      </section>
      <aside className="d-panel">
        <Bone w={140} h={22} />
        <div className="sk-side">
          <Bone w="88%" />
          <Bone w="76%" />
          <Bone w="82%" />
        </div>
      </aside>
    </div>
  </div>
);

export const MobileBoot = () => (
  <div className="m-shell no-tab" aria-busy="true">
    <LoadingNote label={LABEL} />
    <header className="m-top large" aria-hidden="true">
      <h1>코웍스</h1>
      <div className="actions-r">
        <Bone w={38} h={38} r="50%" />
      </div>
    </header>
    <div className="m-body" aria-hidden="true">
      <section className="m-card">
        <Bone w={120} h={20} />
        <div className="sk-cal">
          {Array.from({ length: 35 }, (_, i) => (
            <Bone key={i} h={44} r={10} />
          ))}
        </div>
      </section>
      <Bone h={50} r={14} />
      <section>
        <div className="section-title">다가오는 내 예약</div>
        <RowsSkeleton rows={2} label={LABEL} />
      </section>
    </div>
  </div>
);
