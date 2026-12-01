import { NextRequest } from "next/server";

import {
  birthdayError,
  GUID_PATTERN,
  proxyBirthdayRequest,
} from "@/lib/birthday-automation-bff";
import type { BirthdaySchedule } from "@/lib/notifications";

type RouteContext = { params: Promise<{ programId: string }> };
const SCHEDULES: BirthdaySchedule[] = ["birthday_month", "birthday_week", "birthday_day"];

export async function GET(request: NextRequest, context: RouteContext) {
  const { programId } = await context.params;
  if (!GUID_PATTERN.test(programId)) return birthdayError(400, "El programa no es válido.");
  return proxyBirthdayRequest(request, `/api/notifications/birthday/${encodeURIComponent(programId)}`);
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const { programId } = await context.params;
  if (!GUID_PATTERN.test(programId)) return birthdayError(400, "El programa no es válido.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return birthdayError(400, "La solicitud no contiene JSON válido.");
  }
  if (!body || typeof body !== "object") return birthdayError(400, "La configuración no es válida.");
  const value = body as Record<string, unknown>;
  const title = typeof value.title === "string" ? value.title.trim() : "";
  const message = typeof value.message === "string" ? value.message.trim() : "";
  const schedule = value.schedule as BirthdaySchedule;
  if (!title || title.length > 80 || !message || message.length > 300) {
    return birthdayError(400, "Revisa el título y el mensaje de la felicitación.");
  }
  if (!SCHEDULES.includes(schedule) || typeof value.isActive !== "boolean") {
    return birthdayError(400, "La modalidad o el estado no son válidos.");
  }
  return proxyBirthdayRequest(
    request,
    `/api/notifications/birthday/${encodeURIComponent(programId)}`,
    "PUT",
    { title, message, schedule, isActive: value.isActive },
  );
}
