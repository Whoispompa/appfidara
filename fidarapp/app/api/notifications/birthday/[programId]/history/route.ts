import { NextRequest } from "next/server";

import { birthdayError, GUID_PATTERN, proxyBirthdayRequest } from "@/lib/birthday-automation-bff";

type RouteContext = { params: Promise<{ programId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { programId } = await context.params;
  if (!GUID_PATTERN.test(programId)) return birthdayError(400, "El programa no es válido.");
  const pageRaw = request.nextUrl.searchParams.get("page") ?? "1";
  const pageSizeRaw = request.nextUrl.searchParams.get("pageSize") ?? "20";
  if (!/^\d+$/.test(pageRaw) || !/^\d+$/.test(pageSizeRaw)) {
    return birthdayError(400, "La paginación no es válida.");
  }
  const page = Number(pageRaw);
  const pageSize = Number(pageSizeRaw);
  if (page < 1 || pageSize < 1 || pageSize > 50) return birthdayError(400, "La paginación no es válida.");
  return proxyBirthdayRequest(
    request,
    `/api/notifications/birthday/${encodeURIComponent(programId)}/history?page=${page}&pageSize=${pageSize}`,
  );
}
