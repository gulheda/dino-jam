import { ValidationError } from "../errors";

export interface CriterionInput { name: string; weight: number }

/** Jüri kriter ağırlıkları pozitif tam sayı olmalı ve toplamı tam 100 etmeli (AT-15). */
export function validateCriteriaWeights(criteria: CriterionInput[]): CriterionInput[] {
  if (criteria.length === 0) throw new ValidationError("En az bir kriter gerekli.");
  const names = new Set<string>();
  for (const c of criteria) {
    if (!c.name.trim()) throw new ValidationError("Kriter adı boş olamaz.");
    if (names.has(c.name.trim().toLocaleLowerCase("tr"))) throw new ValidationError(`"${c.name}" kriteri iki kez tanımlanmış.`);
    names.add(c.name.trim().toLocaleLowerCase("tr"));
    if (!Number.isInteger(c.weight) || c.weight <= 0) throw new ValidationError(`"${c.name}" ağırlığı pozitif tam sayı olmalı.`);
  }
  const total = criteria.reduce((s, c) => s + c.weight, 0);
  if (total !== 100) throw new ValidationError(`Ağırlıkların toplamı 100 olmalı, şu an ${total}.`);
  return criteria;
}
