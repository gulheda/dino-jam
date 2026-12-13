/** Bütçe etiketleri (FR-17.1). Kategoriler sabit listeden; rapor bu adlarla birleştirir. */
export const EXPENSE_CATEGORIES = {
  venue: "Mekân", catering: "İkram", equipment: "Ekipman", prize: "Ödül", print: "Baskı ve tanıtım",
  travel: "Ulaşım ve konaklama", software: "Yazılım ve hizmet", other: "Diğer gider",
} as const;
export const INCOME_CATEGORIES = { sponsor: "Sponsor (ek katkı)", university: "Üniversite desteği", grant: "Hibe", other: "Diğer gelir" } as const;
export const SPONSOR_TIERS = { main: "Ana sponsor", gold: "Altın", silver: "Gümüş", supporter: "Destekçi" } as const;
export const INVENTORY_CATEGORIES = { equipment: "Ekipman", catering: "İkram", prize: "Ödül", stationery: "Kırtasiye", other: "Diğer" } as const;
export const INVENTORY_STATUS = { planned: "Planlandı", ready: "Hazır", distributed: "Dağıtıldı" } as const;
export const MEALS = { breakfast: "Kahvaltı", lunch: "Öğle", dinner: "Akşam", snack: "Ara ikram" } as const;

/** Envanter kategorisinin gider tablosundaki karşılığı. */
export const INVENTORY_TO_EXPENSE: Record<keyof typeof INVENTORY_CATEGORIES, keyof typeof EXPENSE_CATEGORIES> = {
  equipment: "equipment", catering: "catering", prize: "prize", stationery: "print", other: "other",
};
