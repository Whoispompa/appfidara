"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, Crown, ExternalLink, LoaderCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useActiveLocation } from "@/components/gift-cards/active-location";
import { FidaraConfirmDialog } from "@/components/ui/fidara-confirm-dialog";
import { Input } from "@/components/ui/input";
import { operationalErrorMessage } from "@/lib/active-location-client";
import {
  type ApiEnvelope,
  type MembershipDetail,
  type MembershipListItem,
  type MembershipPaymentOperation,
  type MembershipUsageHistory,
  membershipStatusLabel,
} from "@/lib/subscriptions";

type CustomerCard = { id: string; qrToken: string };

function formatDate(value?: string | null) {
  if (!value) return "Sin vigencia";
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" }).format(
    new Date(value),
  );
}

function formatDateTime(value?: string | null) {
  if (!value) return "Sin accesos registrados";
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function CustomerMembershipUsageHistory({ membershipId }: { membershipId: string }) {
  const [expanded, setExpanded] = useState(false);
  const [history, setHistory] = useState<MembershipUsageHistory | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retryPage, setRetryPage] = useState(1);

  const loadHistory = useCallback(async (page: number) => {
    setLoading(true);
    setError("");
    setRetryPage(page);
    try {
      const query = new URLSearchParams({ page: String(page), pageSize: "25" });
      const response = await fetch(
        `/api/subscription-memberships/${encodeURIComponent(membershipId)}/usages?${query}`,
        { cache: "no-store" },
      );
      const payload = (await response.json()) as ApiEnvelope<MembershipUsageHistory>;
      if (!response.ok || !payload.data) {
        throw new Error(payload.message ?? "No fue posible consultar el historial de accesos.");
      }
      if (!Array.isArray(payload.data.items)) {
        throw new Error("La API no devolvió el historial de accesos esperado.");
      }
      setHistory(payload.data);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "No fue posible consultar el historial de accesos.",
      );
    } finally {
      setLoading(false);
    }
  }, [membershipId]);

  function toggleHistory() {
    const nextExpanded = !expanded;
    setExpanded(nextExpanded);
    if (nextExpanded && !history && !loading) void loadHistory(1);
  }

  const totalPages = history
    ? Math.max(1, Math.ceil(history.total / history.pageSize))
    : 1;

  return (
    <section className="min-w-0 border-t border-slate-200 p-5 xl:border-t-0 xl:border-l xl:p-6">
      <button
        type="button"
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl text-left text-base font-extrabold text-slate-950 outline-none transition hover:text-[#E11D48] focus-visible:ring-3 focus-visible:ring-rose-100"
        aria-expanded={expanded}
        onClick={toggleHistory}
      >
        Historial de accesos
        <ChevronDown className={`size-5 shrink-0 text-slate-500 transition-transform ${expanded ? "rotate-180" : ""}`} />
      </button>

      {expanded && (
        <div className="pt-4">
          {loading && !history ? (
            <div className="space-y-3 motion-safe:animate-pulse" role="status" aria-label="Cargando historial de accesos">
              <div className="grid grid-cols-2 gap-3"><span className="h-14 rounded-xl bg-slate-100" /><span className="h-14 rounded-xl bg-slate-100" /></div>
              {[0, 1, 2].map((item) => <span key={item} className="block h-16 rounded-xl bg-slate-100" />)}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4" role="alert">
              <p className="text-sm font-semibold text-rose-800">{error}</p>
              <Button type="button" variant="outline" className="mt-3 min-h-10" onClick={() => void loadHistory(retryPage)}>Reintentar</Button>
            </div>
          ) : history ? (
            <>
              <dl className="grid grid-cols-2 gap-5 border-b border-slate-200 pb-4 text-sm">
                <div><dt className="text-slate-500">Accesos confirmados</dt><dd className="mt-1 text-2xl font-extrabold text-slate-950">{history.totalAccesses}</dd></div>
                <div><dt className="text-slate-500">Último acceso</dt><dd className="mt-1 text-base font-bold text-slate-950">{formatDateTime(history.lastAccessAtUtc)}</dd></div>
              </dl>

              {history.total === 0 ? (
                <p className="py-5 text-sm text-slate-500">Esta membresía todavía no tiene accesos registrados.</p>
              ) : (
                <div>
                  {history.items.map((usage) => (
                    <article key={usage.usageId} className="grid gap-2 border-b border-slate-200 py-3 text-sm last:border-b-0 md:grid-cols-[minmax(9rem,0.85fr)_minmax(0,1.35fr)_minmax(8rem,0.8fr)_auto] md:items-center md:gap-5">
                      <time className="font-extrabold leading-5 text-slate-950" dateTime={usage.occurredAtUtc}>{formatDateTime(usage.occurredAtUtc)}</time>
                      <div className="min-w-0">
                        <p className="font-semibold leading-5 text-slate-800">{usage.locationName}</p>
                        <p className="leading-5 text-slate-500">{usage.benefitName}</p>
                      </div>
                      <p className="font-semibold leading-5 text-slate-800">{usage.employeeName}</p>
                      <p className={`font-bold ${usage.status === "Voided" ? "text-slate-500" : "text-emerald-700"}`}>{usage.status === "Voided" ? "Anulado" : "Confirmado"}</p>
                    </article>
                  ))}
                </div>
              )}

              <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-500">Página {history.page} de {totalPages}</p>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" className="min-h-10 flex-1 sm:flex-none" disabled={loading || history.page <= 1} onClick={() => void loadHistory(history.page - 1)}>Anterior</Button>
                  <Button type="button" variant="outline" className="min-h-10 flex-1 sm:flex-none" disabled={loading || history.page >= totalPages} onClick={() => void loadHistory(history.page + 1)}>Siguiente</Button>
                  <Button type="button" variant="ghost" className="min-h-10 px-3" aria-label="Actualizar historial" disabled={loading} onClick={() => void loadHistory(history.page)}>
                    {loading ? <LoaderCircle className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}
    </section>
  );
}

export function CustomerMemberships({
  customerId,
  cards,
}: {
  customerId: string;
  cards: CustomerCard[];
}) {
  const activeLocation = useActiveLocation();
  const [memberships, setMemberships] = useState<MembershipDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [renewingId, setRenewingId] = useState("");
  const [pending, setPending] = useState<MembershipPaymentOperation | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<1 | 2 | 3>(1);
  const [paymentReference, setPaymentReference] = useState("");
  const [evidenceNote, setEvidenceNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [openingGoogleWallet, setOpeningGoogleWallet] = useState("");

  const loadMemberships = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const exact: MembershipListItem[] = [];
      const seenMembershipIds = new Set<string>();
      let page = 1;

      while (true) {
        const query = new URLSearchParams({
          page: String(page),
          pageSize: "100",
        });
        const response = await fetch(`/api/subscription-memberships?${query}`, {
          cache: "no-store",
        });
        const payload = (await response.json()) as ApiEnvelope<{
          items?: MembershipListItem[];
        }>;
        if (!response.ok) {
          throw new Error(payload.message ?? "No fue posible consultar las membresías.");
        }
        if (!Array.isArray(payload.data?.items)) {
          throw new Error("La API no devolvió la lista de membresías esperada.");
        }

        let added = 0;
        for (const membership of payload.data.items) {
          if (seenMembershipIds.has(membership.id)) continue;
          seenMembershipIds.add(membership.id);
          added += 1;
          if (membership.customerId === customerId) exact.push(membership);
        }

        if (payload.data.items.length === 0 || added === 0) break;
        page += 1;
      }

      const details = await Promise.all(
        exact.map(async (membership) => {
          const detailResponse = await fetch(
            `/api/subscription-memberships/${encodeURIComponent(membership.id)}`,
            { cache: "no-store" },
          );
          const detailPayload = (await detailResponse.json()) as ApiEnvelope<MembershipDetail>;
          if (!detailResponse.ok || !detailPayload.data) {
            throw new Error(detailPayload.message ?? "No fue posible cargar una membresía.");
          }
          return detailPayload.data;
        }),
      );
      setMemberships(details);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "No fue posible consultar las membresías.";
      setMemberships([]);
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void loadMemberships(), 0);
    return () => window.clearTimeout(timeout);
  }, [loadMemberships]);

  async function createRenewal(membership: MembershipDetail) {
    const latestTerm = [...membership.terms].sort(
      (left, right) =>
        new Date(right.endsAtUtc).getTime() - new Date(left.endsAtUtc).getTime(),
    )[0];
    if (!latestTerm) {
      toast.error("La membresía no tiene un plan renovable.");
      return;
    }
    setRenewingId(membership.id);
    try {
      const storageKey = `fidara_membership_renewal_${membership.id}`;
      const idempotencyKey = sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
      sessionStorage.setItem(storageKey, idempotencyKey);
      const response = await fetch(
        `/api/subscription-memberships/${encodeURIComponent(membership.id)}/renewals`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ planId: latestTerm.planId, idempotencyKey }),
        },
      );
      const payload = (await response.json()) as ApiEnvelope<MembershipPaymentOperation>;
      if (!response.ok || !payload.data) {
        throw new Error(
          operationalErrorMessage(payload, "No fue posible preparar la renovación."),
        );
      }
      setPending(payload.data);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible preparar la renovación.");
    } finally {
      setRenewingId("");
    }
  }

  async function confirmRenewal() {
    if (!pending || (paymentMethod !== 1 && !paymentReference.trim())) return;
    setConfirming(true);
    const storageKey = `fidara_membership_renewal_payment_${pending.paymentId}`;
    try {
      const idempotencyKey = sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
      sessionStorage.setItem(storageKey, idempotencyKey);
      const response = await fetch(
        `/api/subscription-memberships/${encodeURIComponent(pending.membershipId)}/renewals/${encodeURIComponent(pending.paymentId)}/confirm-payment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paymentMethod,
            paymentReference: paymentReference.trim() || null,
            evidenceNote: evidenceNote.trim() || null,
            idempotencyKey,
            rowVersion: pending.membershipRowVersion,
          }),
        },
      );
      const payload = (await response.json()) as ApiEnvelope<unknown>;
      if (!response.ok) {
        throw new Error(
          operationalErrorMessage(payload, "No fue posible confirmar la renovación."),
        );
      }
      sessionStorage.removeItem(storageKey);
      sessionStorage.removeItem(`fidara_membership_renewal_${pending.membershipId}`);
      toast.success("Renovación y pago confirmados");
      setPending(null);
      setPaymentReference("");
      setEvidenceNote("");
      await loadMemberships();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible confirmar la renovación.");
    } finally {
      setConfirming(false);
    }
  }

  async function openGoogleWallet(loyaltyCardId: string) {
    setOpeningGoogleWallet(loyaltyCardId);
    try {
      const response = await fetch(
        `/api/wallet/google/${encodeURIComponent(loyaltyCardId)}`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" },
      );
      const payload = (await response.json()) as {
        message?: string;
        saveUrl?: string;
        SaveUrl?: string;
      };
      if (!response.ok) throw new Error(payload.message ?? "No fue posible abrir Google Wallet.");
      const saveUrl = payload.saveUrl ?? payload.SaveUrl;
      if (!saveUrl) throw new Error("La API no devolvió el enlace de Google Wallet.");
      window.open(saveUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible abrir Google Wallet.");
    } finally {
      setOpeningGoogleWallet("");
    }
  }

  return (
    <section className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(17,24,39,0.04)] sm:p-6">
      <div className="flex items-center justify-between gap-3"><div><span className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#E11D48]">Suscripciones</span><h2 className="mt-1 text-2xl font-extrabold tracking-[-0.025em]">Membresías</h2></div><Crown className="text-[#E11D48]" /></div>
      {loading ? (
        <div className="mt-5 grid gap-4 motion-safe:animate-pulse" role="status" aria-label="Cargando membresías">
          <div className="grid border-t border-slate-200 xl:grid-cols-[minmax(17rem,0.78fr)_minmax(0,1.22fr)]">
            <div className="space-y-4 p-5"><span className="block h-6 w-44 rounded-full bg-slate-200" /><span className="block h-16 rounded-xl bg-slate-100" /><span className="block h-10 w-28 rounded-xl bg-rose-100" /></div>
            <div className="space-y-3 border-t border-slate-200 p-5 xl:border-t-0 xl:border-l"><span className="block h-6 w-40 rounded-full bg-slate-200" />{[0, 1, 2].map((item) => <span key={item} className="block h-12 rounded-xl bg-slate-100" />)}</div>
          </div>
        </div>
      ) : loadError ? (
        <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4">
          <p className="text-sm font-bold text-rose-800">No fue posible cargar las membresías.</p>
          <p className="mt-1 text-xs text-rose-700">{loadError}</p>
          <Button type="button" variant="outline" className="mt-3" onClick={() => void loadMemberships()}>
            Reintentar
          </Button>
        </div>
      ) : memberships.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">Este cliente no tiene membresías registradas.</p>
      ) : (
        <div className="mt-5 grid gap-4">
          {memberships.map((membership) => {
            const card = cards.find(
              (candidate) => candidate.id === membership.loyaltyCardId,
            );
            const walletEnabled = membership.status === 2;

            return (
              <article key={membership.id} className="grid min-w-0 border-t border-slate-200 xl:grid-cols-[minmax(17rem,0.78fr)_minmax(0,1.22fr)]">
                <div className="min-w-0 p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-lg font-extrabold leading-6 text-slate-950">{membership.programName}</h3>
                      <p className="mt-1 text-base font-semibold text-slate-500">{membership.currentPlanName ?? "Plan pendiente"}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-extrabold">
                      {membershipStatusLabel(membership.status)}
                    </span>
                  </div>

                  <dl className="mt-5 grid grid-cols-2 gap-4 border-y border-slate-200 py-4 text-sm">
                    <div><dt className="text-slate-500">Inicio</dt><dd className="mt-1 font-bold text-slate-950">{formatDate(membership.currentTermStartsAtUtc)}</dd></div>
                    <div><dt className="text-slate-500">Vencimiento</dt><dd className="mt-1 font-bold text-slate-950">{formatDate(membership.currentTermEndsAtUtc)}</dd></div>
                  </dl>

                  <Button
                    type="button"
                    className="mt-4 min-h-11 bg-[#E11D48] px-5 font-bold hover:bg-[#BE123C]"
                    disabled={renewingId === membership.id || membership.status === 4}
                    onClick={() => void createRenewal(membership)}
                  >
                    {renewingId === membership.id ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : <RefreshCw className="mr-2 size-4" />}
                    Renovar
                  </Button>

                  <div className="mt-5 border-t border-slate-200 pt-4">
                    <h4 className="text-sm font-extrabold text-slate-950">Tarjeta y Wallet</h4>
                    {walletEnabled ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <a className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-3 text-sm font-bold hover:bg-slate-50" href={`/api/wallet/apple/${encodeURIComponent(membership.loyaltyCardId)}`}><ExternalLink className="mr-2 size-4" />Apple Wallet</a>
                        <Button type="button" variant="outline" className="min-h-10" disabled={openingGoogleWallet === membership.loyaltyCardId} onClick={() => void openGoogleWallet(membership.loyaltyCardId)}>
                          {openingGoogleWallet === membership.loyaltyCardId ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : <ExternalLink className="mr-2 size-4" />}Google Wallet
                        </Button>
                        {card && <a className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-3 text-sm font-bold hover:bg-slate-50" href={`${process.env.NEXT_PUBLIC_GET_APP_URL ?? "https://get.fidara.mx"}/card/${encodeURIComponent(card.qrToken)}`} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 size-4" />Enlace de entrega</a>}
                      </div>
                    ) : (
                      <p className="mt-3 text-sm font-semibold text-slate-500">Disponible cuando la membresía esté activa.</p>
                    )}
                  </div>
                </div>
                <CustomerMembershipUsageHistory membershipId={membership.id} />
              </article>
            );
          })}
        </div>
      )}

      <FidaraConfirmDialog open={Boolean(pending)} onOpenChange={(open) => { if (!open && !confirming) setPending(null); }} title="Confirmar renovación de membresía" description={`Confirma únicamente después de recibir el pago en ${activeLocation.location?.name ?? "la sucursal activa"}. El servidor conservará la misma membresía, tarjeta y QR.`} confirmLabel="Confirmar pago y renovar" busy={confirming} busyLabel="Confirmando…" confirmDisabled={paymentMethod !== 1 && !paymentReference.trim()} onConfirm={() => void confirmRenewal()}>
        {pending && <div className="grid gap-4"><div className="rounded-2xl bg-slate-50 p-4"><small className="font-bold text-slate-500">Importe calculado por servidor</small><strong className="block text-2xl">{pending.amount.toLocaleString("es-MX", { style: "currency", currency: pending.currency })}</strong><p className="text-sm text-slate-500">{formatDate(pending.proposedStartsAtUtc)} – {formatDate(pending.proposedEndsAtUtc)}</p></div><label className="grid gap-2 text-sm font-bold">Método<select className="h-12 rounded-xl border border-slate-300 bg-white px-3" value={paymentMethod} onChange={(event) => setPaymentMethod(Number(event.target.value) as 1 | 2 | 3)}><option value={1}>Efectivo</option><option value={2}>Tarjeta</option><option value={3}>Transferencia</option></select></label>{paymentMethod !== 1 && <label className="grid gap-2 text-sm font-bold">Referencia<Input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} /></label>}<label className="grid gap-2 text-sm font-bold">Nota de evidencia (opcional)<Input value={evidenceNote} onChange={(event) => setEvidenceNote(event.target.value)} /></label></div>}
      </FidaraConfirmDialog>
    </section>
  );
}
