import type { Metadata } from "next";
import { LiveWall } from "@/components/media/LiveWall";
import { currentSession } from "@/server/auth/current";
import { orNotFound } from "@/server/auth/guards";
import { getDb } from "@/server/db/client";
import { liveWall, wallEvent } from "@/server/services/media";

export const metadata: Metadata = { title: "Canlı duvar" };
export const dynamic = "force-dynamic";

/** Canlı paylaşım ekranı (SCR-17, arcade görünümü): salondaki ekrana yansıtılır. Yalnızca onaylı içerik. */
export default async function LiveWallPage({ searchParams }: { searchParams: Promise<{ etkinlik?: string }> }) {
  const { etkinlik } = await searchParams;
  const db = await getDb();
  const s = await currentSession();
  const ev = await orNotFound(wallEvent(db, s?.actor ?? null, etkinlik));
  return <LiveWall event={{ slug: ev.slug, name: ev.name }} initial={await liveWall(db, ev.id)} />;
}
