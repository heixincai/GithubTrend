import { getFavoriteNames, getFavoriteRepos, toggleFavorite } from "@/lib/db";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    if (url.searchParams.get("repos") === "1") return Response.json(getFavoriteRepos());
    return Response.json(getFavoriteNames());
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { fullName?: string; favorite?: boolean };
    if (!body.fullName) return Response.json({ error: "缺少仓库名称" }, { status: 400 });
    toggleFavorite(body.fullName, Boolean(body.favorite));
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
