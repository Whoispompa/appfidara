import { NextRequest } from "next/server";

import { birthdayError, GUID_PATTERN, proxyBirthdayRequest } from "@/lib/birthday-automation-bff";

type RouteContext = { params: Promise<{ programId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { programId } = await context.params;
  if (!GUID_PATTERN.test(programId)) return birthdayError(400, "El programa no es válido.");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return birthdayError(400, "La solicitud no contiene JSON válido.");
  }
  const isActive = body && typeof body === "object" ? (body as Record<string, unknown>).isActive : undefined;
  if (typeof isActive !== "boolean") return birthdayError(400, "El estado no es válido.");
  return proxyBirthdayRequest(
    request,
    `/api/notifications/birthday/${encodeURIComponent(programId)}/status`,
    "PATCH",
    { isActive },
  );
}
