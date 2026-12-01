"use client";
import { Dialog } from "@base-ui/react/dialog";
import { Tabs } from "@base-ui/react/tabs";
import {
  AlertTriangle,
  Bell,
  LoaderCircle,
  MapPin,
  Megaphone,
  Plus,
  Send,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { formatDateTime } from "@/components/lib/date-time";
import { BirthdayAutomationPanel } from "@/components/marketing/birthday-automation-panel";
import { GeoPushPanel } from "@/components/marketing/geo-push-panel";
import { MarketingSelect, type MarketingSelectOption } from "@/components/marketing/marketing-select";
import { MembershipExpirationPanel } from "@/components/marketing/membership-expiration-panel";
import { SegmentedTabs } from "@/components/marketing/segmented-tabs";
import type { CreateNotificationCampaignRequest, NotificationAudience } from "@/lib/notifications";
import pageStyles from "../clientes/customers.module.css";

type Audience = NotificationAudience;
type CampaignStatus =
  | "queued"
  | "processing"
  | "completed"
  | "partial"
  | "failed";

type CampaignProgram = {
  id: string;
  name: string;
  isActive?: boolean;
  programType?: number;
  cardLogoUrl?: string | null;
  logoUrl?: string | null;
  installedCards?: number;
  availableRecipientCount?: number;
};

type CampaignLocation = {
  id: string;
  name: string;
  isActive?: boolean;
  availableRecipientCount?: number;
};

type Campaign = {
  id: string;
  programId?: string | null;
  programName?: string | null;
  programType?: number | null;
  title: string;
  message: string;
  audience: Audience;
  locationId?: string | null;
  locationName?: string | null;
  status: CampaignStatus;
  audienceCount: number;
  deliveryCount: number;
  noWalletCount: number;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  createdAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  deliveries?: Array<{
    errorMessage?: string | null;
  }>;
};

type ApiEnvelope<T> = {
  success?: boolean;
  message?: string;
  data?: T;
};

type CreateCampaignResult = {
  id: string;
  programId: string;
  status: CampaignStatus;
  replayed: boolean;
  audienceCount: number;
  deliveryCount: number;
  noWalletCount: number;
};

const GUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseCount(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function programTypeLabel(programType?: number | null) {
  return {
    1: "Sellos",
    2: "Puntos",
    3: "Cashback",
    4: "Cupones",
    5: "Gift Cards",
    6: "Suscripciones",
  }[programType ?? 0] ?? "Tipo no identificado";
}

function normalizeCampaign(campaign: Campaign): Campaign {
  return {
    ...campaign,
    audienceCount: parseCount(campaign.audienceCount),
    deliveryCount: parseCount(campaign.deliveryCount),
    noWalletCount: parseCount(campaign.noWalletCount),
    sentCount: parseCount(campaign.sentCount),
    failedCount: parseCount(campaign.failedCount),
    skippedCount: parseCount(campaign.skippedCount),
  };
}

function StatusBadge({ status }: { status: CampaignStatus }) {
  const styles: Record<CampaignStatus, string> = {
    queued: "bg-slate-100 text-slate-700",
    processing: "bg-blue-50 text-blue-700",
    completed: "bg-emerald-50 text-emerald-700",
    partial: "bg-amber-50 text-amber-700",
    failed: "bg-rose-50 text-rose-700",
  };
  const labels: Record<CampaignStatus, string> = {
    queued: "En cola",
    processing: "En proceso",
    completed: "Enviada",
    partial: "Parcial",
    failed: "Fallida",
  };

  return (
    <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${styles[status]}`}>
      <span className={`h-1.5 w-1.5 rounded-full bg-current ${status === "processing" ? "animate-pulse" : ""}`} />
      {labels[status]}
    </span>
  );
}

export default function NotificationsPage() {
  const [organizationName, setOrganizationName] = useState("Fidara");
  const [programs, setPrograms] = useState<CampaignProgram[]>([]);
  const [programId, setProgramId] = useState("");
  const [loadingPrograms, setLoadingPrograms] = useState(false);
  const [programError, setProgramError] = useState("");
  const [locations, setLocations] = useState<CampaignLocation[]>([]);
  const [locationId, setLocationId] = useState("");
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [audience, setAudience] = useState<Audience>("all");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const [step, setStep] = useState<"configure" | "review">("configure");
  const [submitting, setSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState("");
  const [uncertainSubmission, setUncertainSubmission] = useState(false);
  const [monitoredCampaignId, setMonitoredCampaignId] = useState("");
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const submissionInFlight = useRef(false);

  const goToLogin = useCallback(() => {
    sessionStorage.removeItem("fidara_session");
    window.location.replace("/login");
  }, []);

  const loadData = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    else setRefreshing(true);

    try {
      const campaignResponse = await fetch("/api/notifications?page=1&pageSize=50", { cache: "no-store" });

      if (campaignResponse.status === 401) {
        goToLogin();
        return;
      }

      const campaignPayload = (await campaignResponse.json().catch(() => ({}))) as ApiEnvelope<Campaign[]>;

      if (!campaignResponse.ok) {
        throw new Error(campaignPayload.message ?? "No fue posible cargar las campañas.");
      }

      const nextCampaigns = Array.isArray(campaignPayload.data)
        ? campaignPayload.data.map(normalizeCampaign)
        : [];
      setCampaigns(nextCampaigns);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Ocurrió un error inesperado.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [goToLogin]);

  const loadPrograms = useCallback(async () => {
    setLoadingPrograms(true);
    setProgramError("");

    try {
      const response = await fetch("/api/programs", { cache: "no-store" });
      if (response.status === 401) {
        goToLogin();
        return;
      }

      const payload = (await response.json().catch(() => ({}))) as ApiEnvelope<CampaignProgram[]>;
      if (!response.ok || payload.success === false || !Array.isArray(payload.data)) {
        throw new Error(payload.message ?? "No fue posible cargar los programas.");
      }

      const validPrograms = payload.data.filter(
        (program) => GUID_PATTERN.test(program.id) && Boolean(program.name?.trim()),
      );
      const eligiblePrograms = validPrograms.filter((program) => program.isActive !== false);
      setPrograms(validPrograms);
      setProgramId((current) => eligiblePrograms.some((program) => program.id === current) ? current : "");
    } catch (caught) {
      setProgramError(caught instanceof Error ? caught.message : "No fue posible cargar los programas.");
    } finally {
      setLoadingPrograms(false);
    }
  }, [goToLogin]);

  useEffect(() => {
    const rawSession = sessionStorage.getItem("fidara_session");
    if (rawSession) {
      try {
        const session = JSON.parse(rawSession) as { organizationName?: string };
        // eslint-disable-next-line react-hooks/set-state-in-effect -- Sincroniza el nombre persistido al hidratar el cliente.
        if (session.organizationName?.trim()) setOrganizationName(session.organizationName.trim());
      } catch {
        // La API sigue siendo la fuente de datos de la página.
      }
    }
    void Promise.all([loadData(true), loadPrograms()]);
  }, [loadData, loadPrograms]);

  const hasActiveCampaign = campaigns.some(
    (campaign) => campaign.status === "queued" || campaign.status === "processing",
  );

  useEffect(() => {
    if (!hasActiveCampaign || monitoredCampaignId) return;
    const interval = window.setInterval(() => void loadData(false), 4000);
    return () => window.clearInterval(interval);
  }, [hasActiveCampaign, loadData, monitoredCampaignId]);

  async function loadLocations() {
    setLoadingLocations(true);
    setLocationError("");

    try {
      const response = await fetch("/api/locations?activeOnly=true", { cache: "no-store" });
      if (response.status === 401) {
        goToLogin();
        return;
      }

      const payload = (await response.json().catch(() => ({}))) as ApiEnvelope<CampaignLocation[]>;
      if (!response.ok || payload.success === false || !Array.isArray(payload.data)) {
        throw new Error(payload.message ?? "No fue posible cargar las sucursales.");
      }

      const activeLocations = payload.data.filter(
        (location) =>
          location.isActive !== false &&
          GUID_PATTERN.test(location.id) &&
          Boolean(location.name?.trim()),
      );
      setLocations(activeLocations);
      setLocationId((current) => activeLocations.some((location) => location.id === current) ? current : "");
    } catch (caught) {
      setLocationError(caught instanceof Error ? caught.message : "No fue posible cargar las sucursales.");
    } finally {
      setLoadingLocations(false);
    }
  }

  function handleComposerOpen(open: boolean) {
    if (!open && submitting) return;
    setComposerOpen(open);
    if (open) {
      setStep("configure");
      setProgramId("");
      setAudience("all");
      setLocationId("");
      setTitle("");
      setMessage("");
      setSubmissionError("");
      setUncertainSubmission(false);
      setIdempotencyKey(crypto.randomUUID());
      void Promise.all([loadPrograms(), loadLocations()]);
    }
  }

  useEffect(() => {
    if (composerOpen) stepHeading.current?.focus();
  }, [composerOpen, step]);

  const selectedProgram = programs.find((program) => program.id === programId);
  const eligiblePrograms = useMemo(
    () => programs.filter((program) => program.isActive !== false),
    [programs],
  );
  const programOptions = useMemo<MarketingSelectOption[]>(() => {
    const duplicateNames = eligiblePrograms.reduce<Map<string, number>>((counts, program) => {
      const key = program.name.trim().toLocaleLowerCase("es-MX");
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return counts;
    }, new Map());
    return eligiblePrograms.map((program) => {
      const duplicate = (duplicateNames.get(program.name.trim().toLocaleLowerCase("es-MX")) ?? 0) > 1;
      return {
        value: program.id,
        label: program.name,
        meta: `${programTypeLabel(program.programType)}${duplicate ? ` · ${program.id.slice(0, 8)}` : ""}`,
      };
    });
  }, [eligiblePrograms]);
  const locationOptions = useMemo<MarketingSelectOption[]>(
    () => locations.map((location) => ({
      value: location.id,
      label: location.name,
      meta: typeof location.availableRecipientCount === "number"
        ? `${location.availableRecipientCount.toLocaleString("es-MX")} destinatarios`
        : undefined,
    })),
    [locations],
  );
  const selectedLocation = locations.find((location) => location.id === locationId);
  const availableRecipients = audience === "all"
    ? selectedProgram?.availableRecipientCount ?? selectedProgram?.installedCards
    : selectedLocation?.availableRecipientCount;
  const canReview = Boolean(
    selectedProgram &&
    title.trim() &&
    message.trim() &&
    !loadingPrograms &&
    !programError &&
    (audience === "all" || (selectedLocation && !loadingLocations && !locationError)),
  );

  async function monitorCampaign(campaignId: string, toastId: string | number) {
    setMonitoredCampaignId(campaignId);
    let lastError = "";

    try {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, attempt === 0 ? 1500 : 2000));

        try {
          const response = await fetch(`/api/notifications/${campaignId}`, { cache: "no-store" });
          const payload = (await response.json().catch(() => ({}))) as ApiEnvelope<Campaign>;
          if (!response.ok || payload.success === false || !payload.data) {
            throw new Error(payload.message ?? "No fue posible consultar el estado de la campaña.");
          }

          const campaign = normalizeCampaign(payload.data);
          const omissions = campaign.skippedCount + campaign.noWalletCount;
          const counts = `${campaign.deliveryCount.toLocaleString("es-MX")} entregas · ${omissions.toLocaleString("es-MX")} omisiones`;

          if (campaign.status === "completed") {
            toast.success("Campaña enviada correctamente", { id: toastId, description: counts });
            await loadData(false);
            return;
          }
          if (campaign.status === "partial") {
            toast.warning("Campaña procesada parcialmente", { id: toastId, description: counts });
            await loadData(false);
            return;
          }
          if (campaign.status === "failed") {
            const failure = campaign.deliveries?.find((delivery) => delivery.errorMessage)?.errorMessage
              ?? "La campaña terminó con errores.";
            toast.error("La campaña no pudo enviarse", {
              id: toastId,
              description: failure,
              action: { label: "Reintentar consulta", onClick: () => void monitorCampaign(campaignId, toastId) },
            });
            await loadData(false);
            return;
          }

          toast.info(campaign.status === "processing" ? "Campaña procesándose" : "Campaña en cola", {
            id: toastId,
            description: "El servidor continúa procesando el envío.",
            duration: 12000,
          });
          lastError = "";
        } catch (caught) {
          lastError = caught instanceof Error ? caught.message : "No fue posible consultar el estado de la campaña.";
        }
      }

      if (lastError) {
        toast.error("No se pudo consultar la campaña", {
          id: toastId,
          description: lastError,
          action: { label: "Reintentar consulta", onClick: () => void monitorCampaign(campaignId, toastId) },
        });
      } else {
        toast.info("La campaña sigue procesándose", {
          id: toastId,
          description: "Puedes consultar el resultado en el listado de campañas.",
        });
      }
    } finally {
      setMonitoredCampaignId((current) => current === campaignId ? "" : current);
    }
  }

  async function submitCampaign() {
    if (!canReview || !idempotencyKey || submissionInFlight.current) return;

    const campaignRequest: CreateNotificationCampaignRequest = {
      programId,
      idempotencyKey,
      audience,
      locationId: audience === "location" ? locationId : null,
      title: title.trim(),
      message: message.trim(),
    };

    submissionInFlight.current = true;
    setSubmitting(true);
    setSubmissionError("");

    try {
      const response = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(campaignRequest),
      });
      const payload = (await response.json().catch(() => ({}))) as ApiEnvelope<CreateCampaignResult>;

      if (response.status === 401) {
        goToLogin();
        return;
      }
      if (!response.ok || payload.success === false) {
        const uncertain =
          (response.status === 408 || response.status === 429 || response.status >= 500);
        setUncertainSubmission(uncertain);
        throw new Error(
          uncertain
            ? `${payload.message ?? "No fue posible confirmar el resultado."} No se reenviará automáticamente; puedes reintentar con la misma clave.`
            : payload.message ?? "No fue posible crear la campaña.",
        );
      }

      const result = payload.data;
      if (!result || !["queued", "processing", "completed", "partial", "failed"].includes(result.status)) {
        setUncertainSubmission(true);
        throw new Error("El servidor aceptó la solicitud, pero no informó el estado de la campaña.");
      }
      if (result.status === "failed") {
        throw new Error(payload.message ?? "La campaña no pudo procesarse.");
      }

      setComposerOpen(false);
      if (result.status === "completed") {
        toast.success("Campaña enviada correctamente", { description: payload.message });
      } else if (result.status === "partial") {
        toast.warning("Campaña procesada parcialmente", { description: payload.message });
      } else if (result.deliveryCount === 0) {
        toast.warning("Campaña creada sin destinatarios disponibles", { description: payload.message });
      } else {
        const toastId = toast.info(result.replayed ? "Campaña recuperada" : "Campaña en cola", {
          description: payload.message ?? "El servidor confirmó la campaña y continuará el envío.",
          duration: 12000,
        });
        void monitorCampaign(result.id, toastId);
      }
      await loadData(false);
    } catch (caught) {
      if (!(caught instanceof Error) || caught instanceof TypeError) {
        setUncertainSubmission(true);
        const message = "No se pudo confirmar el resultado. No se reenviará automáticamente; puedes reintentar con la misma clave.";
        setSubmissionError(message);
        toast.error("No se pudo confirmar la campaña", { description: message });
      } else {
        setSubmissionError(caught.message);
        toast.error("No se pudo enviar la campaña", { description: caught.message });
      }
    } finally {
      submissionInFlight.current = false;
      setSubmitting(false);
    }
  }

  const metrics = useMemo(() => {
    const sent = campaigns.reduce((total, campaign) => total + campaign.sentCount, 0);
    const failed = campaigns.reduce((total, campaign) => total + campaign.failedCount, 0);
    const attempted = sent + failed;
    return {
      total: campaigns.length,
      sent,
      rate: attempted > 0 ? ((sent / attempted) * 100).toFixed(1) : "0.0",
    };
  }, [campaigns]);

  return (
    <Dialog.Root open={composerOpen} onOpenChange={handleComposerOpen}>
      <div className={pageStyles.page}>
        <header className={pageStyles.heading}>
          <div>
            <h1 style={{ fontSize: "clamp(30px, 3vw, 34px)" }}>Marketing y notificaciones</h1>
          </div>
          <div className={pageStyles.headingActions}>
            <Dialog.Trigger className={pageStyles.primaryButton + " focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D48]"}>
              <Plus size={18} />
              Nueva campaña
            </Dialog.Trigger>
          </div>
        </header>

        {error && (
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
            <span className="flex min-w-0 items-start gap-2 [overflow-wrap:anywhere]">
              <AlertTriangle className="mt-0.5 shrink-0" size={17} />
              {error}
            </span>
            <button type="button" onClick={() => void loadData(true)} className="font-extrabold">
              Reintentar
            </button>
          </div>
        )}

        <Tabs.Root defaultValue="campaigns" className="-mt-1 min-w-0">
          <SegmentedTabs
            label="Secciones de marketing"
            options={[
              { value: "campaigns", label: "Campañas" },
              { value: "automations", label: "Automatizaciones" },
            ]}
          />

          <Tabs.Panel value="campaigns">
            <CampaignHistory
              heading="Campañas"
              campaigns={campaigns}
              programs={programs}
              loading={loading}
              hasActiveCampaign={hasActiveCampaign}
              total={metrics.total}
            />
          </Tabs.Panel>

          <Tabs.Panel value="automations" keepMounted>
            <div className="grid gap-4">
              <BirthdayAutomationPanel
                programs={eligiblePrograms.filter((program) => program.programType !== 5)}
                loadingPrograms={loadingPrograms}
                programError={programError}
              />
              <MembershipExpirationPanel
                programs={eligiblePrograms.filter((program) => program.programType === 6)}
                loadingPrograms={loadingPrograms}
                programError={programError}
              />
              <GeoPushPanel />
            </div>
          </Tabs.Panel>

        </Tabs.Root>
      </div>

      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[200] bg-[#111827]/60 backdrop-blur-sm transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="@container fixed top-1/2 left-1/2 z-[201] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-5xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-[24px] border border-[#E5E7EB] bg-white text-[#111827] shadow-[0_24px_60px_rgba(17,24,39,0.22)] outline-none transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0">
          <div className="flex items-center gap-4 border-b border-[#E5E7EB] p-5 sm:px-6">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-rose-50 text-[#E11D48]">
              <Megaphone size={22} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <Dialog.Title ref={stepHeading} tabIndex={-1} className="text-[22px] font-black tracking-[-0.025em] outline-none">
                {step === "configure" ? "Configurar campaña" : "Revisar campaña"}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-[13px] text-[#6B7280]">
                {step === "configure" ? "Paso 1 de 2 · Programa y mensaje" : "Paso 2 de 2 · Vista previa y alcance"}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Cerrar"
              disabled={submitting}
              className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#F3F4F6] text-[#6B7280] hover:text-[#111827] focus-visible:outline-2 focus-visible:outline-[#E11D48]"
            >
              <X size={18} />
            </Dialog.Close>
          </div>

          <div className="grid items-stretch gap-6 p-5 sm:p-6 @min-[48rem]:grid-cols-[minmax(0,1.05fr)_minmax(300px,.95fr)]">
            <div className="min-w-0 space-y-5">
              {step === "configure" ? (
                <>
                  <div>
                    <span className="mb-2 block text-xs font-extrabold">Programa</span>
                    <MarketingSelect
                      value={programId}
                      onValueChange={setProgramId}
                      options={programOptions}
                      placeholder={loadingPrograms ? "Cargando programas…" : eligiblePrograms.length ? "Selecciona un programa" : "Sin programas disponibles"}
                      ariaLabel="Programa de la campaña"
                      searchable
                      searchPlaceholder="Buscar programa"
                      disabled={loadingPrograms || Boolean(programError) || eligiblePrograms.length === 0}
                    />
                  </div>
                  {programError && (
                    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-50 p-3 text-xs text-[#881337] [overflow-wrap:anywhere]">
                      <span>{programError}</span>
                      <button type="button" onClick={() => void loadPrograms()} className="font-extrabold underline">
                        Reintentar
                      </button>
                    </div>
                  )}

                  <fieldset>
                    <legend className="mb-2 text-xs font-extrabold">Audiencia</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {([
                        { value: "all", label: "Todos", description: "Todas las tarjetas del programa" },
                        { value: "location", label: "Por sucursal", description: "Solo una sucursal del programa" },
                      ] as const).map((option) => (
                        <label key={option.value} className="flex cursor-pointer gap-3 rounded-xl border border-[#E5E7EB] p-3 has-checked:border-[#E11D48] has-checked:bg-rose-50">
                          <input
                            type="radio"
                            name="campaign-audience"
                            value={option.value}
                            checked={audience === option.value}
                            onChange={() => setAudience(option.value)}
                            className="mt-0.5 accent-[#E11D48]"
                          />
                          <span>
                            <strong className="block text-sm">{option.label}</strong>
                            <small className="text-[#6B7280]">{option.description}</small>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {audience === "location" && (
                    <div>
                      <span className="mb-2 block text-xs font-extrabold">Sucursal</span>
                      <MarketingSelect
                        value={locationId}
                        onValueChange={setLocationId}
                        options={locationOptions}
                        placeholder={loadingLocations ? "Cargando sucursales…" : locations.length ? "Selecciona una sucursal" : "Sin sucursales disponibles"}
                        ariaLabel="Sucursal de la audiencia"
                        searchable={locations.length > 6}
                        searchPlaceholder="Buscar sucursal"
                        disabled={loadingLocations || Boolean(locationError) || locations.length === 0}
                      />
                    </div>
                  )}
                  {audience === "location" && locationError && (
                    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-50 p-3 text-xs text-[#881337] [overflow-wrap:anywhere]">
                      <span>{locationError}</span>
                      <button type="button" onClick={() => void loadLocations()} className="font-extrabold underline">
                        Reintentar
                      </button>
                    </div>
                  )}

                  <label className="block">
                    <span className="mb-2 flex justify-between gap-2 text-xs font-extrabold">
                      Título <small className="font-bold text-[#6B7280]">{title.length}/80</small>
                    </span>
                    <input
                      maxLength={80}
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder="Ej. Doble sello este viernes"
                      className={"h-11 " + campaignField}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-2 flex justify-between gap-2 text-xs font-extrabold">
                      Mensaje <small className="font-bold text-[#6B7280]">{message.length}/300</small>
                    </span>
                    <textarea
                      maxLength={300}
                      rows={3}
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      placeholder="Escribe un mensaje breve y claro."
                      className={"resize-y py-2.5 leading-6 " + campaignField}
                    />
                  </label>
                </>
              ) : (
                <dl className="grid gap-3 rounded-xl border border-[#E5E7EB] p-3 text-sm [overflow-wrap:anywhere] sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-bold text-[#6B7280]">Programa</dt>
                    <dd className="mt-1 font-extrabold">{selectedProgram?.name}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-bold text-[#6B7280]">Audiencia</dt>
                    <dd className="mt-1 font-extrabold">{audience === "all" ? "Todos" : selectedLocation?.name}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-bold text-[#6B7280]">Destinatarios disponibles</dt>
                    <dd className="mt-1 font-extrabold">
                      {typeof availableRecipients === "number"
                        ? availableRecipients.toLocaleString("es-MX")
                        : "No informado por la API"}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-bold text-[#6B7280]">Título</dt>
                    <dd className="mt-1 font-extrabold">{title.trim()}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-bold text-[#6B7280]">Mensaje</dt>
                    <dd className="mt-1 whitespace-pre-wrap">{message.trim()}</dd>
                  </div>
                </dl>
              )}

              {step === "configure" ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm leading-5 text-emerald-950">
                  <h2 className="font-extrabold">Segmentación por programa</h2>
                  <p className="mt-1">La campaña se enviará únicamente a la audiencia del programa seleccionado.</p>
                </div>
              ) : (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm leading-5 text-rose-950">
                  <h2 className="flex items-center gap-2 font-extrabold"><Send size={15} aria-hidden="true" /> Envío inmediato</h2>
                  <p className="mt-1">Al confirmar, la campaña quedará en cola para enviarse inmediatamente a la audiencia indicada.</p>
                </div>
              )}
              {submissionError && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
                  {submissionError}
                </div>
              )}
            </div>

            <CampaignPreview
              organizationName={selectedProgram?.name ?? organizationName}
              logoUrl={selectedProgram?.cardLogoUrl ?? selectedProgram?.logoUrl}
              title={title}
              message={message}
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E5E7EB] p-5 sm:px-6">
            {step === "configure" ? (
              <button
                type="button"
                disabled={!canReview}
                onClick={() => setStep("review")}
                className={campaignPrimaryAction}
              >
                Revisar campaña
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={uncertainSubmission || submitting}
                  onClick={() => setStep("configure")}
                  className="min-h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-5 text-sm font-extrabold hover:bg-[#F3F4F6] focus-visible:outline-2 focus-visible:outline-[#E11D48] sm:w-auto"
                >
                  Volver a configurar
                </button>
                <button
                  type="button"
                  disabled={!canReview || submitting}
                  onClick={() => void submitCampaign()}
                  className={campaignPrimaryAction}
                >
                  {submitting ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <Send size={17} aria-hidden="true" />}
                  {uncertainSubmission ? "Reintentar con la misma clave" : "Enviar campaña ahora"}
                </button>
              </>
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const campaignField =
  "w-full min-w-0 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm font-semibold text-[#111827] outline-none transition placeholder:font-normal placeholder:text-[#6B7280] focus:border-[#E11D48] focus:ring-4 focus:ring-rose-100";

const campaignPrimaryAction =
  "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-5 text-sm font-extrabold text-white transition-colors enabled:hover:bg-[#BE123C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D48] disabled:cursor-not-allowed disabled:bg-[#FBCDD8] disabled:text-[#881337] sm:w-auto";

const apiUrl = process.env.NEXT_PUBLIC_FIDARA_API_URL ?? "https://api.fidara.mx";

function CampaignPreview({
  organizationName,
  logoUrl,
  title,
  message,
}: {
  organizationName: string;
  logoUrl?: string | null;
  title: string;
  message: string;
}) {
  const [failedLogo, setFailedLogo] = useState<string>();
  const logo = logoUrl && (/^https?:\/\//i.test(logoUrl) ? logoUrl : apiUrl.replace(/\/$/, "") + "/" + logoUrl.replace(/^\/+/, ""));

  return (
    <aside className="h-full min-h-[340px] min-w-0 rounded-2xl bg-[#111827] p-5 text-white">
      <h2 className="text-lg font-black">Vista previa en iOS</h2>
      <p className="mt-1 text-[13px] text-white/70">Así verá el cliente la notificación en su pantalla bloqueada.</p>
      <div className="mt-6 rounded-[22px] border border-white/60 bg-white p-4 text-[#111827]">
        <div className="flex items-center gap-2">
          <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-rose-50 text-[#E11D48]">
            {logo && logo !== failedLogo ? (
              // eslint-disable-next-line @next/next/no-img-element -- El logo puede venir de la URL pública configurada por Fidara.
              <img src={logo} alt="" className="size-full object-contain" onError={() => setFailedLogo(logo)} />
            ) : (
              <Bell size={16} aria-hidden="true" />
            )}
          </span>
          <span className="min-w-0 flex-1 text-[13px] font-semibold [overflow-wrap:anywhere]">{organizationName}</span>
          <small className="shrink-0 text-xs text-[#6B7280]">ahora</small>
        </div>
        <p className="mt-3 text-[15px] font-black [overflow-wrap:anywhere]">{title.trim() || "Título de la notificación"}</p>
        <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#4B5563] [overflow-wrap:anywhere]">
          {message.trim() || "Tu mensaje aparecerá aquí mientras lo escribes."}
        </p>
      </div>
    </aside>
  );
}

function CampaignHistory({
  heading,
  campaigns,
  programs,
  loading,
  hasActiveCampaign,
  total,
}: {
  heading: string;
  campaigns: Campaign[];
  programs: CampaignProgram[];
  loading: boolean;
  hasActiveCampaign: boolean;
  total: number;
}) {
  return (
    <section className="@container min-w-0 rounded-[22px] border border-[#E5E7EB] bg-white">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4 sm:px-6 sm:py-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-black tracking-[-0.02em]">{heading}</h2>
            <span className="rounded-full bg-[#F3F4F6] px-2.5 py-1 text-xs font-bold text-[#6B7280]">
              {total.toLocaleString("es-MX")} {total === 1 ? "campaña" : "campañas"}
            </span>
          </div>
          <p className="mt-1 text-[13px] text-[#6B7280]">
            Contenido, audiencia, estado y resultados de todos tus envíos.
          </p>
        </div>
        {hasActiveCampaign && (
          <span className="inline-flex items-center gap-2 text-xs font-bold text-blue-700">
            <LoaderCircle size={15} className="animate-spin" /> Actualizando
          </span>
        )}
      </header>

      {loading ? (
        <div role="status" className="grid min-h-36 place-items-center">
          <span className="sr-only">Cargando campañas</span>
          <LoaderCircle className="animate-spin text-[#E11D48]" size={28} />
        </div>
      ) : campaigns.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <Megaphone className="mx-auto text-[#9CA3AF]" size={28} aria-hidden="true" />
          <h3 className="mt-3 text-sm font-extrabold">Todavía no hay campañas</h3>
          <p className="mt-1 text-xs text-[#6B7280]">La primera campaña aparecerá aquí cuando la envíes.</p>
        </div>
      ) : (
        <ul className="divide-y divide-[#E5E7EB]">
          {campaigns.map((campaign) => {
            const program = campaign.programId
              ? programs.find((item) => item.id === campaign.programId)
              : undefined;
            const programName = campaign.programName?.trim() || program?.name;
            const programType = campaign.programType ?? program?.programType;

            const audienceLabel = campaign.audience === "all"
              ? "Todos los clientes"
              : campaign.locationName || "Sucursal";
            const omitted = campaign.skippedCount + campaign.noWalletCount;

            return (
              <li key={campaign.id} className="grid min-w-0 gap-4 px-5 py-5 transition-colors hover:bg-[#FFFBFC] sm:px-6 @min-[42rem]:grid-cols-2 @min-[58rem]:grid-cols-[minmax(0,1.5fr)_minmax(0,.9fr)_minmax(130px,.6fr)_minmax(0,.8fr)] @min-[58rem]:items-center">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <strong className="block text-[15px] font-black leading-5">{campaign.title}</strong>
                  <p className="mt-1 line-clamp-2 text-[13px] leading-5 text-[#6B7280]">{campaign.message}</p>
                  <p className="mt-2 text-xs font-extrabold text-[#4B5563]">
                    {programName ?? "Programa no identificado"}{programName && ` · ${programTypeLabel(programType)}`}
                  </p>
                  <time dateTime={campaign.createdAt} className="mt-1 block text-xs text-[#6B7280]">
                    {formatDateTime(campaign.createdAt)}
                  </time>
                </div>
                <div className="min-w-0">
                  <span className="mb-1.5 block text-xs font-semibold text-[#6B7280]">Audiencia</span>
                  <div className="flex min-w-0 items-start gap-2 text-[13px] font-extrabold text-[#111827]">
                    {campaign.audience === "all" ? <Users size={15} className="shrink-0 text-[#E11D48]" /> : <MapPin size={15} className="shrink-0 text-[#E11D48]" />}
                    <span className="[overflow-wrap:anywhere]">{audienceLabel}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#6B7280]">{campaign.audienceCount.toLocaleString("es-MX")} destinatarios</p>
                </div>
                <div>
                  <span className="mb-2 block text-xs font-semibold text-[#6B7280]">Estado</span>
                  <StatusBadge status={campaign.status} />
                </div>
                <div>
                  <span className="mb-1 block text-xs font-semibold text-[#6B7280]">Entregas</span>
                  <strong className="block text-2xl font-black tracking-[-0.03em] text-emerald-700">{campaign.sentCount}</strong>
                  <p className="mt-0.5 text-xs text-[#6B7280]">{omitted} omitidas{campaign.failedCount > 0 ? ` · ${campaign.failedCount} fallidas` : ""}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
