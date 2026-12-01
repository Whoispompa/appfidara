import { NextRequest } from "next/server";

import { proxySubscriptionRequest } from "@/lib/subscription-bff";

type RouteContext = { params: Promise<{ membershipId: string }> };

function positiveInteger(value: string | null, fallback: number, maximum: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0
    ? Math.min(parsed, maximum)
    : fallback;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { membershipId } = await context.params;
  const page = positiveInteger(request.nextUrl.searchParams.get("page"), 1, 1_000_000);
  const pageSize = positiveInteger(request.nextUrl.searchParams.get("pageSize"), 25, 100);
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });

  return proxySubscriptionRequest(
    request,
    `/api/subscription-memberships/${encodeURIComponent(membershipId)}/usages?${query}`,
  );
}
