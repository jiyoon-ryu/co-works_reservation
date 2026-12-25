import { useState } from "react";

const initials = (name: string): string =>
  /[가-힣]/.test(name) ? name.slice(-2) : name.slice(0, 1).toUpperCase();

type Props = { readonly name: string; readonly photoURL?: string | null; readonly size?: "lg" };

export const Avatar = ({ name, photoURL, size }: Props) => {
  const [broken, setBroken] = useState(false);
  const cls = size ? `avatar ${size}` : "avatar";
  if (photoURL && !broken) {
    return (
      <img
        className={cls}
        src={photoURL}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <span className={cls} aria-hidden="true">
      {initials(name)}
    </span>
  );
};
