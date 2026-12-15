"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function EventTabs({ id }: { id: string }) {
  const path = usePathname();
  const tabs = [[`/yonetim/etkinlikler/${id}`, "Etkinlik ve tema"], [`/yonetim/etkinlikler/${id}/adaylar`, "Adaylar"], [`/yonetim/etkinlikler/${id}/kabul`, "Kabul"], [`/yonetim/etkinlikler/${id}/egitim`, "Eğitim"], [`/yonetim/etkinlikler/${id}/yoklama`, "Yoklama"], [`/yonetim/etkinlikler/${id}/hakedis`, "Hakediş"], [`/yonetim/etkinlikler/${id}/butce`, "Bütçe"], [`/yonetim/etkinlikler/${id}/operasyon`, "Operasyon"], [`/yonetim/etkinlikler/${id}/takimlar`, "Takımlar"], [`/yonetim/etkinlikler/${id}/girdiler`, "Girdiler"], [`/yonetim/etkinlikler/${id}/jam`, "Jam"], [`/yonetim/etkinlikler/${id}/oyunlar`, "Oyunlar"], [`/yonetim/etkinlikler/${id}/juri`, "Jüri"], [`/yonetim/etkinlikler/${id}/duyurular`, "Duyurular"], [`/yonetim/etkinlikler/${id}/medya`, "Medya"], [`/yonetim/etkinlikler/${id}/sertifikalar`, "Sertifikalar"], [`/yonetim/etkinlikler/${id}/raporlar`, "Raporlar"], [`/yonetim/etkinlikler/${id}/ayarlar`, "Yapılandırma merkezi"]] as const;
  return (
    <nav className="tabs" aria-label="Etkinlik bölümleri">
      {tabs.map(([href, label]) => <Link key={href} href={href} className="tabs__tab" aria-current={path === href || (href.endsWith("/adaylar") && path.startsWith(href)) ? "page" : undefined}>{label}</Link>)}
    </nav>
  );
}
