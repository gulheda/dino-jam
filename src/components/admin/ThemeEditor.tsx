"use client";

import { useState } from "react";
import { BASE_COLORS, FONT_CHOICES, LAYOUTS, THEME_COLOR_KEYS, themeContrast, themeStyle, type ThemeColorKey } from "@/lib/theme";
import { SubmitButton } from "@/components/ui/Form";

const LABEL: Record<ThemeColorKey, string> = {
  "color-bg-night": "Gece zemini", "color-bg-sky": "Gökyüzü", "color-bg-sky-light": "Ufuk", "color-bg-surface": "Kart zemini",
  "color-accent-neon": "Neon vurgu (düğme)", "color-accent-cyan": "Camgöbeği vurgu", "color-accent-glow": "Dino parıltısı",
};

/** Tema editörü: renk/font/düzen + canlı ön izleme + kontrast göstergesi (FR-02.3, FR-02.4). */
export function ThemeEditor({ current, eventName, disabled }: { current: Record<string, string>; eventName: string; disabled: boolean }) {
  const [t, setT] = useState<Record<string, string>>(() => ({
    ...Object.fromEntries(THEME_COLOR_KEYS.map((k) => [k, current[k] ?? BASE_COLORS[k]])),
    "font-display": current["font-display"] ?? "pixelify", layout: current.layout ?? "sahne",
  }));
  const set = (k: string, v: string) => setT((x) => ({ ...x, [k]: v }));
  const checks = themeContrast(t);
  const blocked = checks.some((c) => !c.ok) || THEME_COLOR_KEYS.some((k) => !/^#[0-9a-fA-F]{6}$/.test(t[k] ?? ""));

  return (
    <div className="theme-editor">
      <div className="theme-editor__controls">
        {THEME_COLOR_KEYS.map((k) => (
          <div key={k} className="field theme-editor__color">
            <label htmlFor={`c-${k}`} className="field__label">{LABEL[k]}</label>
            <div className="theme-editor__pair">
              <input id={`c-${k}`} type="color" value={/^#[0-9a-fA-F]{6}$/.test(t[k] ?? "") ? t[k] : "#000000"} onChange={(e) => set(k, e.target.value.toUpperCase())} aria-label={`${LABEL[k]} renk seçici`} />
              <input name={k} className="field__input font-mono" value={t[k]} onChange={(e) => set(k, e.target.value)} maxLength={7} aria-label={`${LABEL[k]} hex değeri`} />
            </div>
          </div>
        ))}
        <div className="field">
          <label htmlFor="font-display" className="field__label">Başlık fontu</label>
          <select id="font-display" name="font-display" className="field__input" value={t["font-display"]} onChange={(e) => set("font-display", e.target.value)}>
            {Object.entries(FONT_CHOICES).map(([v, f]) => <option key={v} value={v}>{f.label}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="layout" className="field__label">Açılış düzeni</label>
          <select id="layout" name="layout" className="field__input" value={t.layout} onChange={(e) => set("layout", e.target.value)}>
            {Object.entries(LAYOUTS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>

      <div className="theme-editor__side">
        <p className="field__label">Ön izleme</p>
        <div className="theme-preview" style={themeStyle(t)} aria-label="Tema ön izlemesi">
          <div className="theme-preview__sky">{t.layout === "sahne" && <span className="theme-preview__stars" aria-hidden="true">✦ · ✧ · ✦</span>}</div>
          <div className="theme-preview__body">
            <p className="eyebrow">Ön izleme</p>
            <p className="theme-preview__title">{eventName}</p>
            <div className="hud-card chamfer"><div className="hud-card__head"><span className="hud-card__title">Bölüm 1-1</span><span className="badge badge--neon">AKTİF</span></div>
              <p className="hud-card__body">Kartlarda metin bu zeminde okunur.</p></div>
            <span className="pixel-btn pixel-btn--primary">▶ Press Start</span>
          </div>
        </div>
        <ul className="contrast-list" aria-label="Kontrast kontrolleri">
          {checks.map((c) => (
            <li key={c.label} className={c.ok ? "is-ok" : "is-bad"}>
              <span>{c.ok ? "✓" : "✕"} {c.label}</span><span className="font-mono">{c.ratio.toFixed(1)}:1</span>
            </li>
          ))}
        </ul>
        {blocked && !disabled && <p className="field__error">Tüm kontrastlar en az 4.5:1 olmadan yayımlanamaz.</p>}
        {!disabled && (blocked ? <button type="button" className="pixel-btn pixel-btn--primary" disabled>Yeni sürüm olarak yayımla</button>
          : <SubmitButton pendingText="Yayımlanıyor…">Yeni sürüm olarak yayımla</SubmitButton>)}
      </div>
    </div>
  );
}
