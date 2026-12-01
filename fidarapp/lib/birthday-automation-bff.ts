import "server-only";

import { NextRequest, NextResponse } from "next/server";

const API_URL = (process.env.FIDARA_API_URL ?? "https://api.fidara.mx").replace(/\/+$/, "");

export const GUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function birthdayError(status: number, message: string) {
  return NextResponse.json({ success: false, message }, { status });
}

export async function proxyBirthdayRequest(
  request: NextRequest,
  path: string,
  method: "GET" | "PUT" | "PATCH" = "GET",
  body?: unknown,
) {
  const token = request.cookies.get("fidara_token")?.value;
  if (!token) return birthdayError(401, "Sesión no válida.");

  try {
    const upstream = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    const raw = await upstream.text();
    let payload: unknown = {};
    if (raw) {
      try {
        payload = JSON.parse(raw);
      } catch {
        payload = { message: raw };
      }
    }
    return NextResponse.json(payload, {
      status: upstream.status,
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
    });
  } catch (error) {
    console.error("[birthday-automation/proxy] Error:", error);
    return birthdayError(502, "No fue posible comunicarse con la API de Fidara.");
  }
}
