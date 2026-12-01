import { NextRequest } from "next/server";

import { proxySubscriptionRequest } from "@/lib/subscription-bff";

export function GET(request: NextRequest) {
  const query = new URLSearchParams();
  for (const key of ["from", "to", "locationId"] as const) {
    const value = request.nextUrl.searchParams.get(key);
    if (value) query.set(key, value);
  }
  return proxySubscriptionRequest(
    request,
    `/api/subscription-memberships/statistics${query.size > 0 ? `?${query}` : ""}`,
  );
}
