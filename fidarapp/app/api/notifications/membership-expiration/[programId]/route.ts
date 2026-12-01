import { NextRequest } from "next/server";
import { birthdayError, GUID_PATTERN, proxyBirthdayRequest } from "@/lib/birthday-automation-bff";

type RouteContext = { params: Promise<{ programId: string }> };
const LEAD_DAYS = [7, 3, 1];

export async function GET(request: NextRequest, context: RouteContext) {
  const { programId } = await context.params;
  if (!GUID_PATTERN.test(programId)) return birthdayError(400, "El programa no es válido.");
  return proxyBirthdayRequest(request, `/api/notifications/membership-expiration/${encodeURIComponent(programId)}`);
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const { programId } = await context.params;
  if (!GUID_PATTERN.test(programId)) return birthdayError(400, "El programa no es válido.");
  let body: unknown;
  try { body = await request.json(); } catch { return birthdayError(400, "La solicitud no contiene JSON válido."); }
  if (!body || typeof body !== "object") return birthdayError(400, "La configuración no es válida.");
  const value = body as Record<string, unknown>;
  const title = typeof value.title === "string" ? value.title.trim() : "";
  const message = typeof value.message === "string" ? value.message.trim() : "";
  if (!LEAD_DAYS.includes(value.daysBeforeExpiration as number) || !title || title.length > 80 || !message || message.length > 300 || typeof value.isActive !== "boolean") {
    return birthdayError(400, "Revisa la anticipación, el título y el mensaje.");
  }
  return proxyBirthdayRequest(request, `/api/notifications/membership-expiration/${encodeURIComponent(programId)}`, "PUT", {
    daysBeforeExpiration: value.daysBeforeExpiration, title, message, isActive: value.isActive,
  });
}
