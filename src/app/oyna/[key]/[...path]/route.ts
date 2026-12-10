import { getDb } from "@/server/db/client";
import { servePlayAsset } from "@/server/play";
import { getStore } from "@/server/storage";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ key: string; path: string[] }> }) {
  const { key, path } = await ctx.params;
  return servePlayAsset(await getDb(), getStore(), req, key, path);
}
