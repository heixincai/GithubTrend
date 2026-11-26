import { chat } from "@/lib/ai";
import { getProviderConfig } from "@/lib/db";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST() {
  try {
    const config = getProviderConfig();
    const answer = await chat(config, [
      { role: "system", content: "You are a connection tester. Reply with exactly: OK" },
      { role: "user", content: "Connection test" },
    ]);
    return Response.json({ ok: true, answer: answer.slice(0, 100) });
  } catch (error) {
    return errorResponse(error, 502);
  }
}
