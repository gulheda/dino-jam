import { eq } from "drizzle-orm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it } from "vitest";
import { VerifyCard } from "@/components/certificates/VerifyCard";
import type { Actor } from "@/server/auth/can";
import type { Db } from "@/server/db/client";
import { events } from "@/server/db/schema";
import { ConflictError } from "@/server/errors";
import { loadActor } from "@/server/services/auth";
import { certificatePdf, issueCertificate, myCertificates, revokeCertificate, verifyCertificate } from "@/server/services/certificates";
import { freshDb, makeUser } from "../helpers";

/**
 * AT-22 · İptal edilmiş belge doğrulamada geçersiz görünür (FR-16.2).
 * Gerçek veritabanında belge tanımlanır, herkese açık doğrulamada geçerli görünür; organizatör iptal edince
 * aynı numara doğrulamada "geçersiz" döner, doğrulama kartı GEÇERSİZ yazar ve PDF artık indirilemez.
 */
describe("AT-22 · iptal edilen sertifika geçersiz görünür", () => {
  let db: Db; let ev: string; let org: Actor; let p: Actor; let code: string; let id: string;

  beforeAll(async () => {
    db = await freshDb();
    ev = (await db.select({ id: events.id }).from(events).where(eq(events.slug, "dino-jam-2027")))[0]!.id;
    org = await loadActor(db, (await makeUser(db, "at22-org@balikesir.edu.tr", [{ role: "organizer", eventId: ev }])).id);
    p = await loadActor(db, (await makeUser(db, "at22-p@ogr.balikesir.edu.tr", [{ role: "participant", eventId: ev }])).id);
    ({ code, id } = await issueCertificate(db, org, ev, { userId: p.userId, kind: "participation" }));
  });

  const html = async (c: string) => renderToStaticMarkup(createElement(VerifyCard, { result: await verifyCertificate(db, c), origin: "https://dinojam.test" }));

  it("iptalden önce: doğrulama geçerli, kart GEÇERLİ ve PDF bağlantısı var", async () => {
    expect((await verifyCertificate(db, code)).status).toBe("valid");
    const out = await html(code);
    expect(out).toContain("GEÇERLİ");
    expect(out).not.toContain("GEÇERSİZ");
    expect(out).toContain(`/sertifika/${code}/pdf`);
    expect((await certificatePdf(db, code, "https://dinojam.test")).bytes.length).toBeGreaterThan(1000);
  });

  it("iptalden sonra: aynı numara geçersiz, kart GEÇERSİZ, PDF yok, gerekçe sızmaz", async () => {
    await revokeCertificate(db, org, id, { reason: "Devam kaydı hatalı girilmişti" });
    const v = await verifyCertificate(db, code);
    expect(v.status).toBe("revoked");
    // Numara farklı yazılsa da (küçük harf, tiresiz) sonuç aynı.
    expect((await verifyCertificate(db, code.toLowerCase().replace(/-/g, ""))).status).toBe("revoked");
    const out = await html(code);
    expect(out).toContain("GEÇERSİZ");
    expect(out).toContain("İPTAL EDİLDİ");
    expect(out).not.toMatch(/>GEÇERLİ</);
    expect(out).not.toContain("/pdf");
    expect(out).not.toContain("Devam kaydı");
    await expect(certificatePdf(db, code, "https://dinojam.test")).rejects.toBeInstanceOf(ConflictError);
    const [mine] = await myCertificates(db, p);
    expect(mine!.revokedAt).not.toBeNull();
  });
});
