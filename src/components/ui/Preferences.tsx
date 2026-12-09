"use client";
import { useEffect, useState } from "react";

const THEMES = [["night", "GECE MAVİSİ"], ["terminal", "TERMİNAL YEŞİLİ"], ["paper", "KÂĞIT"]] as const;

/** Tema seçici ve "Hareket: AÇIK/KAPALI" düğmesi. <html> üzerindeki data-* özniteliklerini yönetir. */
export function Preferences() {
  const [theme, setTheme] = useState("night");
  const [motion, setMotion] = useState("on");
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTheme(localStorage.getItem("theme") ?? "night");
    setMotion(localStorage.getItem("motion") ?? (reduce ? "off" : "on"));
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.motion = motion;
    localStorage.setItem("theme", theme);
    localStorage.setItem("motion", motion);
  }, [theme, motion]);
  return (
    <div className="prefs">
      <label className="prefs__item">
        <span className="sr-only">Tema</span>
        <select value={theme} onChange={(e) => setTheme(e.target.value)} className="prefs__select">
          {THEMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <button className="prefs__item prefs__toggle" aria-pressed={motion === "on"} onClick={() => setMotion(motion === "on" ? "off" : "on")}>
        HAREKET: {motion === "on" ? "AÇIK" : "KAPALI"}
      </button>
    </div>
  );
}
