/** Jam rolü etiketleri ve rozet renkleri (istemci de kullanır). */
export const SKILL_LABEL = {
  developer: ["Yazılım", "badge--cyan"],
  designer: ["Oyun tasarımı", "badge--neon"],
  artist: ["Görsel sanat", "badge--grass"],
  audio: ["Ses ve müzik", "badge--maroon"],
} as const;
export type SkillKey = keyof typeof SKILL_LABEL;
export const SKILL_OPTIONS = Object.entries(SKILL_LABEL).map(([k, [l]]) => [k, l] as [string, string]);
export const TEAM_ACTION_LABEL = { generated: "Oluşturuldu", moved: "Taşındı", removed: "Çıkarıldı", added: "Eklendi", reset: "Sıfırlandı" } as const;
