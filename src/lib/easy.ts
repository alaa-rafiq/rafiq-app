import { useEffect, useState } from "react";

const KEY = "rafiq.easy";
const read = () => {
  try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
};
export function applyEasy() {
  if (read()) document.documentElement.dataset.easy = "1";
  else delete document.documentElement.dataset.easy;
}
export function useEasy(): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(read());
  useEffect(() => { applyEasy(); }, [on]);
  return [on, (v) => {
    try { localStorage.setItem(KEY, v ? "1" : "0"); } catch { /* storage blocked */ }
    setOn(v);
    applyEasy();
  }];
}
