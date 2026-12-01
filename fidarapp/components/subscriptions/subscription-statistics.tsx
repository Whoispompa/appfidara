"use client";

import { useEffect, useState } from "react";
import { Activity, LoaderCircle } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";

import { type ApiEnvelope } from "@/lib/subscriptions";

type SubscriptionMetrics = {
  activeMemberships: number;
  expiredMemberships: number;
  expiringSoonMemberships: number;
  confirmedRenewals: number;
  confirmedAccesses: number;
};

type AccessByDay = { date: string; accesses: number };

type AccessByLocation = {
  locationId: string;
  locationName: string;
  accesses: number;
};

type BenefitUsage = {
  benefitId: string;
  benefitName: string;
  benefitType: number;
  accesses: number;
};

type SubscriptionStatisticsData = SubscriptionMetrics & {
  accessesByDay: AccessByDay[];
  accessesByLocation: AccessByLocation[];
  mostUsedBenefits: BenefitUsage[];
};

type SubscriptionMetricKey = keyof SubscriptionMetrics;

type SubscriptionStatisticsProps = {
  from: string;
  to: string;
  locationId?: string;
};

const metrics: ReadonlyArray<{ key: SubscriptionMetricKey; label: string }> = [
  { key: "activeMemberships", label: "Membresías activas" },
  { key: "expiredMemberships", label: "Membresías vencidas" },
  { key: "expiringSoonMemberships", label: "Próximas a vencer" },
  { key: "confirmedRenewals", label: "Renovaciones confirmadas" },
  { key: "confirmedAccesses", label: "Accesos confirmados" },
];

const numberFormatter = new Intl.NumberFormat("es-MX");
const shortDateFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseNonNegativeInteger(value: unknown, field: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error(`La respuesta de estadísticas contiene un valor inválido: ${field}.`);
  }
  return value;
}

function parseNonEmptyString(value: unknown, field: string) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`La respuesta de estadísticas contiene un valor inválido: ${field}.`);
  }
  return value;
}

function parseCollection<T>(
  value: unknown,
  field: string,
  parseItem: (item: unknown, index: number) => T,
) {
  if (!Array.isArray(value)) {
    throw new Error(`La respuesta de estadísticas no incluye la colección obligatoria ${field}.`);
  }
  return value.map(parseItem);
}

function parseAccessByDay(value: unknown, index: number): AccessByDay {
  if (!isRecord(value)) {
    throw new Error(`La colección accessesByDay contiene un elemento inválido en la posición ${index}.`);
  }
  const date = parseNonEmptyString(value.date, `accessesByDay[${index}].date`);
  const parsedDate = new Date(`${date}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date
  ) {
    throw new Error(`La respuesta de estadísticas contiene una fecha inválida: accessesByDay[${index}].date.`);
  }
  return {
    date,
    accesses: parseNonNegativeInteger(value.accesses, `accessesByDay[${index}].accesses`),
  };
}

function parseAccessByLocation(value: unknown, index: number): AccessByLocation {
  if (!isRecord(value)) {
    throw new Error(`La colección accessesByLocation contiene un elemento inválido en la posición ${index}.`);
  }
  return {
    locationId: parseNonEmptyString(value.locationId, `accessesByLocation[${index}].locationId`),
    locationName: parseNonEmptyString(value.locationName, `accessesByLocation[${index}].locationName`),
    accesses: parseNonNegativeInteger(value.accesses, `accessesByLocation[${index}].accesses`),
  };
}

function parseBenefitUsage(value: unknown, index: number): BenefitUsage {
  if (!isRecord(value)) {
    throw new Error(`La colección mostUsedBenefits contiene un elemento inválido en la posición ${index}.`);
  }
  const benefitType = parseNonNegativeInteger(
    value.benefitType,
    `mostUsedBenefits[${index}].benefitType`,
  );
  if (benefitType > 255) {
    throw new Error(`La respuesta de estadísticas contiene un valor inválido: mostUsedBenefits[${index}].benefitType.`);
  }
  return {
    benefitId: parseNonEmptyString(value.benefitId, `mostUsedBenefits[${index}].benefitId`),
    benefitName: parseNonEmptyString(value.benefitName, `mostUsedBenefits[${index}].benefitName`),
    benefitType,
    accesses: parseNonNegativeInteger(value.accesses, `mostUsedBenefits[${index}].accesses`),
  };
}

function parseStatisticsData(value: unknown): SubscriptionStatisticsData {
  if (!isRecord(value)) {
    throw new Error("La API no devolvió las estadísticas de suscripciones esperadas.");
  }

  const parsedMetrics = {} as SubscriptionMetrics;
  for (const metric of metrics) {
    parsedMetrics[metric.key] = parseNonNegativeInteger(value[metric.key], metric.key);
  }

  return {
    ...parsedMetrics,
    accessesByDay: parseCollection(value.accessesByDay, "accessesByDay", parseAccessByDay),
    accessesByLocation: parseCollection(value.accessesByLocation, "accessesByLocation", parseAccessByLocation),
    mostUsedBenefits: parseCollection(value.mostUsedBenefits, "mostUsedBenefits", parseBenefitUsage),
  };
}

function formatShortDate(value: string) {
  return shortDateFormatter.format(new Date(`${value}T12:00:00`));
}

function truncateLabel(value: unknown) {
  const label = String(value);
  return label.length > 20 ? `${label.slice(0, 19)}…` : label;
}

function formatAccessCount(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? numberFormatter.format(value)
    : "Dato inválido";
}

const tooltipStyle = {
  border: "1px solid #E5E7EB",
  borderRadius: 14,
  boxShadow: "0 14px 35px rgba(15, 23, 42, 0.12)",
};

function EmptyAccesses({ message }: { message: string }) {
  return (
    <div className="grid h-full min-h-40 place-items-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-5 text-center">
      <div>
        <Activity className="mx-auto text-slate-300" size={28} />
        <p className="mt-3 text-sm font-bold text-slate-500">{message}</p>
      </div>
    </div>
  );
}

export function SubscriptionStatistics({ from, to, locationId }: SubscriptionStatisticsProps) {
  const [data, setData] = useState<SubscriptionStatisticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      setData(null);
      try {
        const query = new URLSearchParams({ from, to });
        if (locationId) query.set("locationId", locationId);
        const response = await fetch(
          `/api/subscription-memberships/statistics?${query}`,
          { cache: "no-store", signal: controller.signal },
        );
        const payload = (await response.json()) as ApiEnvelope<unknown>;
        if (!response.ok || !payload.data) {
          throw new Error(payload.message ?? "Las estadísticas de suscripciones no están disponibles.");
        }
        setData(parseStatisticsData(payload.data));
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
        setError(caught instanceof Error ? caught.message : "Las estadísticas de suscripciones no están disponibles.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [from, to, locationId]);

  const hasDailyAccesses = data?.accessesByDay.some((item) => item.accesses > 0) ?? false;
  const hasLocationAccesses = data?.accessesByLocation.some((item) => item.accesses > 0) ?? false;
  const hasBenefitAccesses = data?.mostUsedBenefits.some((item) => item.accesses > 0) ?? false;

  return (
    <section className="mb-6 rounded-[22px] border border-[#E5E7EB] bg-white p-5 shadow-[0_16px_45px_rgba(0,0,0,0.05)] sm:p-6">
      <span className="text-[10px] font-black tracking-[0.16em] text-[#E11D48]">SUSCRIPCIONES</span>
      <h2 className="mt-1 text-lg font-black">Membresías y usos</h2>
      {loading ? (
        <LoaderCircle className="mt-5 animate-spin text-[#E11D48]" />
      ) : error ? (
        <p className="mt-4 text-sm font-semibold text-rose-700" role="alert">{error}</p>
      ) : data ? (
        <>
          <div className="mt-5 grid grid-cols-1 gap-2.5 min-[440px]:grid-cols-2 lg:grid-cols-5">
            {metrics.map((metric) => (
              <article key={metric.key} className="rounded-2xl bg-slate-50 p-3 sm:p-3.5">
                <small className="font-bold text-slate-500">{metric.label}</small>
                <strong className="mt-1 block text-2xl font-black">{numberFormatter.format(data[metric.key])}</strong>
              </article>
            ))}
          </div>

          {data.confirmedAccesses === 0 ? (
            <div className="mt-6 h-48">
              <EmptyAccesses message="No hay accesos de membresías en el periodo y la sucursal seleccionados." />
            </div>
          ) : (
            <div className="mt-6 border-t border-[#E5E7EB] pt-5">
              <article>
                <h3 className="text-base font-black">Accesos por día</h3>
                <p className="mt-1 text-xs text-[#6B7280]">Evolución de accesos confirmados durante el periodo.</p>
                <div className="mt-4 h-[280px]">
                  {hasDailyAccesses ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.accessesByDay} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#E5E7EB" />
                        <XAxis dataKey="date" tickFormatter={formatShortDate} tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} minTickGap={24} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                        <ChartTooltip cursor={{ fill: "#FFF1F2" }} contentStyle={tooltipStyle} labelFormatter={(label) => formatShortDate(String(label))} formatter={(value) => [formatAccessCount(value), "Accesos"]} />
                        <Bar dataKey="accesses" name="Accesos" fill="#E11D48" radius={[6, 6, 0, 0]} maxBarSize={24} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyAccesses message="No hay accesos por día en el periodo seleccionado." />
                  )}
                </div>
              </article>

              <div className="mt-6 grid gap-6 border-t border-[#E5E7EB] pt-5 lg:grid-cols-2 lg:gap-0 lg:divide-x lg:divide-[#E5E7EB]">
                <article className="min-w-0 lg:pr-6">
                  <h3 className="text-base font-black">Accesos por sucursal</h3>
                  <p className="mt-1 text-xs text-[#6B7280]">Distribución de accesos confirmados por ubicación.</p>
                  <div className="mt-4 max-h-[440px] overflow-y-auto overflow-x-hidden">
                    <div style={{ height: Math.max(160, data.accessesByLocation.length * 52) }}>
                      {hasLocationAccesses ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={data.accessesByLocation} layout="vertical" margin={{ top: 4, right: 20, left: 0, bottom: 4 }}>
                            <CartesianGrid strokeDasharray="3 5" horizontal={false} stroke="#E5E7EB" />
                            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                            <YAxis type="category" dataKey="locationName" width={112} tick={{ fontSize: 11, fontWeight: 700, fill: "#374151" }} tickFormatter={truncateLabel} axisLine={false} tickLine={false} />
                            <ChartTooltip cursor={{ fill: "#FFF1F2" }} contentStyle={tooltipStyle} formatter={(value) => [formatAccessCount(value), "Accesos"]} />
                            <Bar dataKey="accesses" name="Accesos" fill="#E11D48" radius={[0, 8, 8, 0]} maxBarSize={28} />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <EmptyAccesses message="No hay accesos por sucursal en el periodo seleccionado." />
                      )}
                    </div>
                  </div>
                </article>

                <article className="min-w-0 lg:pl-6">
                  <h3 className="text-base font-black">Beneficios más utilizados</h3>
                  <p className="mt-1 text-xs text-[#6B7280]">Beneficios con más accesos confirmados.</p>
                  <div className="mt-4 max-h-[440px] overflow-y-auto overflow-x-hidden">
                    <div style={{ height: Math.max(160, data.mostUsedBenefits.length * 52) }}>
                      {hasBenefitAccesses ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={data.mostUsedBenefits} layout="vertical" margin={{ top: 4, right: 20, left: 0, bottom: 4 }}>
                            <CartesianGrid strokeDasharray="3 5" horizontal={false} stroke="#E5E7EB" />
                            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                            <YAxis type="category" dataKey="benefitName" width={112} tick={{ fontSize: 11, fontWeight: 700, fill: "#374151" }} tickFormatter={truncateLabel} axisLine={false} tickLine={false} />
                            <ChartTooltip cursor={{ fill: "#FFF1F2" }} contentStyle={tooltipStyle} formatter={(value) => [formatAccessCount(value), "Usos"]} />
                            <Bar dataKey="accesses" name="Usos" fill="#E11D48" radius={[0, 8, 8, 0]} maxBarSize={28} />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <EmptyAccesses message="No hay beneficios utilizados en el periodo seleccionado." />
                      )}
                    </div>
                  </div>
                </article>
              </div>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
