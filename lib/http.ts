import { NextResponse } from "next/server";

export function errorResponse(error: unknown, status = 500): NextResponse {
  const message = error instanceof Error ? error.message : "发生未知错误";
  return NextResponse.json({ error: message }, { status });
}

export async function readJson<T>(request: Request): Promise<T> {
  return (await request.json()) as T;
}
