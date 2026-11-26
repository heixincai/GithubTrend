import { getReadme } from "@/lib/readme";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const fullName = url.searchParams.get("repo") || "";
  const force = url.searchParams.get("refresh") === "1";
  try {
    const result = await getReadme(fullName, force);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error, 502);
  }
}
