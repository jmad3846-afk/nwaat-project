"use client";

import { memo, useEffect, useState } from "react";
import { Clock, Package } from "lucide-react";

function secondsUntil(due: string | null): number {
  return due ? Math.max(0, Math.floor((Date.parse(due) - Date.now()) / 1000)) : 0;
}

export type CountdownProps = {
  due: string | null;
  status?: string;
  pausedSeconds?: number | null;
};

function Countdown({ due, status, pausedSeconds }: CountdownProps) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (status === "awaiting_parts" || !due) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [due, status]);

  if (status === "awaiting_parts")
    return (
      <span className="countdown is-soon">
        <Package size={13} />
        المؤقت متوقف
        {pausedSeconds ? ` · ${Math.ceil(pausedSeconds / 60)} د` : ""}
      </span>
    );
  if (!due)
    return (
      <span className="countdown">
        <Clock size={13} />
        لم يحدد الموعد
      </span>
    );
  const s = Math.max(0, Math.floor((Date.parse(due) - now) / 1000));
  const cls = s === 0 ? "is-late" : s < 3600 ? "is-soon" : "";
  return (
    <span className={`countdown ${cls}`} dir="ltr">
      <Clock size={13} />
      {Math.floor(s / 3600)}:
      {String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:
      {String(s % 60).padStart(2, "0")}
    </span>
  );
}

export default memo(Countdown);

// Memoized version for list items
export const MemoizedCountdown = Countdown;
export { secondsUntil };