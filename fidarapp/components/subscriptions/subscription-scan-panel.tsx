"use client";

import { useMemo, useState } from "react";
import { BadgeCheck, CalendarDays, Check, ChevronDown, Crown, MapPin, QrCode } from "lucide-react";
import { toast } from "sonner";

import { useActiveLocation } from "@/components/gift-cards/active-location";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FidaraConfirmDialog } from "@/components/ui/fidara-confirm-dialog";
import { Input } from "@/components/ui/input";
import { operationalErrorMessage } from "@/lib/active-location-client";
import {
  type ApiEnvelope,
  type MembershipBenefitAvailability,
  type MembershipLookup,
  membershipStatusLabel,
} from "@/lib/subscriptions";

type UsageResult = {
  usageId: string;
  remainingUses?: number | null;
  discountAmount?: number | null;
  netAmount?: number | null;
  replayed: boolean;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" }).format(new Date(value));
}

function formatMoney(value: number) {
  return value.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
}

function benefitSummary(benefit: MembershipBenefitAvailability) {
  if (benefit.type === 1) return null;
  if (benefit.type === 2) {
    return `${benefit.remainingUses ?? 0} ${benefit.remainingUses === 1 ? "uso disponible" : "usos disponibles"}`;
  }
  return `${benefit.discountPercent ?? 0}% de descuento`;
}

function operationLabel(benefit: MembershipBenefitAvailability) {
  if (benefit.type === 1) return "Registrar acceso";
  if (benefit.type === 2) return "Consumir uso";
  return "Usar descuento";
}

export function SubscriptionScanPanelSkeleton() {
  return (
    <Card
      className="overflow-hidden rounded-[22px] border-[#E2E8F0] bg-white shadow-sm"
      role="status"
      aria-label="Consultando membresía"
    >
      <div className="motion-safe:animate-pulse motion-safe:[animation-duration:1.8s]">
        <div className="flex items-center gap-4 border-b border-slate-100 px-5 py-5 sm:px-6">
          <div className="size-12 shrink-0 rounded-2xl bg-rose-100" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-6 w-56 max-w-full rounded-full bg-slate-200" />
            <div className="h-4 w-40 rounded-full bg-slate-100" />
          </div>
          <div className="hidden h-8 w-20 rounded-full bg-emerald-100 sm:block" />
        </div>
        <div className="space-y-6 p-5 sm:p-6">
          <div className="rounded-2xl bg-[#111827] p-5">
            <div className="h-4 w-24 rounded-full bg-rose-400/40" />
            <div className="mt-2 h-9 w-40 max-w-full rounded-full bg-slate-600" />
            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/10 pt-4">
              <div className="space-y-2">
                <div className="h-4 w-20 rounded-full bg-slate-700" />
                <div className="h-5 w-28 max-w-full rounded-full bg-slate-600" />
              </div>
              <div className="space-y-2">
                <div className="h-4 w-24 rounded-full bg-slate-700" />
                <div className="h-5 w-28 max-w-full rounded-full bg-slate-600" />
              </div>
            </div>
          </div>
          <div>
            <div className="h-6 w-44 rounded-full bg-slate-200" />
            <div className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
              {[0, 1, 2].map((item) => (
                <div key={item} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 py-4 sm:grid-cols-[2.5rem_minmax(0,1fr)_10rem] sm:items-center">
                  <div className="size-10 rounded-xl bg-rose-100" />
                  <div className="space-y-2"><div className="h-5 w-44 rounded-full bg-slate-200" /><div className="h-4 w-4/5 rounded-full bg-slate-100" /></div>
                  <div className="col-start-2 h-7 w-28 rounded-full bg-slate-100 sm:col-start-auto sm:justify-self-end" />
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-3 border-t border-slate-200 pt-5">
            <div className="h-12 rounded-xl bg-slate-100" />
            <div className="h-14 rounded-xl bg-rose-200" />
            <div className="mx-auto h-11 w-48 rounded-xl bg-slate-100" />
          </div>
        </div>
      </div>
      <span className="sr-only">Consultando membresía…</span>
    </Card>
  );
}

export function SubscriptionScanPanel({
  membership,
  qrToken,
  onReset,
}: {
  membership: MembershipLookup;
  qrToken: string;
  onReset: () => void;
}) {
  const activeLocation = useActiveLocation();
  const [snapshot, setSnapshot] = useState(membership);
  const [entitlementId, setEntitlementId] = useState("");
  const [grossAmount, setGrossAmount] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const selectedBenefit = useMemo(
    () => snapshot.benefits.find((benefit) => benefit.entitlementId === entitlementId),
    [entitlementId, snapshot.benefits],
  );
  const isDiscount = selectedBenefit?.type === 3;
  const canSubmit =
    snapshot.membershipStatus === 2 &&
    Boolean(selectedBenefit?.available) &&
    Boolean(activeLocation.locationId) &&
    (!isDiscount || Number(grossAmount) > 0);

  function beginOperation(benefit: MembershipBenefitAvailability) {
    if (!benefit.available || snapshot.membershipStatus !== 2) return;
    setEntitlementId(benefit.entitlementId);
    setGrossAmount("");
    if (benefit.type !== 3) setDialogOpen(true);
  }

  async function consumeBenefit() {
    if (!selectedBenefit || !canSubmit) return;
    setSubmitting(true);
    const storageKey = `fidara_membership_usage_${snapshot.membershipId}_${selectedBenefit.entitlementId}`;
    try {
      const idempotencyKey = sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
      sessionStorage.setItem(storageKey, idempotencyKey);
      const response = await fetch(
        isDiscount
          ? "/api/subscription-memberships/consume-discount"
          : "/api/subscription-memberships/validate-access",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            qrToken,
            entitlementId: selectedBenefit.entitlementId,
            idempotencyKey,
            ...(isDiscount ? { grossAmount: Number(grossAmount) } : {}),
          }),
        },
      );
      const payload = (await response.json()) as ApiEnvelope<UsageResult>;
      if (!response.ok || !payload.data) {
        throw new Error(operationalErrorMessage(payload, "No fue posible aplicar el beneficio."));
      }
      sessionStorage.removeItem(storageKey);
      setSnapshot((current) => ({
        ...current,
        benefits: current.benefits.map((benefit) =>
          benefit.entitlementId === selectedBenefit.entitlementId
            ? {
                ...benefit,
                remainingUses: payload.data?.remainingUses ?? benefit.remainingUses,
                usedInWindow:
                  payload.data?.remainingUses == null
                    ? benefit.usedInWindow + 1
                    : Math.max((benefit.usageLimit ?? 0) - payload.data.remainingUses, 0),
              }
            : benefit,
        ),
      }));
      setDialogOpen(false);
      setEntitlementId("");
      setGrossAmount("");
      toast.success(
        isDiscount
          ? `Descuento aplicado: ${formatMoney(payload.data.discountAmount ?? 0)}`
          : selectedBenefit.type === 1
            ? "Acceso registrado correctamente"
            : "Uso consumido correctamente",
        isDiscount && payload.data.netAmount != null
          ? { description: `Total después del descuento: ${formatMoney(payload.data.netAmount)}` }
          : undefined,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible aplicar el beneficio.");
    } finally {
      setSubmitting(false);
    }
  }

  const membershipActive = snapshot.membershipStatus === 2;

  return (
    <Card className="overflow-hidden rounded-[22px] border-[#E2E8F0] bg-white shadow-sm">
      <header className="flex items-center gap-4 border-b border-slate-100 px-5 py-5 sm:px-6">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#FFF1F4] text-[#E11D48]">
          <Crown size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-extrabold tracking-[-0.025em] text-slate-950 sm:text-2xl">{snapshot.customerName}</h2>
          <p className="mt-0.5 text-base font-medium text-slate-500">{snapshot.programName}</p>
        </div>
        <span className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-extrabold ${membershipActive ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
          {membershipStatusLabel(snapshot.membershipStatus)}
        </span>
      </header>

      <div className="space-y-6 p-5 sm:p-6">
        <section aria-labelledby="membership-information-title">
          <div className="w-full rounded-2xl bg-[#111827] p-5 text-white sm:px-6">
            <p className="text-sm font-extrabold tracking-[0.08em] text-[#FB7185]">PLAN VIGENTE</p>
            <h3 id="membership-information-title" className="mt-1 text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl">{snapshot.planName}</h3>
            <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-white/10 pt-4">
              <div>
                <dt className="flex items-center gap-2 text-sm font-medium text-slate-400"><CalendarDays className="size-4 shrink-0 text-[#FB7185]" /><span>Inicio</span></dt>
                <dd className="mt-1 text-base font-bold text-white">{formatDate(snapshot.startsAtUtc)}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-2 text-sm font-medium text-slate-400"><CalendarDays className="size-4 shrink-0 text-[#FB7185]" /><span>Vencimiento</span></dt>
                <dd className="mt-1 text-base font-bold text-white">{formatDate(snapshot.endsAtUtc)}</dd>
              </div>
            </dl>
          </div>
        </section>

        <section aria-labelledby="plan-benefits-title">
          <div>
            <h3 id="plan-benefits-title" className="text-xl font-extrabold tracking-[-0.02em] text-slate-950">Beneficios incluidos</h3>
          </div>

          <div className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
            {snapshot.benefits.map((benefit) => {
              const summary = benefitSummary(benefit);
              const description = benefit.description?.trim();
              const showDescription = description && description.toLocaleLowerCase("es-MX") !== benefit.name.trim().toLocaleLowerCase("es-MX");
              return (
                <article key={benefit.entitlementId} className="grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] gap-3 py-4 sm:grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                  <span className="grid size-10 place-items-center rounded-xl bg-[#FFF1F4] text-[#E11D48]">
                    <BadgeCheck className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <h4 className="text-base font-extrabold text-slate-950">{benefit.name}</h4>
                    {showDescription && <p className="mt-0.5 text-base leading-6 text-slate-600">{description}</p>}
                    {summary && <p className="mt-1 text-sm font-bold text-[#E11D48]">{summary}</p>}
                    {benefit.type === 3 && benefit.minimumPurchase != null && <p className="mt-1 text-sm text-slate-500">Compra mínima: {formatMoney(benefit.minimumPurchase)}</p>}
                  </div>
                  <div className="col-start-2 flex items-center sm:col-start-auto sm:justify-end">
                    <span className={`rounded-full px-2.5 py-1 text-sm font-bold ${benefit.available ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                      {benefit.available ? "Disponible" : "No disponible"}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>

          {snapshot.benefits.length === 0 && (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-600">Este plan no tiene beneficios configurados.</div>
          )}
        </section>

        <section className="border-t border-slate-200 pt-5">
          <div>
            <h3 className="text-base font-extrabold text-slate-950">Sucursal de atención</h3>
            {activeLocation.locations.length > 1 ? (
              <DropdownMenu>
                <DropdownMenuTrigger
                  disabled={activeLocation.changing}
                  className="mt-3 flex h-[52px] w-full items-center justify-between gap-3 rounded-xl border border-slate-300 bg-white px-4 text-left text-base font-semibold text-slate-800 outline-none transition hover:border-slate-400 focus-visible:border-[#E11D48] focus-visible:ring-4 focus-visible:ring-rose-100 disabled:cursor-not-allowed disabled:opacity-50 data-popup-open:border-[#E11D48] data-popup-open:ring-4 data-popup-open:ring-rose-100 data-popup-open:[&_svg]:rotate-180"
                  aria-label="Sucursal de atención"
                >
                  <span className="min-w-0 truncate">{activeLocation.location?.name ?? "Sucursal no seleccionada"}</span>
                  <ChevronDown className="size-5 shrink-0 text-slate-500 transition-transform" />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  sideOffset={7}
                  className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 text-base text-slate-900 shadow-xl ring-0"
                >
                  <DropdownMenuRadioGroup
                    value={activeLocation.locationId}
                    onValueChange={(locationId) => void activeLocation.selectLocation(locationId)}
                  >
                    {activeLocation.locations.map((location) => {
                      const selected = activeLocation.locationId === location.id;
                      return (
                        <DropdownMenuRadioItem
                          key={location.id}
                          value={location.id}
                          className={`min-h-11 cursor-pointer rounded-lg px-3 py-2 text-base font-medium focus:bg-slate-100 focus:text-slate-950 ${selected ? "bg-rose-50 font-extrabold text-[#E11D48]" : ""}`}
                        >
                          <span className="min-w-0 truncate">{location.name}</span>
                        </DropdownMenuRadioItem>
                      );
                    })}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <p className="mt-2 flex items-center gap-2 text-base font-semibold text-slate-700">
                <MapPin className="size-4 shrink-0 text-[#E11D48]" />
                {activeLocation.location?.name ?? "Sin sucursal seleccionada"}
              </p>
            )}
          </div>

          <div className="mt-4">
            <div className="flex flex-col gap-2">
              {snapshot.benefits.map((benefit) => {
                const operationEnabled = membershipActive && benefit.available && Boolean(activeLocation.locationId);
                return (
                  <Button
                    key={benefit.entitlementId}
                    type="button"
                    variant={benefit.type === 1 ? "default" : "outline"}
                    className={benefit.type === 1
                      ? "min-h-14 w-full whitespace-normal bg-[#E11D48] px-7 py-3 text-center text-base font-semibold text-white hover:bg-[#BE123C]"
                      : "min-h-12 w-full whitespace-normal border-slate-300 px-6 py-3 text-center font-extrabold text-slate-700 hover:border-[#E11D48] hover:bg-rose-50 hover:text-[#BE123C]"}
                    disabled={!operationEnabled || submitting}
                    onClick={() => beginOperation(benefit)}
                  >
                    {benefit.type === 1 && <Check className="mr-2 size-5" />}
                    {operationLabel(benefit)}{snapshot.benefits.length > 1 ? `: ${benefit.name}` : ""}
                  </Button>
                );
              })}
            </div>

            {selectedBenefit?.type === 3 && (
              <div className="mt-3 rounded-xl border border-rose-100 bg-rose-50 p-4">
                <label className="grid gap-2 text-sm font-bold text-slate-800">Importe bruto de la compra<Input type="number" min="0.01" step="0.01" inputMode="decimal" className="bg-white" value={grossAmount} onChange={(event) => setGrossAmount(event.target.value)} /></label>
                <Button type="button" className="mt-3 min-h-11 w-full bg-[#E11D48] font-extrabold hover:bg-[#BE123C] sm:w-auto" disabled={!canSubmit || submitting} onClick={() => setDialogOpen(true)}><Check className="mr-2 size-4" />Confirmar descuento</Button>
              </div>
            )}

            <Button type="button" variant="ghost" className="mx-auto mt-3 flex min-h-11 w-auto justify-center px-4 font-bold text-slate-600 hover:text-slate-950" onClick={onReset}>
              <QrCode className="mr-2 size-4" />Escanear otra tarjeta
            </Button>
          </div>
        </section>
      </div>

      <FidaraConfirmDialog open={dialogOpen} onOpenChange={(open) => { if (!submitting) setDialogOpen(open); }} title={isDiscount ? "Confirmar descuento de suscripción" : selectedBenefit?.type === 1 ? "Registrar acceso" : "Consumir uso"} description={`La operación quedará registrada en ${activeLocation.location?.name ?? "la sucursal activa"}.`} confirmLabel={isDiscount ? "Sí, aplicar descuento" : selectedBenefit?.type === 1 ? "Sí, registrar acceso" : "Sí, consumir uso"} busy={submitting} busyLabel="Confirmando…" onConfirm={() => void consumeBenefit()}>
        {selectedBenefit && <div className="rounded-2xl bg-slate-50 p-4"><strong className="block">{selectedBenefit.name}</strong>{isDiscount && <p className="mt-1 text-sm text-slate-600">Compra bruta: {formatMoney(Number(grossAmount))}. El servidor calculará el descuento final.</p>}</div>}
      </FidaraConfirmDialog>
    </Card>
  );
}
