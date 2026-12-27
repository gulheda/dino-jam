import { describe, expect, it } from "vitest";
import { extractText, getDocumentProxy } from "unpdf";
import { textPdf } from "@/server/db/seed-applications";
import { parseTranscript } from "@/server/services/transcript";

describe("parseTranscript", () => {
  it("son AGNO'yu, BAÜN ibaresini ve öğrenci numarasını bulur", () => {
    const t = "T.C. BALIKESİR ÜNİVERSİTESİ Not Durum Belgesi Öğrenci No: 2021 0312 45\n2021-2022 Güz YANO: 2,90 AGNO: 2,90\n2022-2023 Bahar YANO 3,60 AGNO 3,25";
    expect(parseTranscript(t, "202103124 5")).toEqual({ hasText: true, gpaCenti: 325, isBaun: true, studentNoFound: true });
  });

  it("Genel Not Ortalaması etiketini de okur; başka okul ve numarayı işaretler", () => {
    const r = parseTranscript("Ege Üniversitesi Genel Not Ortalaması : 3.08", "999999999");
    expect(r).toEqual({ hasText: true, gpaCenti: 308, isBaun: false, studentNoFound: false });
  });

  it("metin yoksa ya da ortalama yoksa null döner", () => {
    expect(parseTranscript("   ", "1")).toMatchObject({ hasText: false, gpaCenti: null });
    expect(parseTranscript("Balıkesir Üniversitesi YANO 3,10", "1").gpaCenti).toBeNull();
  });

  it("gerçek PDF'ten metin çıkarıp aynı sonucu verir", async () => {
    const pdf = textPdf(["T.C. Balikesir Universitesi", "Ogrenci No: 202199001", "AGNO: 3,45"]);
    const { text } = await extractText(await getDocumentProxy(pdf), { mergePages: true });
    expect(parseTranscript(text, "202199001")).toEqual({ hasText: true, gpaCenti: 345, isBaun: true, studentNoFound: true });
  });
});
