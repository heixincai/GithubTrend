export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ ok: true, service: "GithubTrend", time: new Date().toISOString() });
}
