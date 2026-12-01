"use client";

import { useMemo, useRef, useState } from "react";
import { AlertTriangle, CalendarClock, ChevronLeft, ChevronRight, Clock3, LoaderCircle, Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { formatDateOnly, formatDateTime } from "@/components/lib/date-time";
import { MarketingSelect, type MarketingSelectOption } from "@/components/marketing/marketing-select";
import { FidaraConfirmDialog } from "@/components/ui/fidara-confirm-dialog";
import type { BirthdayHistoryStatus, MembershipExpirationConfig, MembershipExpirationHistoryItem, MembershipExpirationHistoryResponse, MembershipExpirationLeadDays, SaveMembershipExpirationRequest } from "@/lib/notifications";

type Program = { id: string; name: string; programType?: number };
type Props = { programs: Program[]; loadingPrograms?: boolean; programError?: string };
type ApiError = { message?: string };
const LEAD_OPTIONS: { value: MembershipExpirationLeadDays; label: string; description: string }[] = [
  { value: 7, label: "7 días antes", description: "Recuerda la renovación con una semana de anticipación." },
  { value: 3, label: "3 días antes", description: "Envía el recordatorio tres días antes del vencimiento." },
  { value: 1, label: "1 día antes", description: "Avisa un día antes de que termine la membresía." },
];
const isLeadDays = (value: unknown): value is MembershipExpirationLeadDays => value === 7 || value === 3 || value === 1;

function parseConfig(value: unknown): MembershipExpirationConfig | null {
  if (!value || typeof value !== "object") return null;
  const envelope = value as Record<string, unknown>;
  if (envelope.success !== true || !envelope.data || typeof envelope.data !== "object") return null;
  const item = envelope.data as Record<string, unknown>;
  if (typeof item.id !== "string" || typeof item.programId !== "string" || typeof item.isActive !== "boolean" || !isLeadDays(item.daysBeforeExpiration) || typeof item.title !== "string" || typeof item.message !== "string" || typeof item.updatedAtUtc !== "string") return null;
  return item as MembershipExpirationConfig;
}

function parseHistory(value: unknown): MembershipExpirationHistoryResponse | null {
  if (!value || typeof value !== "object") return null;
  const result = value as Record<string, unknown>;
  const pagination = result.pagination as Record<string, unknown> | undefined;
  const numberFields = ["audienceCount", "deliveryCount", "noWalletCount", "sentCount", "failedCount", "skippedCount"];
  const valid = result.success === true && Array.isArray(result.data) && result.data.every((raw) => {
    if (!raw || typeof raw !== "object") return false;
    const item = raw as Record<string, unknown>;
    return ["id", "automationId", "scheduledLocalDate", "expirationLocalDate", "status", "createdAt"].every((key) => typeof item[key] === "string") && numberFields.every((key) => typeof item[key] === "number" && Number.isFinite(item[key])) && (item.completedAt === null || typeof item.completedAt === "string");
  });
  if (!valid || !pagination || !["page", "pageSize", "total", "totalPages"].every((key) => typeof pagination[key] === "number" && Number.isFinite(pagination[key]))) return null;
  return { items: result.data as MembershipExpirationHistoryItem[], pagination: pagination as MembershipExpirationHistoryResponse["pagination"] };
}

function parseStatus(value: unknown, programId: string) {
  if (!value || typeof value !== "object") return null;
  const envelope = value as Record<string, unknown>;
  if (envelope.success !== true || !envelope.data || typeof envelope.data !== "object") return null;
  const data = envelope.data as Record<string, unknown>;
  return data.programId === programId && typeof data.isActive === "boolean" ? { isActive: data.isActive } : null;
}

async function errorMessage(response: Response, fallback: string) {
  const payload = (await response.json().catch(() => ({}))) as ApiError;
  return payload.message ?? fallback;
}

function Status({ value }: { value: BirthdayHistoryStatus }) {
  const labels: Record<BirthdayHistoryStatus, string> = { queued: "En cola", processing: "Procesando", completed: "Completado", partial: "Parcial", failed: "Fallido", unknown: "Sin identificar" };
  const color = value === "completed" ? "bg-emerald-50 text-emerald-700" : value === "failed" ? "bg-rose-50 text-rose-700" : value === "partial" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-700";
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${color}`}>{labels[value] ?? labels.unknown}</span>;
}

export function MembershipExpirationPanel({ programs, loadingPrograms = false, programError = "" }: Props) {
  const [programId, setProgramId] = useState("");
  const [config, setConfig] = useState<MembershipExpirationConfig | null>(null);
  const [days, setDays] = useState<MembershipExpirationLeadDays>(7);
  const [title, setTitle] = useState(""); const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false); const [saving, setSaving] = useState(false); const [statusBusy, setStatusBusy] = useState(false);
  const [error, setError] = useState(""); const [confirmOpen, setConfirmOpen] = useState(false);
  const [history, setHistory] = useState<MembershipExpirationHistoryItem[]>([]); const [historyPage, setHistoryPage] = useState(1); const [historyPages, setHistoryPages] = useState(0); const [historyTotal, setHistoryTotal] = useState(0); const [historyLoading, setHistoryLoading] = useState(false); const [historyError, setHistoryError] = useState("");
  const version = useRef(0); const saveLock = useRef(false);
  const options = useMemo<MarketingSelectOption[]>(() => programs.map((program) => ({ value: program.id, label: program.name, meta: "Suscripciones", searchText: "Suscripciones" })), [programs]);
  const selected = programs.find((program) => program.id === programId);
  const busy = loading || saving || statusBusy;
  const valid = title.trim().length > 0 && title.trim().length <= 80 && message.trim().length > 0 && message.trim().length <= 300;

  async function loadHistory(id: string, page: number, requestVersion = version.current) {
    setHistoryLoading(true); setHistoryError("");
    try {
      const response = await fetch(`/api/notifications/membership-expiration/${id}/history?page=${page}&pageSize=20`, { cache: "no-store" });
      if (requestVersion !== version.current) return;
      if (!response.ok) throw new Error(await errorMessage(response, "No fue posible consultar el historial."));
      const parsed = parseHistory(await response.json()); if (!parsed) throw new Error("El historial recibido no cumple el contrato esperado.");
      setHistory(parsed.items); setHistoryPage(parsed.pagination.page); setHistoryPages(parsed.pagination.totalPages); setHistoryTotal(parsed.pagination.total);
    } catch (caught) {
      if (requestVersion === version.current) { const text = caught instanceof Error ? caught.message : "No fue posible consultar el historial."; setHistory([]); setHistoryError(text); toast.error("No se pudo cargar el historial", { description: text }); }
    } finally { if (requestVersion === version.current) setHistoryLoading(false); }
  }

  async function loadProgram(id: string) {
    const requestVersion = ++version.current;
    setLoading(true); setError(""); setConfig(null); setDays(7); setTitle(""); setMessage(""); setHistory([]); setHistoryPage(1);
    void loadHistory(id, 1, requestVersion);
    try {
      const response = await fetch(`/api/notifications/membership-expiration/${id}`, { cache: "no-store" });
      if (requestVersion !== version.current) return;
      if (response.status === 404) return;
      if (!response.ok) throw new Error(await errorMessage(response, "No fue posible consultar la configuración."));
      const parsed = parseConfig(await response.json()); if (!parsed) throw new Error("La configuración recibida no cumple el contrato esperado.");
      setConfig(parsed); setDays(parsed.daysBeforeExpiration); setTitle(parsed.title); setMessage(parsed.message);
    } catch (caught) {
      if (requestVersion === version.current) { const text = caught instanceof Error ? caught.message : "No fue posible consultar la configuración."; setError(text); toast.error("No se pudo cargar la configuración", { description: text }); }
    } finally { if (requestVersion === version.current) setLoading(false); }
  }

  async function save() {
    if (!programId || !valid || error || saveLock.current) return;
    saveLock.current = true; setSaving(true);
    const body: SaveMembershipExpirationRequest = { daysBeforeExpiration: days, title: title.trim(), message: message.trim(), isActive: config?.isActive ?? false };
    try {
      const response = await fetch(`/api/notifications/membership-expiration/${programId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) throw new Error(await errorMessage(response, "No fue posible guardar la configuración."));
      const parsed = parseConfig(await response.json()); if (!parsed) throw new Error("La respuesta no cumple el contrato esperado.");
      setConfig(parsed); setDays(parsed.daysBeforeExpiration); setTitle(parsed.title); setMessage(parsed.message); toast.success("Recordatorio guardado"); await loadHistory(programId, historyPage);
    } catch (caught) { const text = caught instanceof Error ? caught.message : "No fue posible guardar la configuración."; setError(text); toast.error("No se pudo guardar el recordatorio", { description: text }); }
    finally { saveLock.current = false; setSaving(false); }
  }

  async function changeStatus(isActive: boolean) {
    if (!programId || !config || statusBusy) return;
    setStatusBusy(true); setError("");
    try {
      const response = await fetch(`/api/notifications/membership-expiration/${programId}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isActive }) });
      if (!response.ok) throw new Error(await errorMessage(response, `No fue posible ${isActive ? "activar" : "desactivar"} el recordatorio.`));
      const parsed = parseStatus(await response.json(), programId); if (!parsed) throw new Error("La respuesta de estado no cumple el contrato esperado.");
      setConfig((current) => current ? { ...current, isActive: parsed.isActive } : current); toast.success(parsed.isActive ? "Recordatorio activado" : "Recordatorio desactivado"); setConfirmOpen(false); await loadHistory(programId, historyPage);
    } catch (caught) { const text = caught instanceof Error ? caught.message : "No fue posible cambiar el estado."; setError(text); toast.error("No se pudo cambiar el estado", { description: text }); }
    finally { setStatusBusy(false); }
  }

  return <section className="overflow-hidden rounded-[22px] border border-[#E5E7EB] bg-white text-[#111827]">
    <div className="flex flex-col gap-4 border-b border-[#E5E7EB] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"><div className="flex min-w-0 items-start gap-4"><span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-rose-50 text-[#E11D48]"><CalendarClock size={23} /></span><div><span className="text-[11px] font-extrabold text-[#E11D48]">AUTOMATIZACIÓN</span><h2 className="mt-1 text-xl font-black">Recordatorios de vencimiento</h2><p className="mt-1 text-[13px] text-[#6B7280]">Avisa antes de que finalice una membresía elegible.</p></div></div><div className="flex items-center gap-3 self-start sm:self-auto"><span className={`size-2.5 rounded-full ${config?.isActive ? "bg-emerald-500" : "bg-slate-300"}`} /><div><span className="block text-[11px] text-[#6B7280]">Estado real</span><strong className="text-sm">{!programId ? "Selecciona un programa" : loading ? "Consultando…" : config?.isActive ? "Activa" : config ? "Inactiva" : "Sin configurar"}</strong></div>{config && <button type="button" role="switch" aria-label="Estado de recordatorios de vencimiento" aria-checked={config.isActive} disabled={busy || Boolean(error)} onClick={() => config.isActive ? void changeStatus(false) : setConfirmOpen(true)} className={`relative h-7 w-12 rounded-full transition disabled:opacity-50 ${config.isActive ? "bg-[#00C853]" : "bg-slate-300"}`}><span className={`absolute top-1 size-5 rounded-full bg-white shadow transition ${config.isActive ? "left-6" : "left-1"}`} /></button>}</div></div>
    <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,.65fr)]"><div className="min-w-0 space-y-5">
      <div><label className="mb-2 block text-sm font-bold">Programa de suscripciones</label><MarketingSelect value={programId} options={options} placeholder={loadingPrograms ? "Cargando programas…" : programs.length ? "Selecciona un programa" : "Sin programas de suscripciones"} ariaLabel="Programa para recordatorios de vencimiento" searchable searchPlaceholder="Buscar programa…" disabled={loadingPrograms || Boolean(programError) || programs.length === 0 || busy} onValueChange={(id) => { setProgramId(id); void loadProgram(id); }} />{programError && <p className="mt-2 text-xs font-semibold text-rose-700">{programError}</p>}</div>
      {!programId ? <div className="rounded-2xl bg-[#F8FAFC] px-5 py-8 text-center text-sm text-[#6B7280]">Selecciona un programa para consultar o crear su configuración.</div> : loading ? <div className="flex items-center justify-center gap-2 py-10 text-sm text-[#6B7280]"><LoaderCircle className="size-5 animate-spin" />Consultando configuración…</div> : <>
        {error && <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><span className="flex gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{error}</span><button type="button" className="shrink-0 font-extrabold" onClick={() => void loadProgram(programId)}>Reintentar</button></div>}
        <fieldset disabled={busy || Boolean(error)} className="space-y-3"><legend className="mb-2 text-sm font-bold">Anticipación</legend>{LEAD_OPTIONS.map((option) => <label key={option.value} className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${days === option.value ? "border-[#E11D48] bg-rose-50/50" : "border-[#E5E7EB]"}`}><input type="radio" name="expiration-days" checked={days === option.value} onChange={() => setDays(option.value)} className="mt-1 accent-[#E11D48]" /><span><strong className="block text-sm">{option.label}</strong><span className="text-xs leading-5 text-[#6B7280]">{option.description}</span></span></label>)}</fieldset>
        <div><div className="mb-2 flex justify-between"><label htmlFor="expiration-title" className="text-sm font-bold">Título de notificación</label><span className="text-xs text-[#6B7280]">{title.length}/80</span></div><input id="expiration-title" value={title} maxLength={80} disabled={busy || Boolean(error)} onChange={(event) => setTitle(event.target.value)} className="min-h-11 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm outline-none focus:border-[#E11D48] focus:ring-4 focus:ring-rose-100 disabled:bg-slate-50" /></div>
        <div><div className="mb-2 flex justify-between"><label htmlFor="expiration-message" className="text-sm font-bold">Mensaje</label><span className="text-xs text-[#6B7280]">{message.length}/300</span></div><textarea id="expiration-message" value={message} maxLength={300} rows={5} disabled={busy || Boolean(error)} onChange={(event) => setMessage(event.target.value)} className="w-full resize-y rounded-xl border border-[#E5E7EB] p-3 text-sm leading-6 outline-none focus:border-[#E11D48] focus:ring-4 focus:ring-rose-100 disabled:bg-slate-50" /></div>
        <button type="button" disabled={!valid || busy || Boolean(error)} onClick={() => void save()} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-5 text-sm font-extrabold text-white hover:bg-[#BE123C] disabled:opacity-50 sm:w-auto">{saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}{saving ? "Guardando…" : "Guardar configuración"}</button>
      </>}</div>
      <aside className="min-w-0 space-y-5 lg:border-l lg:border-[#E5E7EB] lg:pl-6"><div><h3 className="text-sm font-extrabold">Vista previa</h3><div className="mt-3 rounded-[22px] bg-[#111827] p-5 text-white shadow-lg"><span className="text-[10px] font-bold uppercase tracking-[.16em] text-white/55">{selected?.name ?? "Tu programa"}</span><strong className="mt-5 block text-lg leading-6">{title.trim() || "Tu membresía está por vencer"}</strong><p className="mt-2 min-h-16 whitespace-pre-wrap text-sm leading-6 text-white/75">{message.trim() || "Tu mensaje se mostrará aquí mientras escribes."}</p><p className="mt-5 text-[10px] text-white/45">Se programa {days} {days === 1 ? "día" : "días"} antes. La visualización final depende de la Wallet.</p></div></div><div><h3 className="flex items-center gap-2 text-sm font-extrabold"><ShieldCheck className="size-4 text-[#E11D48]" />Reglas de envío</h3><ul className="mt-3 space-y-2 text-xs leading-5 text-[#6B7280]"><li>Solo membresías vigentes, no canceladas y con pago confirmado.</li><li>Requiere cliente activo, consentimiento de marketing y Wallet compatible.</li><li>No se recuerda un periodo con renovación futura confirmada que mantenga continuidad.</li><li>Las fechas se calculan con la zona horaria de la organización.</li></ul></div></aside>
    </div>
    <div className="border-t border-[#E5E7EB] p-5 sm:p-6"><div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="flex items-center gap-2 text-base font-black"><Clock3 className="size-4 text-[#E11D48]" />Historial de recordatorios</h3><p className="mt-1 text-xs text-[#6B7280]">{programId ? `${historyTotal.toLocaleString("es-MX")} ejecuciones registradas` : "Selecciona un programa para consultar sus envíos."}</p></div>{programId && !historyLoading && historyPages > 1 && <div className="flex items-center gap-2"><button type="button" aria-label="Página anterior" disabled={historyPage <= 1} onClick={() => void loadHistory(programId, historyPage - 1)} className="grid size-9 place-items-center rounded-lg border border-[#E5E7EB] disabled:opacity-40"><ChevronLeft size={16} /></button><span className="text-xs font-bold">{historyPage} de {historyPages}</span><button type="button" aria-label="Página siguiente" disabled={historyPage >= historyPages} onClick={() => void loadHistory(programId, historyPage + 1)} className="grid size-9 place-items-center rounded-lg border border-[#E5E7EB] disabled:opacity-40"><ChevronRight size={16} /></button></div>}</div>
      {historyLoading ? <div className="flex items-center justify-center gap-2 py-9 text-sm text-[#6B7280]"><LoaderCircle className="size-4 animate-spin" />Consultando historial…</div> : historyError ? <div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{historyError}</div> : history.length === 0 ? <p className="py-9 text-center text-sm text-[#6B7280]">{programId ? "Todavía no hay recordatorios registrados." : "Sin programa seleccionado."}</p> : <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[800px] text-left text-xs"><thead className="border-b border-[#E5E7EB] text-[#6B7280]"><tr><th className="pb-3">Programado</th><th className="pb-3">Vencimiento</th><th className="pb-3">Estado</th><th className="pb-3 text-right">Audiencia</th><th className="pb-3 text-right">Entregas</th><th className="pb-3 text-right">Omitidos</th><th className="pb-3 text-right">Fallidos</th><th className="pb-3 pl-4">Creado</th></tr></thead><tbody>{history.map((item) => <tr key={item.id} className="border-b border-[#F1F5F9] last:border-0"><td className="py-3 font-semibold">{formatDateOnly(item.scheduledLocalDate)}</td><td className="py-3">{formatDateOnly(item.expirationLocalDate)}</td><td className="py-3"><Status value={item.status} /></td><td className="py-3 text-right">{item.audienceCount.toLocaleString("es-MX")}</td><td className="py-3 text-right font-bold text-emerald-700">{item.deliveryCount.toLocaleString("es-MX")}</td><td className="py-3 text-right">{item.skippedCount.toLocaleString("es-MX")}</td><td className="py-3 text-right">{item.failedCount.toLocaleString("es-MX")}</td><td className="py-3 pl-4 text-[#6B7280]">{formatDateTime(item.createdAt)}</td></tr>)}</tbody></table></div>}
    </div>
    <FidaraConfirmDialog open={confirmOpen} onOpenChange={setConfirmOpen} icon={<CalendarClock size={22} />} title="Activar recordatorios de vencimiento" description={<>Se activarán para <strong>{selected?.name}</strong>. El servidor determinará membresías elegibles y fechas de envío.</>} confirmLabel="Activar recordatorios" busyLabel="Activando…" busy={statusBusy} confirmDisabled={!config || config.isActive} onConfirm={() => void changeStatus(true)} />
  </section>;
}
