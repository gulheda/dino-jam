import { describe, expect, it } from "vitest";
import { ValidationError } from "@/server/errors";
import { validateCriteriaWeights } from "@/server/services/jury-criteria";

describe("AT-15 Toplamı geçersiz kriter ağırlıkları reddedilir", () => {
  it("toplamı 100 olan ağırlıklar kabul edilir", () => {
    expect(validateCriteriaWeights([{ name: "Eğlence", weight: 40 }, { name: "Tema", weight: 30 }, { name: "Teknik", weight: 30 }])).toHaveLength(3);
  });
  it.each([
    [[{ name: "Eğlence", weight: 50 }, { name: "Tema", weight: 40 }]],
    [[{ name: "Eğlence", weight: 60 }, { name: "Tema", weight: 50 }]],
    [[{ name: "Eğlence", weight: 100.5 }]],
    [[{ name: "Eğlence", weight: 110 }, { name: "Tema", weight: -10 }]],
    [[]],
  ])("geçersiz ağırlıklar reddedilir: %j", (criteria) => {
    expect(() => validateCriteriaWeights(criteria)).toThrow(ValidationError);
  });
});
