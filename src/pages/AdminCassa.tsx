import { useState, useEffect, useMemo, useRef } from "react";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from "firebase/auth";
import { auth } from "../lib/firebase";
import { upcomingSessions, resolveService, dateKey, minWindowNow, sessionsBetween, formatServiceKey, isPastServiceKey, compareServiceKeys, SERVICE_LABELS, type UpcomingSession } from "../lib/schedule";
import { CAP, totalWindows, windowStartMin, windowEndMin, planFirst, fmt, type Service } from "../lib/dispatch";
import { subscribeOrders, subscribeLedger, subscribeHoldsConfirmed, setStatus, submitBooking, contaOrdiniOnline, trovaOrdineOnline, esisteOrdine, TRAGUARDO_ORDINI_ONLINE, type Order, type OrderStatus, type PayMethod, type Tender } from "../lib/orders";
import { subscribeMenu, saveItem, setActive, removeItem, saveMenuOrder } from "../lib/menuStore";
import { planMenuMove, canMoveTo } from "../lib/menuOrder";
import { fetchOrdersRange, fetchPrimoGiorno, buildRows, summarize, downloadCSV, downloadXLSX } from "../lib/export";
import { computeAnalytics, computeSpecialStats, prevPeriod, addDays, localISODate, type Analytics, type SpecialStat, type DayPoint, type WeekPoint, raggruppaSettimane } from "../lib/analytics";
import { type UpgradeId, euro, isPanino, hasFormats, availableFormats, baseFormat, basePattyOf, resolveFormat, formatSurcharge, occupiesGriddle, FORMATS, ingredientsOf, menuDrinkSurcharge, griddlePatty, cartLineOf, cartPrice, cartItemStrings, cartPatties, cartTotal, cartSpecials, specialCartLine, specialLeft, type FormatId, type CartType, type CartLine, type MenuItem, type MenuType, type PaninoConfig } from "../lib/menu";
import { Trophy, ClipboardList, UtensilsCrossed, LogOut, Flame, Clock, Printer, Check, ChevronRight, Store, Pencil, Trash2, X, GripVertical, Leaf, RotateCcw, Wallet, Calendar, ChevronDown, Banknote, CreditCard, Receipt, ShoppingBag, AlertTriangle, Download, Settings, BarChart2, Lock, CalendarClock, Power } from "lucide-react";
import { subscribeSettings, saveSettings, clearMillesimo, saveBlockedWindows, blockedWindowsOf, DEFAULT_SETTINGS, type AppSettings } from "../lib/settings";
import { bluetoothSupported, printESCPOS } from "../lib/bluetoothPrinter";
import { logBLE } from "../lib/bleLogger";

const C = {
  bg: "#FFFFFF", surface: "#F5F5FB", line: "#E8E8F2",
  blue: "#2E2C8B", ghost: "#E3E2F4", ink: "#1B1B47", muted: "#8786A4",
  amber: "#E0820F", amberBg: "#FEF3E2", green: "#1E9E57", redline: "#C8441A", veg: "#1E9E57", danger: "#C8441A",
};
const STATUS: Record<OrderStatus, { label: string; color: string; next: OrderStatus | null; action: string | null }> = {
  nuovo: { label: "Nuovo", color: C.blue, next: "in_consegna", action: "Segna in consegna" },
  in_consegna: { label: "In consegna", color: C.amber, next: "consegnato", action: "Segna consegnato" },
  consegnato: { label: "Consegnato", color: C.green, next: null, action: null },
};
const SECTIONS: { type: MenuType; label: string }[] = [{ type: "smash", label: "Smashburgers" }, { type: "burger", label: "Burgers" }, { type: "side", label: "Sides" }, { type: "salsa", label: "Salse" }, { type: "dolce", label: "Dolci" }, { type: "drink", label: "Drinks" }];

export default function AdminCassa() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, (u) => setUser(u)), []);
  useEffect(() => { document.title = "Cheebo Admin · Cassa"; }, []);
  if (user === undefined) return <Center>Caricamento…</Center>;
  if (!user) return <Login />;
  return <AdminShell onLogout={() => signOut(auth)} />;
}

function AdminShell({ onLogout }: { onLogout: () => void }) {
  const [tab, setTab] = useState<"cassa" | "ordini" | "menu" | "disponibilita" | "incassi" | "stats" | "impostazioni">("cassa");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  useEffect(() => subscribeSettings(setSettings), []);

  // se la cassa viene disattivata mentre sei sulla sua scheda, spostati altrove
  useEffect(() => {
    if (!settings.cassaEnabled && tab === "cassa") setTab("ordini");
  }, [settings.cassaEnabled, tab]);

  return (
    <div style={{ background: C.bg, color: C.ink, minHeight: "100vh", fontFamily: "Inter, system-ui, sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Archivo:wght@600;700;800;900&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap');
        .arch{font-family:'Archivo',system-ui,sans-serif}::placeholder{color:#a8a8be}*:focus-visible{outline:2px solid ${C.blue};outline-offset:2px}
        .cols{display:grid;grid-template-columns:380px 1fr;gap:20px;align-items:start}.piastra{position:sticky;top:20px}
        .cassa{display:grid;grid-template-columns:1fr 350px;gap:18px;align-items:start}.scontrino{position:sticky;top:20px}
        .griglia{display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:9px}
        @media(max-width:980px){.cassa{grid-template-columns:1fr}.scontrino{position:static}}
        @media(max-width:860px){.cols{grid-template-columns:1fr}.piastra{position:static}}
        @media(max-width:600px){.stats-kpi{grid-template-columns:repeat(2,1fr)!important}.stats-2col{grid-template-columns:1fr!important}}
        @media(max-width:520px){.esci-label{display:none}.admin-label{display:none}}
        @media(max-width:600px){
          .page-head{padding:12px 16px 0!important}.page-body{padding:16px 16px 48px!important}
          .brand-logo{width:32px;height:32px}.brand-name{font-size:22px!important}
          .online-pill{padding:6px 10px!important;font-size:12px!important}
          .navtab{padding:9px 7px!important;font-size:13px!important}.navsep{margin:0 2px!important}
          .opt-card{padding:12px 13px!important}
          .stato-row{gap:8px!important;font-size:12.5px!important}.stato-lbl{width:84px!important;font-size:12px}
          .periodo-arrow{display:none}
        }
        .comanda-print{display:none}`}</style>
      <div className="screen">
        <div style={{ position: "sticky", top: 0, background: C.bg, zIndex: 6, borderBottom: `1px solid ${C.line}` }}>
          <div className="page-head" style={{ maxWidth: 1140, margin: "0 auto", padding: "16px 20px 0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 11 }}><img className="brand-logo" src="/cheebo-logo.png" alt="Cheebo" width={38} height={38} /><div className="arch brand-name" style={{ fontWeight: 900, fontSize: 26, color: C.blue }}>CHEEBO <span className="admin-label" style={{ color: C.muted, fontWeight: 700 }}>Admin</span></div></div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <OnlineStatusPill settings={settings} />
                <button onClick={onLogout} aria-label="Esci" style={{ ...btn("soft"), display: "flex", alignItems: "center", gap: 6 }}><LogOut size={14} /><span className="esci-label"> Esci</span></button>
              </div>
            </div>
            <div style={{ display: "flex", gap: 4, marginTop: 12, overflowX: "auto", scrollbarWidth: "none" }}>
              {/* In servizio */}
              {settings.cassaEnabled && <NavTab icon={<Store size={16} />} label="Cassa" on={tab === "cassa"} onClick={() => setTab("cassa")} />}
              <NavTab icon={<ClipboardList size={16} />} label="Ordini" on={tab === "ordini"} onClick={() => setTab("ordini")} />
              <NavSep />
              {/* Cosa e quando vendo */}
              <NavTab icon={<UtensilsCrossed size={16} />} label="Menu" on={tab === "menu"} onClick={() => setTab("menu")} />
              <NavTab icon={<CalendarClock size={16} />} label="Disponibilità" on={tab === "disponibilita"} onClick={() => setTab("disponibilita")} />
              <NavSep />
              {/* Come è andata */}
              <NavTab icon={<Wallet size={16} />} label="Incassi" on={tab === "incassi"} onClick={() => setTab("incassi")} />
              <NavTab icon={<BarChart2 size={16} />} label="Statistiche" on={tab === "stats"} onClick={() => setTab("stats")} />
              {/* Una tantum, in fondo */}
              <div style={{ flex: 1, minWidth: 12 }} />
              <NavTab icon={<Settings size={16} />} label="Impostazioni" on={tab === "impostazioni"} onClick={() => setTab("impostazioni")} />
            </div>
          </div>
        </div>
        <div className="page-body" style={{ maxWidth: 1140, margin: "0 auto", padding: "20px 20px 60px", position: "relative" }}>
          <img src="/cheebo-logo.png" alt="" aria-hidden="true" style={{ position: "fixed", left: "50%", top: "55%", transform: "translate(-50%,-50%)", width: "min(70vw,560px)", opacity: 0.04, pointerEvents: "none", zIndex: 0 }} />
          <div style={{ position: "relative", zIndex: 1 }}>
          {tab === "cassa" && settings.cassaEnabled ? <CassaSection />
            : tab === "ordini" ? <OrdiniSection settings={settings} />
            : tab === "incassi" ? <IncassiSection millesimoId={settings.millesimoOrderId} />
            : tab === "menu" ? <MenuSection />
            : tab === "stats" ? <StatisticheSection />
            : tab === "disponibilita" ? <DisponibilitaSection settings={settings} />
            : tab === "impostazioni" ? <ImpostazioniSection settings={settings} />
            : <OrdiniSection settings={settings} />}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   DISPONIBILITÀ e IMPOSTAZIONI — le impostazioni dell'attività (settings/app),
   condivise su tutti i dispositivi. Divise per frequenza d'uso:
   · Disponibilità: quando si può prenotare online (si tocca spesso)
   · Impostazioni: configurazione una tantum (modalità cassa, costo servizio)
   L'interruttore d'emergenza vive anche nell'intestazione (OnlineStatusPill).
   ========================================================================== */
/* Chiusure: helper per lavorare con date "YYYY-MM-DD" come giorni singoli,
   mostrandole però raggruppate per periodi consecutivi. */
const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Espande un intervallo inclusivo in tutte le sue date. */
function espandiPeriodo(fromISO: string, toISO: string): string[] {
  const [fy, fm, fd] = fromISO.split("-").map(Number);
  const [ty, tm, td] = toISO.split("-").map(Number);
  const end = new Date(ty, tm - 1, td);
  const out: string[] = [];
  for (const d = new Date(fy, fm - 1, fd); d <= end; d.setDate(d.getDate() + 1)) out.push(isoOf(d));
  return out;
}

/** Raggruppa date in blocchi di giorni consecutivi. */
function raggruppaConsecutivi(dates: string[]): { start: string; end: string; days: string[] }[] {
  const sorted = [...new Set(dates)].sort();
  const groups: { start: string; end: string; days: string[] }[] = [];
  for (const d of sorted) {
    const last = groups[groups.length - 1];
    const [ly, lm, ld] = last ? last.end.split("-").map(Number) : [0, 0, 0];
    const next = last ? isoOf(new Date(ly, lm - 1, ld + 1)) : "";
    if (last && next === d) { last.end = d; last.days.push(d); }
    else groups.push({ start: d, end: d, days: [d] });
  }
  return groups;
}

/** Etichetta leggibile di un gruppo: "12/08/2026" o "12/08 – 20/08/2026". */
function labelGruppo(g: { start: string; end: string }): string {
  const full = (iso: string) => { const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; };
  const short = (iso: string) => { const [, m, d] = iso.split("-"); return `${d}/${m}`; };
  if (g.start === g.end) return full(g.start);
  const sameYear = g.start.slice(0, 4) === g.end.slice(0, 4);
  return `${sameYear ? short(g.start) : full(g.start)} – ${full(g.end)}`;
}

/* ----------------------------------------------------------------------------
   Salvataggio impostazioni condiviso da Disponibilità e Impostazioni.
   ---------------------------------------------------------------------------- */
function useSettingsSaver() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const toggle = async (patch: Partial<AppSettings>) => {
    setBusy(true); setErr(null);
    try {
      await saveSettings(patch);
    } catch {
      setErr("Non salvato. Serve un admin autorizzato e le regole Firestore aggiornate (settings).");
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, toggle };
}

function ErrBox({ err }: { err: string | null }) {
  if (!err) return null;
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "flex-start", background: "#FDECE8", border: `1px solid ${C.danger}`, color: C.danger, borderRadius: 10, padding: "10px 12px", fontSize: 13, marginBottom: 14 }}>
      <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} /> {err}
    </div>
  );
}

function SectionTitle({ title, desc }: { title: string; desc: string }) {
  return (
    <>
      <div className="arch" style={{ fontWeight: 800, fontSize: 20, color: C.blue }}>{title}</div>
      <div style={{ fontSize: 13, color: C.muted, margin: "4px 0 18px", lineHeight: 1.45 }}>{desc}</div>
    </>
  );
}

/** Etichetta del livello (dal più ampio al più specifico) sopra ogni scheda. */
function Livello({ n, label, hint }: { n: number; label: string; hint: string }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 8, margin: "18px 0 7px" }}>
      <span style={{ width: 20, height: 20, borderRadius: "50%", background: C.ghost, color: C.blue, fontSize: 11, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{n}</span>
      <span style={{ fontSize: 12, fontWeight: 800, color: C.ink, textTransform: "uppercase", letterSpacing: 0.6 }}>{label}</span>
      <span style={{ fontSize: 12, color: C.muted }}>{hint}</span>
    </div>
  );
}

/* Stato effettivo delle prenotazioni online in questo momento.
   Stessa regola del sito cliente (Prenotazioni.tsx → bookingBlockedByHour). */
type StatoOnline = { kind: "aperte" } | { kind: "sospese" } | { kind: "pausa"; fino: string; servizio: string };
function statoOnline(s: AppSettings, now: Date = new Date()): StatoOnline {
  if (s.bookingBlocked) return { kind: "sospese" };
  if (s.onlyClosedBooking) {
    const nowMin = now.getHours() * 60 + now.getMinutes();
    for (const svc of (s.onlyClosedSchedule ?? {})[now.getDay()] ?? []) {
      const [sh, sm] = svc.start.split(":").map(Number);
      const [eh, em] = svc.end.split(":").map(Number);
      if (nowMin >= sh * 60 + sm && nowMin < eh * 60 + em) return { kind: "pausa", fino: svc.end, servizio: svc.label };
    }
  }
  return { kind: "aperte" };
}
const STATO_UI = {
  aperte:  { label: "Online: aperte",   color: C.green,  bg: "#EBF7F1", border: "#B9E2CC" },
  sospese: { label: "Online: sospese",  color: C.danger, bg: "#FDECE8", border: "#F3C9BC" },
  pausa:   { label: "Online: in pausa", color: C.amber,  bg: C.amberBg, border: "#F0D9AE" },
} as const;

/** Ridisegna ogni minuto (lo stato "in pausa" dipende dall'ora). */
function useMinuteTick() {
  const [, setT] = useState(0);
  useEffect(() => { const id = setInterval(() => setT((t) => t + 1), 60_000); return () => clearInterval(id); }, []);
}

/* ----------------------------------------------------------------------------
   Interruttore d'emergenza nell'intestazione, visibile da ogni scheda.
   Mostra lo stato reale dell'online e permette di sospendere/riaprire con
   una conferma. Agisce solo su "Blocca prenotazioni" (bookingBlocked).
   ---------------------------------------------------------------------------- */
function OnlineStatusPill({ settings }: { settings: AppSettings }) {
  useMinuteTick();
  const [open, setOpen] = useState(false);
  const { busy, err, toggle } = useSettingsSaver();
  const st = statoOnline(settings);
  const ui = STATO_UI[st.kind];
  const sospese = settings.bookingBlocked;

  return (
    <div style={{ position: "relative" }}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="online-pill" style={{ display: "flex", alignItems: "center", gap: 7, background: ui.bg, border: `1px solid ${ui.border}`, color: ui.color, borderRadius: 20, padding: "7px 12px", fontSize: 12.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" }}>
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: ui.color }} />
        {ui.label}
      </button>
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 25 }} />
          <div style={{ position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 30, width: "min(300px, 86vw)", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, boxShadow: "0 14px 40px rgba(27,27,71,.18)", padding: 14 }}>
            <div style={{ fontSize: 13, lineHeight: 1.45, color: C.ink }}>
              {st.kind === "sospese" && <>Le prenotazioni online sono <b>sospese</b>. Il sito mostra "prenotazioni non disponibili".</>}
              {st.kind === "pausa" && <>Il sito non accetta ordini fino alle <b>{st.fino}</b> ({st.servizio}): è attivo "Solo prenotazioni fuori orario" (scheda Disponibilità).</>}
              {st.kind === "aperte" && <>Il sito accetta prenotazioni online.</>}
            </div>
            <ErrBox err={err} />
            <button disabled={busy}
              onClick={async () => { await toggle({ bookingBlocked: !sospese }); setOpen(false); }}
              style={{ ...btn("primary"), width: "100%", marginTop: 12, background: sospese ? C.green : C.danger, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, opacity: busy ? 0.6 : 1 }}>
              <Power size={14} /> {busy ? "…" : sospese ? "Riapri le prenotazioni online" : "Sospendi subito le prenotazioni online"}
            </button>
            {!sospese && <div style={{ fontSize: 11.5, color: C.muted, marginTop: 7, lineHeight: 1.4 }}>Per imprevisti (guasto, chiusura improvvisa). Le prenotazioni già pagate restano valide.</div>}
          </div>
        </>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------------------
   Riepilogo "adesso" in cima a Disponibilità: risponde a "il sito sta
   prendendo ordini, e cosa è chiuso nei prossimi giorni?" senza dover
   ricostruirlo dalle quattro schede sotto.
   ---------------------------------------------------------------------------- */
function StatoAdesso({ settings }: { settings: AppSettings }) {
  useMinuteTick();
  const st = statoOnline(settings);
  const ui = STATO_UI[st.kind];
  const oggi = dateKey(new Date());

  const prossima = raggruppaConsecutivi(settings.closedDays).find((g) => g.end >= oggi);
  const chiusoOggi = settings.closedDays.includes(oggi);

  const blocchi = upcomingSessions()
    .map((s) => ({ s, w: blockedWindowsOf(settings, s.serviceKey) }))
    .filter((x) => x.w.length > 0);
  const descBlocco = (x: (typeof blocchi)[number]) => {
    const sv: Service = { startMin: x.s.startMin, endMin: x.s.endMin };
    const r = (w: number) => fmt(windowEndMin(sv, w));
    return `${x.s.dayLabel} · ${x.s.label} ${rangesOf(x.w).map((g) => g.length === 1 ? r(g[0]) : `${r(g[0])}–${r(g[g.length - 1])}`).join(", ")}`;
  };

  const riga = (label: string, value: React.ReactNode, color: string = C.ink) => (
    <div className="stato-row" style={{ display: "flex", gap: 12, padding: "7px 0", borderTop: `1px solid ${C.line}`, fontSize: 13 }}>
      <span className="stato-lbl" style={{ width: 118, flexShrink: 0, color: C.muted }}>{label}</span>
      <span style={{ fontWeight: 600, color, minWidth: 0 }}>{value}</span>
    </div>
  );

  return (
    <div className="opt-card" style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: "12px 16px 6px", marginBottom: 6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <span style={{ width: 9, height: 9, borderRadius: "50%", background: ui.color }} />
        <span style={{ fontWeight: 800, fontSize: 15, color: ui.color }}>
          {st.kind === "aperte" ? "Il sito accetta prenotazioni"
            : st.kind === "sospese" ? "Prenotazioni online sospese"
            : `In pausa fino alle ${st.fino}`}
        </span>
      </div>
      {riga("Chiusure", chiusoOggi
        ? <>Oggi chiuso{prossima && prossima.end > oggi ? ` (fino al ${labelGruppo({ start: prossima.end, end: prossima.end })})` : ""}</>
        : prossima ? <>Prossima: {labelGruppo(prossima)}</> : <span style={{ color: C.muted, fontWeight: 400 }}>Nessuna in programma</span>)}
      {riga("Orari bloccati", blocchi.length
        ? <>{descBlocco(blocchi[0])}{blocchi.length > 1 && <span style={{ color: C.muted, fontWeight: 400 }}> · +{blocchi.length - 1} {blocchi.length - 1 === 1 ? "altro servizio" : "altri servizi"}</span>}</>
        : <span style={{ color: C.muted, fontWeight: 400 }}>Nessuno</span>, blocchi.length ? C.danger : C.ink)}
      {riga("Fuori orario", settings.onlyClosedBooking ? "Attivo · solo a negozio chiuso" : <span style={{ color: C.muted, fontWeight: 400 }}>Non attivo</span>)}
    </div>
  );
}

/* ============================================================================
   DISPONIBILITÀ — quando i clienti possono prenotare dal sito.
   Quattro livelli, dal più ampio al più specifico: sempre → ogni settimana →
   date precise → un singolo servizio. In cima lo stato effettivo di adesso.
   ========================================================================== */
function DisponibilitaSection({ settings }: { settings: AppSettings }) {
  const { busy, err, toggle } = useSettingsSaver();
  const [nuovaData, setNuovaData] = useState("");
  const [dal, setDal] = useState("");
  const [al, setAl] = useState("");
  const [orariAperti, setOrariAperti] = useState(false);
  const DOW_SHORT = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"];
  const giorniConOrari = ([0, 1, 2, 3, 4, 5, 6] as const).filter((d) => (settings.onlyClosedSchedule?.[d] ?? []).length > 0);

  return (
    <div style={{ maxWidth: 680 }}>
      <SectionTitle title="Disponibilità online"
        desc="Quando i clienti possono prenotare dal sito. Dal più ampio al più specifico. Il banco non è mai toccato da queste regole." />
      <ErrBox err={err} />

      <StatoAdesso settings={settings} />

      <Livello n={1} label="Sempre" hint="tutto il sito, subito" />
      <OptionRow
        title="Blocca prenotazioni"
        desc="Sospende subito le nuove prenotazioni online, per imprevisti (guasto, chiusura improvvisa). Quelle già pagate restano valide. È anche nel bollino in alto."
        on={settings.bookingBlocked}
        busy={busy}
        onToggle={() => toggle({ bookingBlocked: !settings.bookingBlocked })}
      />

      <Livello n={2} label="Ogni settimana" hint="orari ricorrenti per giorno" />
      {/* Prenotazioni solo fuori orario — per giorno della settimana */}
      <div className="opt-card" style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: "14px 16px", marginBottom: 10, opacity: busy ? 0.6 : 1 }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, marginBottom: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Solo prenotazioni fuori orario</div>
            <div style={{ fontSize: 12.5, color: C.muted, marginTop: 4, lineHeight: 1.45 }}>
              Si prenota online solo a negozio chiuso, con orari modificabili per giorno.
              Da disattivare quando l'app farà da registratore di cassa.
            </div>
          </div>
          <div style={{ paddingTop: 2 }}>
            <Switch on={settings.onlyClosedBooking} onClick={() => { if (!busy) toggle({ onlyClosedBooking: !settings.onlyClosedBooking }); }} />
          </div>
        </div>

        {settings.onlyClosedBooking && (
          <button onClick={() => setOrariAperti((o) => !o)} aria-expanded={orariAperti}
            style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", background: C.surface, border: `1px solid ${C.line}`, borderRadius: 10, padding: "9px 12px", fontSize: 13, color: C.ink, cursor: "pointer", textAlign: "left", marginBottom: orariAperti ? 10 : 0 }}>
            <span style={{ flex: 1 }}>
              <b>Orari per giorno</b> <span style={{ color: C.muted }}>· {giorniConOrari.map((d) => DOW_SHORT[d]).join(", ")}</span>
            </span>
            <span style={{ color: C.blue, fontWeight: 700, fontSize: 12.5 }}>{orariAperti ? "Chiudi" : "Modifica"}</span>
            <ChevronDown size={15} color={C.blue} style={{ transform: orariAperti ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
          </button>
        )}
        {settings.onlyClosedBooking && orariAperti && (() => {
          const DOW_LABELS = ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"];
          const schedule = settings.onlyClosedSchedule ?? {};
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 6 }}>
              {([0, 1, 2, 3, 4, 5, 6] as const).map((dow) => {
                const services = schedule[dow] ?? [];
                if (services.length === 0) return (
                  <div key={dow} style={{ fontSize: 13, color: C.muted, paddingLeft: 2 }}>
                    <span style={{ fontWeight: 600 }}>{DOW_LABELS[dow]}:</span> chiuso
                  </div>
                );
                return (
                  <div key={dow} style={{ background: C.surface, borderRadius: 10, padding: "10px 12px" }}>
                    <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>{DOW_LABELS[dow]}</div>
                    {services.map((svc, idx) => (
                      <div key={svc.label} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: idx < services.length - 1 ? 6 : 0, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 12.5, color: C.muted, minWidth: 46 }}>{svc.label}</span>
                        <span style={{ fontSize: 12, color: C.muted }}>blocca</span>
                        <input
                          type="time" value={svc.start} disabled={busy}
                          onChange={(e) => {
                            const updated = { ...schedule, [dow]: services.map((s, i) => i === idx ? { ...s, start: e.target.value } : s) };
                            toggle({ onlyClosedSchedule: updated });
                          }}
                          style={{ border: `1px solid ${C.line}`, borderRadius: 7, padding: "5px 8px", fontSize: 13, background: busy ? C.bg : "#fff", color: C.ink }}
                        />
                        <span style={{ fontSize: 12, color: C.muted }}>→</span>
                        <input
                          type="time" value={svc.end} disabled={busy}
                          onChange={(e) => {
                            const updated = { ...schedule, [dow]: services.map((s, i) => i === idx ? { ...s, end: e.target.value } : s) };
                            toggle({ onlyClosedSchedule: updated });
                          }}
                          style={{ border: `1px solid ${C.line}`, borderRadius: 7, padding: "5px 8px", fontSize: 13, background: busy ? C.bg : "#fff", color: C.ink }}
                        />
                        <span style={{ fontSize: 11, color: C.muted }}>prenotazioni bloccate in questa fascia</span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>


      <Livello n={3} label="Date precise" hint="ferie e festivi" />
      <div className="opt-card" style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: "14px 16px", marginBottom: 10, opacity: busy ? 0.6 : 1 }}>
        <div style={{ fontWeight: 700, fontSize: 15 }}>Giorni di chiusura</div>
        <div style={{ fontSize: 12.5, color: C.muted, marginTop: 4, lineHeight: 1.45 }}>
          Date in cui il locale è chiuso (ferie, festivi): in quei giorni non si può prenotare online. Non tocca le prenotazioni già pagate.
        </div>

        {/* Singolo giorno */}
        <div style={{ fontSize: 12, fontWeight: 700, color: C.muted, textTransform: "uppercase", letterSpacing: 0.5, margin: "14px 0 6px" }}>Un giorno</div>
        <div style={{ display: "flex", gap: 8 }}>
          <input type="date" value={nuovaData} onChange={(e) => setNuovaData(e.target.value)}
            style={{ flex: 1, background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, padding: "9px 10px", fontSize: 14, color: C.ink }} />
          <button
            disabled={busy || !nuovaData || settings.closedDays.includes(nuovaData)}
            onClick={() => { toggle({ closedDays: [...settings.closedDays, nuovaData].sort() }); setNuovaData(""); }}
            style={{ background: (busy || !nuovaData || settings.closedDays.includes(nuovaData)) ? C.line : C.blue, color: (busy || !nuovaData || settings.closedDays.includes(nuovaData)) ? C.muted : "#fff", border: "none", borderRadius: 8, padding: "9px 16px", fontWeight: 700, fontSize: 14, cursor: "pointer", flexShrink: 0 }}>
            Aggiungi
          </button>
        </div>

        {/* Periodo dal / al */}
        <div style={{ fontSize: 12, fontWeight: 700, color: C.muted, textTransform: "uppercase", letterSpacing: 0.5, margin: "14px 0 6px" }}>Un periodo</div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input type="date" value={dal} onChange={(e) => setDal(e.target.value)} aria-label="Dal"
            style={{ flex: 1, minWidth: 130, background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, padding: "9px 10px", fontSize: 14, color: C.ink }} />
          <span className="periodo-arrow" style={{ color: C.muted, fontSize: 13 }}>→</span>
          <input type="date" value={al} min={dal || undefined} onChange={(e) => setAl(e.target.value)} aria-label="Al"
            style={{ flex: 1, minWidth: 130, background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, padding: "9px 10px", fontSize: 14, color: C.ink }} />
          <button
            disabled={busy || !dal || !al || al < dal}
            onClick={() => { toggle({ closedDays: [...new Set([...settings.closedDays, ...espandiPeriodo(dal, al)])].sort() }); setDal(""); setAl(""); }}
            style={{ background: (busy || !dal || !al || al < dal) ? C.line : C.blue, color: (busy || !dal || !al || al < dal) ? C.muted : "#fff", border: "none", borderRadius: 8, padding: "9px 16px", fontWeight: 700, fontSize: 14, cursor: "pointer", flexShrink: 0 }}>
            Aggiungi periodo
          </button>
        </div>
        {dal && al && al < dal && <div style={{ fontSize: 12, color: C.danger, marginTop: 6 }}>La data finale è precedente a quella iniziale.</div>}

        {/* Elenco, raggruppato per periodi consecutivi */}
        {settings.closedDays.length > 0 ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
            {raggruppaConsecutivi(settings.closedDays).map((g) => (
              <span key={g.start} style={{ display: "inline-flex", alignItems: "center", gap: 7, background: C.surface, border: `1px solid ${C.line}`, borderRadius: 20, padding: "5px 6px 5px 11px", fontSize: 13 }}>
                {labelGruppo(g)}
                {g.days.length > 1 && <span style={{ color: C.muted, fontSize: 11 }}>({g.days.length}gg)</span>}
                <button onClick={() => toggle({ closedDays: settings.closedDays.filter((x) => !g.days.includes(x)) })} disabled={busy}
                  aria-label="Rimuovi" style={{ background: "none", border: "none", cursor: "pointer", color: C.muted, display: "flex", padding: 0 }}>
                  <X size={14} />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: 12.5, color: C.muted, marginTop: 16 }}>Nessun giorno di chiusura impostato.</div>
        )}
      </div>


      <Livello n={4} label="Un servizio" hint="singoli orari di ritiro" />
      <BlockedSlotsCard settings={settings} />
    </div>
  );
}

/* ============================================================================
   IMPOSTAZIONI — configurazione dell'attività, si tocca di rado.
   ========================================================================== */
function ImpostazioniSection({ settings }: { settings: AppSettings }) {
  const { busy, err, toggle } = useSettingsSaver();

  return (
    <div style={{ maxWidth: 680 }}>
      <SectionTitle title="Impostazioni attività"
        desc="Configurazione che si imposta una volta. Vale su tutti i dispositivi collegati." />
      <ErrBox err={err} />

      <OptionRow
        title="Modalità cassa"
        desc="Abilita la scheda Cassa per registrare gli ordini al banco e farli pesare sulla piastra. Se la disattivi, la scheda sparisce e resta la gestione di prenotazioni, incassi e menu."
        on={settings.cassaEnabled}
        busy={busy}
        onToggle={() => toggle({ cassaEnabled: !settings.cassaEnabled })}
      />

      {/* Costo servizio di prenotazione */}
      <div className="opt-card" style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: "14px 16px", marginBottom: 10 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, marginBottom: 10 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Costo servizio di prenotazione</div>
            <div style={{ fontSize: 12.5, color: C.muted, marginTop: 3 }}>
              Importo fisso aggiunto a ogni prenotazione online (es. 0,50€). Appare come voce separata nel riepilogo del cliente.
            </div>
          </div>
          <button
            onClick={() => toggle({ costoServizioAttivo: !settings.costoServizioAttivo })}
            disabled={busy}
            style={{ flexShrink: 0, width: 44, height: 26, borderRadius: 13, border: "none", cursor: busy ? "default" : "pointer",
              background: settings.costoServizioAttivo ? C.blue : C.line, position: "relative", transition: "background .2s" }}>
            <span style={{ position: "absolute", top: 3, left: settings.costoServizioAttivo ? 21 : 3,
              width: 20, height: 20, borderRadius: "50%", background: "#fff", transition: "left .2s" }} />
          </button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 13, color: C.muted, whiteSpace: "nowrap" }}>Importo (€)</span>
          <PriceInput commitOnBlur ariaLabel="Costo servizio in euro"
            value={settings.costoServizio ?? 0}
            disabled={busy}
            onChange={(v) => toggle({ costoServizio: v })}
            style={{ width: 90, border: `1px solid ${C.line}`, borderRadius: 8, padding: "7px 10px",
              fontSize: 14, fontWeight: 600, background: busy ? C.bg : "#fff" }}
          />
          <span style={{ fontSize: 12, color: settings.costoServizioAttivo ? C.blue : C.muted, fontWeight: 600 }}>
            {settings.costoServizioAttivo ? "ATTIVO" : "NON ATTIVO"}
          </span>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------
   Orari di ritiro bloccati per un servizio preciso.
   Quando si prevede congestione tra ritiri e acquisti al banco, l'admin chiude
   alcuni orari di ritiro alle prenotazioni online. Il cliente li vede barrati,
   "primo disponibile" li salta, il server li rifiuta. La cassa li ignora.
   Gli orari mostrati sono quelli che vede il cliente (fine della finestra).
   ---------------------------------------------------------------------------- */
function rangesOf(windows: number[]): number[][] {
  const out: number[][] = [];
  for (const w of [...windows].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && w === last[last.length - 1] + 1) last.push(w); else out.push([w]);
  }
  return out;
}

function BlockedSlotsCard({ settings }: { settings: AppSettings }) {
  const sessions = useMemo(() => upcomingSessions(), []);
  const [key, setKey] = useState(resolveService()?.serviceKey ?? sessions[0]?.serviceKey ?? "");
  const session = sessions.find((s) => s.serviceKey === key) ?? sessions[0];
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!session) return null;
  const svc: Service = { startMin: session.startMin, endMin: session.endMin, label: session.label };
  const n = totalWindows(svc);
  const minW = minWindowNow(session.serviceKey, svc);        // orari già passati: non modificabili
  const blocked = blockedWindowsOf(settings, session.serviceKey);
  const ritiro = (w: number) => fmt(windowEndMin(svc, w));

  const save = async (windows: number[]) => {
    setBusy(true); setErr(null);
    const today = dateKey(new Date());
    const stale = Object.keys(settings.blockedSlots ?? {}).filter((k) => k.slice(0, 10) < today);
    try { await saveBlockedWindows(session.serviceKey, windows, stale); }
    catch { setErr("Non salvato. Controlla la connessione e riprova."); }
    finally { setBusy(false); }
  };
  const toggleW = (w: number) => save(blocked.includes(w) ? blocked.filter((x) => x !== w) : [...blocked, w]);

  const attivi = sessions
    .map((s) => ({ s, w: blockedWindowsOf(settings, s.serviceKey) }))
    .filter((x) => x.w.length > 0);

  return (
    <div className="opt-card" style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: "14px 16px", marginBottom: 10, opacity: busy ? 0.7 : 1 }}>
      <div style={{ fontWeight: 700, fontSize: 15, display: "flex", alignItems: "center", gap: 7 }}><Lock size={15} /> Orari di ritiro bloccati</div>
      <div style={{ fontSize: 12.5, color: C.muted, marginTop: 4, lineHeight: 1.45 }}>
        Se prevedi congestione al banco, chiudi alcuni orari di ritiro alle prenotazioni online:
        sul sito compaiono barrati e nessun ordine online viene assegnato a quegli orari.
        Il banco non è toccato. Vale solo per il servizio scelto.
      </div>

      <div style={{ margin: "14px 0 10px" }}>
        <SessionPicker sessions={sessions} value={session.serviceKey} onChange={(k) => { setKey(k); setErr(null); }} />
      </div>

      <div style={{ fontSize: 12, color: C.muted, marginBottom: 8 }}>Tocca un orario per bloccarlo o sbloccarlo.</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(68px,1fr))", gap: 6 }}>
        {Array.from({ length: n }, (_, w) => {
          const on = blocked.includes(w);
          const passato = w < minW;
          return (
            <button key={w} disabled={busy || passato} onClick={() => toggleW(w)}
              aria-pressed={on} aria-label={`Ritiro ${ritiro(w)} ${on ? "bloccato" : "aperto"}`}
              style={{ padding: "9px 0", borderRadius: 8, fontSize: 13.5, fontWeight: 700, cursor: busy || passato ? "default" : "pointer",
                       border: `1px solid ${on ? C.danger : C.line}`, background: on ? "#FDECE8" : passato ? C.surface : "#fff",
                       color: on ? C.danger : passato ? "#BDBDD0" : C.ink, display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }}>
              {on && <Lock size={11} />}{ritiro(w)}
            </button>
          );
        })}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 12.5, color: blocked.length ? C.danger : C.muted, fontWeight: blocked.length ? 700 : 400 }}>
          {blocked.length
            ? `Bloccati: ${rangesOf(blocked).map((r) => r.length === 1 ? ritiro(r[0]) : `${ritiro(r[0])}–${ritiro(r[r.length - 1])}`).join(", ")}`
            : "Nessun orario bloccato per questo servizio."}
        </span>
        {blocked.length > 0 && (
          <button onClick={() => save([])} disabled={busy}
            style={{ background: "none", border: "none", color: C.blue, fontSize: 12.5, fontWeight: 700, cursor: "pointer", padding: 0 }}>
            Sblocca tutto
          </button>
        )}
      </div>
      {err && <div style={{ fontSize: 12.5, color: C.danger, marginTop: 8 }}>{err}</div>}

      {attivi.some((a) => a.s.serviceKey !== session.serviceKey) && (
        <div style={{ marginTop: 14, borderTop: `1px solid ${C.line}`, paddingTop: 10 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 }}>Blocchi attivi in altri servizi</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {attivi.filter((a) => a.s.serviceKey !== session.serviceKey).map(({ s, w }) => {
              const sv: Service = { startMin: s.startMin, endMin: s.endMin };
              const r = (x: number) => fmt(windowEndMin(sv, x));
              return (
                <button key={s.serviceKey} onClick={() => setKey(s.serviceKey)}
                  style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 20, padding: "5px 11px", fontSize: 12.5, cursor: "pointer", color: C.ink }}>
                  <b>{s.dayLabel} · {s.label}</b> {rangesOf(w).map((g) => g.length === 1 ? r(g[0]) : `${r(g[0])}–${r(g[g.length - 1])}`).join(", ")}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------------------
   Riconcilia piastra — dal pannello "Occupazione piastra" del servizio aperto.
   Prima chiede al server un'ANTEPRIMA (nessuna scrittura) e la mostra in
   parole semplici; solo alla conferma riscrive il registro. Gli ordini non
   vengono mai toccati: cambia solo il conteggio dei patty per fascia.
   ---------------------------------------------------------------------------- */
type ReconcileData = { before: number[]; after: number[]; beforeTotal: number; afterTotal: number; orders: number; pendingHolds: number; estimated: number; abandoned?: number; abandonedPatty?: number };

async function callReconcile(serviceKey: string, dryRun: boolean): Promise<ReconcileData> {
  const u = auth.currentUser;
  if (!u) throw new Error("Sessione scaduta: esci e rientra.");
  const r = await fetch("/api/reconcile-session", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await u.getIdToken()}` },
    body: JSON.stringify({ serviceKey, dryRun }),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.error ?? `Errore ${r.status}`);
  return json as ReconcileData;
}

function ReconcileDialog({ serviceKey, service, title, onClose }: { serviceKey: string; service: Service; title: string; onClose: () => void }) {
  const [phase, setPhase] = useState<"loading" | "preview" | "applying" | "done" | "error">("loading");
  const [data, setData] = useState<ReconcileData | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    let alive = true;
    callReconcile(serviceKey, true)
      .then((d) => { if (alive) { setData(d); setPhase("preview"); } })
      .catch((e) => { if (alive) { setMsg((e as Error).message); setPhase("error"); } });
    return () => { alive = false; };
  }, [serviceKey]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && phase !== "applying") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose, phase]);

  const apply = async () => {
    setPhase("applying");
    try { setData(await callReconcile(serviceKey, false)); setPhase("done"); }
    catch (e) { setMsg((e as Error).message); setPhase("error"); }
  };

  const changed = data ? data.before.map((b, i) => ({ i, b, a: data.after[i] ?? 0 })).filter((x) => x.a !== x.b) : [];
  const fascia = (i: number) => `${fmt(windowStartMin(service, i))}–${fmt(windowEndMin(service, i))}`;
  const diff = data ? data.beforeTotal - data.afterTotal : 0;
  const abbandonati = data?.abandoned ?? 0;
  const allineata = changed.length === 0 && abbandonati === 0;

  return (
    <>
      <div onClick={phase === "applying" ? undefined : onClose} style={{ position: "fixed", inset: 0, background: "rgba(20,20,45,.42)", zIndex: 40 }} />
      <div role="dialog" aria-modal="true" aria-label="Riconcilia piastra"
        style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: "min(440px, calc(100vw - 32px))", maxHeight: "88vh", overflowY: "auto", background: C.bg, borderRadius: 16, zIndex: 41, boxShadow: "0 24px 60px rgba(27,27,71,.3)" }}>
        <div style={{ padding: "16px 18px 12px", borderBottom: `1px solid ${C.line}`, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
          <div>
            <div className="arch" style={{ fontWeight: 800, fontSize: 19 }}>Riconcilia piastra</div>
            <div style={{ fontSize: 12.5, color: C.muted, marginTop: 2 }}>{title}</div>
          </div>
          {phase !== "applying" && (
            <button onClick={onClose} aria-label="Chiudi" style={{ width: 30, height: 30, borderRadius: 8, background: C.surface, border: "none", cursor: "pointer", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}><X size={15} color={C.muted} /></button>
          )}
        </div>

        <div style={{ padding: "14px 18px", fontSize: 13.5, lineHeight: 1.5 }}>
          {phase === "loading" && <div style={{ color: C.muted }}>Confronto la piastra con gli ordini…</div>}

          {phase === "error" && (
            <div style={{ display: "flex", gap: 8, color: C.danger }}><AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} /> {msg}</div>
          )}

          {(phase === "preview" || phase === "applying") && data && (allineata ? (
            <div style={{ display: "flex", gap: 8, color: C.green, fontWeight: 600 }}><Check size={17} style={{ flexShrink: 0, marginTop: 1 }} /> La piastra è già allineata agli ordini. Non serve fare nulla.</div>
          ) : (
            <>
              <div>La piastra segna <b>{data.beforeTotal} patty</b>, gli ordini effettivi ne occupano <b>{data.afterTotal}</b>.</div>
              <div style={{ marginTop: 6, fontWeight: 700, color: diff > 0 ? C.danger : C.blue }}>
                {diff > 0 ? `Riconciliando si liberano ${diff} patty fantasma.`
                  : diff < 0 ? `Riconciliando si aggiungono ${-diff} patty che mancavano.`
                  : changed.length ? "Il totale è giusto ma alcuni patty sono nella fascia sbagliata." : ""}
              </div>
              {abbandonati > 0 && (
                <div style={{ marginTop: 8, fontSize: 12.5, color: C.ink, background: "#FDECE8", border: `1px solid #F3C9BC`, borderRadius: 8, padding: "7px 10px" }}>
                  {abbandonati === 1 ? "1 pagamento online abbandonato" : `${abbandonati} pagamenti online abbandonati`} (pagina di pagamento aperta da oltre 15 minuti senza pagare){(data.abandonedPatty ?? 0) > 0 ? ` occupa${abbandonati === 1 ? "" : "no"} ${data.abandonedPatty} patty` : ""}: verr{abbandonati === 1 ? "à" : "anno"} liberat{abbandonati === 1 ? "o" : "i"}.
                </div>
              )}
              {changed.length > 0 && <div style={{ marginTop: 12, background: C.surface, border: `1px solid ${C.line}`, borderRadius: 10, padding: "8px 12px" }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>Fasce che cambiano</div>
                {changed.map(({ i, b, a }) => (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", fontSize: 13 }}>
                    <span>{fascia(i)}</span>
                    <span style={{ fontWeight: 700 }}>{b} → <span style={{ color: a < b ? C.green : C.blue }}>{a}</span> patty</span>
                  </div>
                ))}
              </div>}
              {data.estimated > 0 && (
                <div style={{ marginTop: 10, fontSize: 12, color: "#8A5B12", background: "#FFF8EC", border: "1px solid #F0D9AE", borderRadius: 8, padding: "7px 10px" }}>
                  {data.estimated} {data.estimated === 1 ? "ordine al banco registrato" : "ordini al banco registrati"} prima dell'aggiornamento: i loro patty sono conteggiati nella fascia di ritiro.
                </div>
              )}
              <div style={{ marginTop: 10, fontSize: 12, color: C.muted }}>
                Gli ordini non vengono toccati: cambia solo il conteggio della piastra. Si può fare anche durante il servizio.
              </div>
            </>
          ))}

          {phase === "done" && data && (
            <div style={{ display: "flex", gap: 8, color: C.green, fontWeight: 600 }}>
              <Check size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              Piastra riconciliata: ora segna {data.afterTotal} patty{data.beforeTotal > data.afterTotal ? ` (liberati ${data.beforeTotal - data.afterTotal})` : ""}.
            </div>
          )}
        </div>

        <div style={{ borderTop: `1px solid ${C.line}`, padding: "12px 18px", display: "flex", gap: 8, justifyContent: "flex-end" }}>
          {(phase === "preview" || phase === "applying") && data && !allineata ? (
            <>
              <button onClick={onClose} disabled={phase === "applying"} style={btn("soft")}>Annulla</button>
              <button onClick={apply} disabled={phase === "applying"} style={{ ...btn("primary"), display: "flex", alignItems: "center", gap: 6 }}>
                <RotateCcw size={14} /> {phase === "applying" ? "Riconcilio…" : "Riconcilia"}
              </button>
            </>
          ) : phase !== "loading" && (
            <button onClick={onClose} style={btn("primary")}>Chiudi</button>
          )}
        </div>
      </div>
    </>
  );
}

/* ----------------------------------------------------------------------------
   Campo prezzo in euro. Tiene il TESTO digitato separato dal numero, così
   "7," resta "7," mentre si scrive (prima la conversione a ogni tasto mangiava
   la virgola). Accetta virgola o punto, al massimo 2 decimali.
   `commitOnBlur`: il valore si comunica solo all'uscita dal campo (per i campi
   che salvano subito su Firestore, come il costo servizio).
   ---------------------------------------------------------------------------- */
const parseEuro = (t: string): number => Math.round((Number(t.replace(",", ".")) || 0) * 100) / 100;
const fmtEuroInput = (v: number | undefined): string => (v ? (Number.isInteger(v) ? String(v) : v.toFixed(2)).replace(".", ",") : "0");

function PriceInput({ value, onChange, commitOnBlur, disabled, style, ariaLabel }: {
  value: number | undefined; onChange: (v: number) => void; commitOnBlur?: boolean;
  disabled?: boolean; style?: React.CSSProperties; ariaLabel?: string;
}) {
  const [text, setText] = useState(fmtEuroInput(value));
  // valore cambiato da fuori (altro dispositivo, annulla…): riallinea il testo
  useEffect(() => { if (parseEuro(text) !== (value ?? 0)) setText(fmtEuroInput(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input type="text" inputMode="decimal" value={text} disabled={disabled} aria-label={ariaLabel}
      onChange={(e) => {
        const t = e.target.value.trim();
        if (!/^\d*([.,]\d{0,2})?$/.test(t)) return;          // ignora lettere e terzo decimale
        setText(t);
        if (!commitOnBlur) onChange(parseEuro(t));
      }}
      onFocus={(e) => { if (text === "0") e.target.select(); }}
      onBlur={() => {
        const v = parseEuro(text);
        setText(fmtEuroInput(v));
        if (commitOnBlur && v !== (value ?? 0)) onChange(v);
      }}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
      style={style} />
  );
}

function OptionRow({ title, desc, on, busy, onToggle }: {
  title: string; desc: string; on: boolean; busy?: boolean; onToggle: () => void;
}) {
  return (
    <div className="opt-card" style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16,
                  border: `1px solid ${C.line}`, borderRadius: 12, padding: "14px 16px", marginBottom: 10, opacity: busy ? 0.6 : 1 }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 15 }}>{title}</div>
        <div style={{ fontSize: 12.5, color: C.muted, marginTop: 4, lineHeight: 1.45 }}>{desc}</div>
      </div>
      <div style={{ paddingTop: 2 }}><Switch on={on} onClick={() => { if (!busy) onToggle(); }} /></div>
    </div>
  );
}

/* ============================================================================
   CASSA (prototipo) — inserimento rapido degli ordini AL BANCO.
   ----------------------------------------------------------------------------
   Perché esiste: il banco è l'afflusso principale ma oggi è invisibile al
   sistema, quindi il registro della piastra riflette solo le prenotazioni e i
   tempi promessi sono ottimistici. Facendo passare anche il banco da qui, il
   registro diventa lo STATO REALE della piastra: prenotazioni e banco pescano
   dalla stessa capacità (13 patty / 10 min) e gli orari tornano affidabili.

   ⚠️ NON è un registratore di cassa fiscale. Non emette documenti commerciali
   e non trasmette corrispettivi: il documento fiscale resta in carico all'RT
   del locale. La soluzione software sostitutiva dell'RT dev'essere approvata
   dall'Agenzia delle Entrate e rilasciata da un erogatore accreditato, quindi
   lo strato fiscale va delegato (RT esistente via protocollo, o provider
   accreditato via API). Qui `tender` serve solo a sapere come è stato incassato.
   ========================================================================== */
function CassaSection() {
  const sessions = useMemo(() => upcomingSessions(), []);
  const active = useMemo(() => resolveService(), []);
  const [sessionKey, setSessionKey] = useState(active?.serviceKey ?? sessions[0]?.serviceKey ?? "");
  const session = sessions.find((s) => s.serviceKey === sessionKey) ?? sessions[0];
  const service: Service | null = session ? { startMin: session.startMin, endMin: session.endMin, label: session.label } : null;

  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [ledger, setLedger] = useState<number[]>([]);
  const [stock, setStock] = useState<Record<string, number>>({});
  const [cart, setCart] = useState<Record<string, CartLine>>({});
  const [cfg, setCfg] = useState<MenuItem | null>(null); // panino aperto nel menù contestuale
  const [name, setName] = useState("");
  const [tender, setTender] = useState<Tender>("contanti");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ code: number; readyMin: number; total: number } | null>(null);

  useEffect(() => subscribeMenu(setMenu, true), []);
  useEffect(() => {
    if (!service || !sessionKey) return;
    return subscribeLedger(sessionKey, totalWindows(service), (l, st) => { setLedger(l); setStock(st); }, () => setErr("Registro piastra non raggiungibile."));
  }, [sessionKey, service?.startMin]);

  const lines = Object.values(cart).filter((l) => l.qty > 0);
  const patties = cartPatties(lines);
  const total = cartTotal(lines);
  const count = lines.reduce((s, l) => s + l.qty, 0);

  // Anteprima dal vivo: l'ordine al banco è sempre "primo disponibile"
  const preview = useMemo(
    () => (service && lines.length ? planFirst(ledger, patties, service) : null),
    [ledger, patties, service?.startMin, lines.length],
  );

  /* Chiave, etichetta e prezzo arrivano dagli helper condivisi in menu.ts:
     è ciò che tiene allineate cassa e sito cliente. */
  const addPanino = (cfg: PaninoConfig) => {
    const line = cartLineOf(cfg);
    setCart((c) => ({ ...c, [line.key]: { ...line, qty: (c[line.key]?.qty ?? 0) + 1 } }));
    setCfg(null);
  };
  const addSemplice = (it: MenuItem) =>
    setCart((c) => ({ ...c, [it.id]: { key: it.id, label: it.name, price: it.price ?? 0, patty: 0, qty: (c[it.id]?.qty ?? 0) + 1 } }));
  /* Lo special si batte come voce fissa (fuori menù): un tocco = un pezzo, fino
     ai pezzi rimasti della sessione. Il tetto vero resta nella transazione. */
  const addSpecial = (it: MenuItem) => {
    const left = specialLeft(it, stock, sessionKey);
    const line = specialCartLine(it);
    setCart((c) => { const cur = c[line.key]?.qty ?? 0; return cur >= left ? c : { ...c, [line.key]: { ...line, qty: cur + 1 } }; });
  };
  const bump = (key: string, d: number) =>
    setCart((c) => { const q = (c[key]?.qty ?? 0) + d; const n = { ...c }; if (q <= 0) delete n[key]; else n[key] = { ...n[key], qty: q }; return n; });
  const svuota = () => { setCart({}); setName(""); setErr(null); setCfg(null); };

  const incassa = async () => {
    if (!service || !session || !lines.length) return;
    setBusy(true); setErr(null);
    try {
      const res = await submitBooking({
        serviceKey: sessionKey, service, name: name.trim() || "Banco",
        items: cartItemStrings(lines), patties,
        mode: "first", pay: "loco", total, phone: "",
        channel: "banco", tender,
        specials: cartSpecials(lines),
      });
      if (res.ok) { setDone({ code: res.code, readyMin: res.readyMin, total }); setCart({}); setName(""); }
      else if (res.reason === "special")
        setErr(res.left ? `Special esaurito: ne restano ${res.left}.` : "Special esaurito.");
      else setErr("Piastra al completo per questo servizio: non è possibile accodare l'ordine.");
    } catch { setErr("Errore di connessione. Riprova."); }
    finally { setBusy(false); }
  };

  const gruppi = SECTIONS.map((s) => ({ ...s, items: menu.filter((m) => m.type === s.type && m.active) })).filter((g) => g.items.length);
  const drinks = useMemo(
    () => menu.filter((d) => d.type === "drink" && d.active)
              .sort((a, b) => menuDrinkSurcharge(a) - menuDrinkSurcharge(b) || a.order - b.order),
    [menu],
  );

  /* ---- schermata di conferma: quello che lo staff dice al cliente ---- */
  if (done) {
    return (
      <div style={{ maxWidth: 520, margin: "40px auto 0", textAlign: "center" }}>
        <div style={{ width: 60, height: 60, borderRadius: "50%", background: C.green, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 18px" }}><Check size={30} /></div>
        <div style={{ fontSize: 12, letterSpacing: 2, textTransform: "uppercase", color: C.muted }}>Pronto per le</div>
        <div className="arch" style={{ fontWeight: 900, fontSize: 76, lineHeight: 1, color: C.blue, margin: "4px 0" }}>{fmt(done.readyMin)}</div>
        <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 14, padding: 16, margin: "18px 0" }}>
          <div style={{ fontSize: 11, letterSpacing: 2, textTransform: "uppercase", color: C.muted }}>Codice di ritiro</div>
          <div className="arch" style={{ fontWeight: 900, fontSize: 42, lineHeight: 1.1 }}>#{done.code}</div>
          <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>Incassato {euro(done.total)} · {tender}</div>
        </div>
        <div style={{ fontSize: 12, color: C.amber, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginBottom: 18 }}>
          <AlertTriangle size={14} /> Ricorda: lo scontrino va emesso dal registratore di cassa.
        </div>
        <button onClick={() => setDone(null)} style={{ ...btn("primary"), width: "100%" }}>Nuovo ordine</button>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
        <SessionPicker sessions={sessions} value={sessionKey} onChange={(k) => { setSessionKey(k); svuota(); }} />
        <div style={{ fontSize: 12, color: C.muted }}>Ordini presi al banco · entrano nella stessa piastra delle prenotazioni</div>
      </div>

      <div style={{ background: "#FFF8EC", border: `1px solid #F0D9AE`, color: "#8A5B12", borderRadius: 10, padding: "10px 13px", marginBottom: 16, fontSize: 12.5, display: "flex", gap: 8, alignItems: "flex-start", lineHeight: 1.45 }}>
        <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
        <span><b>Prototipo, non fiscale.</b> Questa cassa registra l'ordine e occupa la piastra, ma non emette il documento commerciale né trasmette i corrispettivi: lo scontrino resta a carico del registratore telematico del locale.</span>
      </div>

      <div className="cassa">
        {/* ---------------- inserimento rapido ---------------- */}
        <div>

          {gruppi.map((g) => (
            <div key={g.type} style={{ marginBottom: 18 }}>
              <div className="arch" style={{ fontWeight: 900, fontSize: 15, color: C.muted, letterSpacing: 0.4, textTransform: "uppercase", marginBottom: 8 }}>{g.label}</div>
              <div className="griglia">
                {g.items.map((it) => {
                  const panino = isPanino(it.type);
                  const special = !!it.special;
                  const griglia = panino && occupiesGriddle(it);
                  const left = special ? specialLeft(it, stock, sessionKey) : 0;
                  const soldOut = special && left <= 0;   // esaurito o non previsto in questa sessione
                  return (
                    <button key={it.id} disabled={soldOut}
                      onClick={() => (special ? addSpecial(it) : panino ? setCfg(it) : addSemplice(it))}
                      style={{ textAlign: "left", background: soldOut ? C.surface : C.bg, border: `1px solid ${special && !soldOut ? C.amber : C.line}`, borderRadius: 11, padding: "12px 13px", cursor: soldOut ? "default" : "pointer", opacity: soldOut ? 0.55 : 1, minHeight: 72, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 6 }}>
                      <span style={{ fontWeight: 700, fontSize: 14, lineHeight: 1.25, display: "flex", alignItems: "center", gap: 5 }}>
                        {special && <span style={{ color: C.amber }}>★</span>}
                        {it.name}{it.veg && <Leaf size={12} color={C.veg} />}
                        {griglia && <Flame size={12} color={C.amber} />}
                      </span>
                      <span style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                        <span style={{ fontSize: 13.5, fontWeight: 700, color: C.blue }}>{special ? euro(it.solo ?? 0) : panino ? `da ${euro(it.solo ?? 0)}` : euro(it.price ?? 0)}</span>
                        {special && <span style={{ fontSize: 11, fontWeight: 700, color: soldOut ? C.muted : C.amber, textTransform: "uppercase", letterSpacing: 0.5 }}>{soldOut ? "esaurito" : `${left} rim.`}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div style={{ fontSize: 11.5, color: C.muted, display: "flex", alignItems: "center", gap: 5 }}>
            <Flame size={12} color={C.amber} /> occupa la piastra · gli altri non hanno limite
          </div>
        </div>

        {/* ---------------- scontrino / carrello ---------------- */}
        <div className="scontrino">
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 14, overflow: "hidden" }}>
            <div style={{ background: C.surface, padding: "11px 14px", borderBottom: `1px solid ${C.line}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontWeight: 800, fontSize: 14, display: "flex", alignItems: "center", gap: 7 }}><ShoppingBag size={15} /> Ordine {count > 0 && `· ${count}`}</span>
              {count > 0 && <button onClick={svuota} style={{ background: "none", border: "none", color: C.muted, fontSize: 12, cursor: "pointer", textDecoration: "underline" }}>Svuota</button>}
            </div>

            {lines.length === 0 ? (
              <div style={{ padding: "34px 16px", textAlign: "center", color: C.muted, fontSize: 13 }}>Tocca i prodotti per aggiungerli.</div>
            ) : (
              <div style={{ maxHeight: 260, overflowY: "auto" }}>
                {lines.map((l) => (
                  <div key={l.key} style={{ display: "flex", alignItems: "center", gap: 9, padding: "9px 14px", borderBottom: `1px solid ${C.line}` }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>{l.label}</div>
                      <div style={{ fontSize: 11.5, color: C.muted }}>{euro(l.price)}{l.patty > 0 && ` · ${l.patty} patty`}</div>
                    </div>
                    <button onClick={() => bump(l.key, -1)} style={rndBtn} aria-label="Togli">{l.qty > 1 ? "−" : <Trash2 size={13} />}</button>
                    <span style={{ width: 16, textAlign: "center", fontWeight: 700, fontSize: 13.5 }}>{l.qty}</span>
                    <button onClick={() => bump(l.key, 1)} style={{ ...rndBtn, background: C.blue, borderColor: C.blue, color: "#fff" }} aria-label="Aggiungi">+</button>
                  </div>
                ))}
              </div>
            )}

            {/* anteprima dal vivo dell'orario: è ciò che lo staff dice al cliente */}
            <div style={{ padding: "12px 14px", background: preview?.ok ? "#F2F7F4" : C.surface, borderBottom: `1px solid ${C.line}` }}>
              <div style={{ fontSize: 10.5, letterSpacing: 1.2, textTransform: "uppercase", color: C.muted, fontWeight: 700 }}>Pronto per le</div>
              {lines.length === 0
                ? <div className="arch" style={{ fontWeight: 900, fontSize: 30, color: C.ghost }}>—:—</div>
                : preview?.ok
                  ? <div className="arch" style={{ fontWeight: 900, fontSize: 34, color: C.blue, lineHeight: 1.1 }}>{fmt(preview.readyMin)}</div>
                  : <div style={{ fontWeight: 700, fontSize: 13, color: C.redline, marginTop: 3 }}>Piastra al completo</div>}
              {patties > 0 && <div style={{ fontSize: 11.5, color: C.muted, marginTop: 2 }}>{patties} patty sulla piastra</div>}
            </div>

            <div style={{ padding: "12px 14px" }}>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome cliente (facoltativo)" style={{ ...inp, marginBottom: 10 }} />
              <div style={{ display: "flex", gap: 7, marginBottom: 12 }}>
                {([["contanti", <Banknote size={14} key="b" />], ["carta", <CreditCard size={14} key="c" />]] as [Tender, JSX.Element][]).map(([t, ic]) => (
                  <button key={t} onClick={() => setTender(t)} style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "10px", borderRadius: 9, fontSize: 13.5, fontWeight: 700, cursor: "pointer", textTransform: "capitalize", border: `1px solid ${tender === t ? C.blue : C.line}`, background: tender === t ? C.blue : C.bg, color: tender === t ? "#fff" : C.ink }}>
                    {ic} {t}
                  </button>
                ))}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 11 }}>
                <span style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: 1.2, color: C.muted, fontWeight: 700 }}>Totale</span>
                <span className="arch" style={{ fontWeight: 900, fontSize: 30, color: C.blue }}>{euro(total)}</span>
              </div>
              {err && <div style={{ color: C.redline, fontSize: 12.5, marginBottom: 9 }}>{err}</div>}
              <button onClick={incassa} disabled={!lines.length || busy || !preview?.ok}
                style={{ ...btn("primary"), width: "100%", padding: "14px", fontSize: 15, opacity: !lines.length || busy || !preview?.ok ? 0.45 : 1, cursor: !lines.length || busy || !preview?.ok ? "default" : "pointer" }}>
                {busy ? "Attendere…" : "Incassa e accoda"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {cfg && <PaninoPopup item={cfg} drinks={drinks} onAdd={addPanino} onClose={() => setCfg(null)} />}
    </div>
  );
}

/* ----------------------------------------------------------------------------
   Menù contestuale del panino (cassa). Si apre toccando il prodotto e chiude
   la scelta in un colpo solo: formato (= patty per hamburger), tipo, birra.
   Parte dai default (Singolo · Solo panino), quindi l'ordine più comune resta
   a due tocchi: prodotto -> Aggiungi.

   ⚠️ DA FARE (in attesa dell'elenco dal cliente): rimozione ingredienti
   ("senza cipolla", "senza pickles"…). Va aggiunta QUI e, in modo speculare,
   nel configuratore di Prenotazioni.tsx. Serve prima il dato sul menù: quali
   ingredienti sono removibili per ciascun panino (campo per voce, editabile
   dalla sezione Menu). Poi entra nell'ultimo segmento della chiave riga (già
   predisposto) e nell'etichetta. Non incide su patty né prezzo.
   ---------------------------------------------------------------------------- */
/** Badge del millesimo ordine online (solo admin). */
function MillesimoBadge() {
  return (
    <span title="Millesimo ordine arrivato dal sito" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, color: "#8A4F06",
      background: C.amberBg, border: "1px solid #F5C77E", borderRadius: 20, padding: "2px 8px", whiteSpace: "nowrap", verticalAlign: 2 }}>
      <Trophy size={12} /> 1000° ordine
    </span>
  );
}

function Lbl({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 10.5, letterSpacing: 1.3, textTransform: "uppercase", color: C.muted, fontWeight: 700, marginBottom: 7 }}>{children}</div>;
}
function PaninoPopup({ item, drinks, onAdd, onClose }: { item: MenuItem; drinks: MenuItem[]; onAdd: (c: PaninoConfig) => void; onClose: () => void }) {
  const [fmtId, setFmtId] = useState<FormatId>(() => baseFormat(item));
  const [type, setType] = useState<CartType>("panino");
  const [drinkId, setDrinkId] = useState<string>("");
  const [removed, setRemoved] = useState<string[]>([]);
  const [swaps, setSwaps] = useState<string[]>([]);
  const ingredients = ingredientsOf(item);
  const drink = drinks.find((d) => d.id === drinkId)
             ?? drinks.find((d) => menuDrinkSurcharge(d) === 0)
             ?? drinks[0];
  const fmt = resolveFormat(item, fmtId);
  const cfg: PaninoConfig = { item, format: fmt, type, drink, removed, swaps };
  const toggleRm = (ing: string) => setRemoved((r) => r.includes(ing) ? r.filter((x) => x !== ing) : [...r, ing]);
  const toggleSwap = (id: string) => setSwaps((v) => v.includes(id) ? v.filter((x) => x !== id) : [...v, id]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const price = cartPrice(cfg);
  const patty = griddlePatty(item, fmt);
  const pick = (on: boolean): React.CSSProperties => ({
    flex: 1, padding: "13px 8px", borderRadius: 10, fontSize: 14.5, fontWeight: 700, cursor: "pointer",
    border: `1px solid ${on ? C.blue : C.line}`, background: on ? C.blue : C.bg, color: on ? "#fff" : C.ink,
  });

  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(20,20,45,.42)", zIndex: 40 }} />
      <div role="dialog" aria-modal="true" aria-label={item.name}
        style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: "min(430px, calc(100vw - 32px))", maxHeight: "88vh", overflowY: "auto", background: C.bg, borderRadius: 16, zIndex: 41, boxShadow: "0 24px 60px rgba(27,27,71,.3)" }}>
        <div style={{ padding: "16px 18px 12px", borderBottom: `1px solid ${C.line}`, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
          <div>
            <div className="arch" style={{ fontWeight: 800, fontSize: 20, display: "flex", alignItems: "center", gap: 6 }}>
              {item.name}{item.veg && <Leaf size={14} color={C.veg} />}{occupiesGriddle(item) && <Flame size={14} color={C.amber} />}
            </div>
            {item.desc && <div style={{ fontSize: 12, color: C.muted, marginTop: 3, lineHeight: 1.4 }}>{item.desc}</div>}
          </div>
          <button onClick={onClose} aria-label="Chiudi" style={{ width: 30, height: 30, borderRadius: 8, background: C.surface, border: "none", cursor: "pointer", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}><X size={15} color={C.muted} /></button>
        </div>

        <div style={{ padding: "14px 18px" }}>
          {/* 1 · che prodotto è: patty e tipo, vicini */}
          {hasFormats(item) && <><Lbl>Patty per hamburger</Lbl>
          <div style={{ display: "flex", gap: 7, marginBottom: 14 }}>
            {availableFormats(item).map((f) => (
              <button key={f} onClick={() => setFmtId(f)} style={pick(fmt === f)}>
                {FORMATS[f].label}
                <div style={{ fontSize: 11, fontWeight: 600, opacity: 0.75, marginTop: 2 }}>
                  {FORMATS[f].patty} patty{formatSurcharge(item, f) ? ` · +${formatSurcharge(item, f)}€` : ""}
                </div>
              </button>
            ))}
          </div></>}

          <Lbl>Tipo</Lbl>
          <div style={{ display: "flex", gap: 7 }}>
            <button onClick={() => setType("panino")} style={pick(type === "panino")}>Solo panino</button>
            <button onClick={() => setType("menu")} style={pick(type === "menu")}>
              Menu<div style={{ fontSize: 11, fontWeight: 600, opacity: 0.75, marginTop: 2 }}>+ patatine + bibita</div>
            </button>
          </div>

          {/* 2 · composizione del panino */}
          {ingredients.length > 0 && (
            <div style={{ marginTop: 14, background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: "11px 13px" }}>
              <Lbl>Ingredienti · togli quelli che non vuoi</Lbl>
              {ingredients.map((ing, i) => {
                const off = removed.includes(ing);
                return (
                  <div key={ing} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "7px 0", borderBottom: i < ingredients.length - 1 ? `1px solid ${C.line}` : "none" }}>
                    <span style={{ fontSize: 13.5, color: off ? C.muted : C.ink, textDecoration: off ? "line-through" : "none" }}>{ing}</span>
                    <button onClick={() => toggleRm(ing)} role="switch" aria-checked={!off} aria-label={off ? `Rimetti ${ing}` : `Togli ${ing}`}
                      style={{ width: 46, height: 28, borderRadius: 20, border: "none", cursor: "pointer", flexShrink: 0, position: "relative", padding: 0, background: off ? "#D8D8E4" : C.blue, transition: "background .15s" }}>
                      <span style={{ position: "absolute", top: 3, left: off ? 3 : 21, width: 22, height: 22, borderRadius: "50%", background: "#fff", transition: "left .15s" }} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {(item.swaps ?? []).length > 0 && (
            <div style={{ marginTop: 14, background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: "11px 13px" }}>
              <Lbl>Sostituzioni</Lbl>
              {(item.swaps ?? []).map((sw, i, arr) => {
                const on = swaps.includes(sw.id);
                return (
                  <button key={sw.id} onClick={() => toggleSwap(sw.id)}
                    style={{ width: "100%", display: "flex", alignItems: "center", gap: 9, background: "none", border: "none", cursor: "pointer",
                             padding: "9px 0", borderBottom: i < arr.length - 1 ? `1px solid ${C.line}` : "none", textAlign: "left" }}>
                    <span style={{ width: 22, height: 22, borderRadius: 6, flexShrink: 0, border: `1.5px solid ${on ? C.blue : C.muted}`, background: on ? C.blue : "transparent", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>{on && <Check size={14} />}</span>
                    <span style={{ flex: 1, fontSize: 14, color: C.ink }}>{sw.name}</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: sw.price ? C.blue : C.green }}>{sw.price ? `+${euro(sw.price)}` : "incluso"}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 3 · accessorio del menu: la bibita, in fondo */}
          {type === "menu" && (
            <div style={{ marginTop: 14 }}>
              <Lbl>Bibita compresa</Lbl>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                {drinks.map((d) => {
                  const sur = menuDrinkSurcharge(d);
                  const on = drink?.id === d.id;
                  return (
                    <button key={d.id} onClick={() => setDrinkId(d.id)}
                      style={{ cursor: "pointer", borderRadius: 9, padding: "9px 13px", fontSize: 13.5, fontWeight: 700,
                               background: on ? C.blue : C.bg, color: on ? "#fff" : C.ink,
                               border: `1px solid ${on ? C.blue : C.line}` }}>
                      {d.name}{sur > 0 && <span style={{ opacity: 0.8, fontWeight: 600 }}> +{euro(sur)}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div style={{ borderTop: `1px solid ${C.line}`, padding: "13px 18px", display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ flexShrink: 0 }}>
            <div className="arch" style={{ fontWeight: 900, fontSize: 24, color: C.blue, lineHeight: 1 }}>{euro(price)}</div>
            {patty > 0 && <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{patty} patty piastra</div>}
          </div>
          <button onClick={() => onAdd(cfg)} style={{ ...btn("primary"), flex: 1, padding: "14px", fontSize: 15 }}>Aggiungi</button>
        </div>
      </div>
    </>
  );
}
const rndBtn: React.CSSProperties = { width: 30, height: 30, borderRadius: "50%", background: C.bg, border: `1px solid ${C.line}`, color: C.ink, cursor: "pointer", fontSize: 15, lineHeight: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };

/* ---------------- selettore sessione (date-picker) ---------------- */
type DayGroup = { dayKey: string; dayLabel: string; dateLabel: string; services: UpcomingSession[] };
function SessionPicker({ sessions, value, onChange }: { sessions: UpcomingSession[]; value: string; onChange: (k: string) => void }) {
  const [open, setOpen] = useState(false);
  const days: DayGroup[] = [];
  sessions.forEach((s) => {
    const dk = s.serviceKey.slice(0, 10);
    let d = days.find((x) => x.dayKey === dk);
    if (!d) { d = { dayKey: dk, dayLabel: s.dayLabel, dateLabel: s.dateLabel, services: [] }; days.push(d); }
    d.services.push(s);
  });
  const cur = sessions.find((s) => s.serviceKey === value) ?? sessions[0];
  const curDayKey = cur ? cur.serviceKey.slice(0, 10) : "";
  const curDay = days.find((d) => d.dayKey === curDayKey);
  const label = cur ? `${cur.dayLabel} — ${cur.label}` : "Nessun servizio";

  const pickDay = (d: DayGroup) => {
    if (d.services.length === 1) { onChange(d.services[0].serviceKey); setOpen(false); }
    else { const keep = d.services.find((s) => s.label === cur?.label) ?? d.services[0]; onChange(keep.serviceKey); }
  };
  const pickSvc = (s: UpcomingSession) => { onChange(s.serviceKey); setOpen(false); };

  return (
    <div style={{ position: "relative", display: "inline-block" }}>
      <button onClick={() => setOpen((o) => !o)} style={{ display: "flex", alignItems: "center", gap: 10, border: `1px solid ${open ? C.blue : C.line}`, background: "#fff", borderRadius: 10, padding: "10px 15px", cursor: "pointer", fontWeight: 700, fontSize: 14, color: C.ink }}>
        <Calendar size={16} /><span>{label}</span><ChevronDown size={15} />
      </button>
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 25 }} />
          <div style={{ position: "absolute", top: "calc(100% + 6px)", left: 0, zIndex: 30, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, boxShadow: "0 14px 40px rgba(27,27,71,.18)", padding: 12, width: "min(340px,86vw)" }}>
            <div style={{ fontSize: 10.5, letterSpacing: 1, textTransform: "uppercase", color: C.muted, fontWeight: 600, marginBottom: 8 }}>Giorno</div>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(days.length, 7)},1fr)`, gap: 5, marginBottom: 12 }}>
              {[...days].sort((a, b) => a.dayKey.localeCompare(b.dayKey)).map((d) => {
                const on = d.dayKey === curDayKey; const tok = d.dateLabel.split(" ");
                return <button key={d.dayKey} onClick={() => pickDay(d)} style={{ textAlign: "center", borderRadius: 9, padding: "7px 2px", cursor: "pointer", border: `1px solid ${on ? C.blue : C.line}`, background: on ? C.blue : "#fff", color: on ? "#fff" : C.ink }}>
                  <div style={{ fontSize: 10, textTransform: "uppercase", opacity: 0.75 }}>{d.dayLabel === "Oggi" ? "Oggi" : tok[0]}</div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{tok[1] ?? ""}</div>
                </button>;
              })}
            </div>
            <div style={{ fontSize: 10.5, letterSpacing: 1, textTransform: "uppercase", color: C.muted, fontWeight: 600, marginBottom: 8 }}>Servizio</div>
            <div style={{ display: "flex", gap: 6 }}>
              {(curDay?.services ?? []).map((s) => {
                const on = s.serviceKey === value;
                return <button key={s.serviceKey} onClick={() => pickSvc(s)} style={{ flex: 1, border: `1px solid ${on ? C.blue : C.line}`, background: on ? C.blue : "#fff", color: on ? "#fff" : C.ink, borderRadius: 8, padding: "9px 10px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                  <div>{s.label}</div><div style={{ fontSize: 10.5, opacity: 0.7, fontWeight: 400 }}>{fmt(s.startMin)}–{fmt(s.endMin)}</div>
                </button>;
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- ORDINI ---------------- */
function OrdiniSection({ settings }: { settings: AppSettings }) {
  const sessions = useMemo(() => upcomingSessions(), []);
  const active = useMemo(() => resolveService(), []);
  const [sessionKey, setSessionKey] = useState(active?.serviceKey ?? sessions[0]?.serviceKey ?? "");
  const session = sessions.find((s) => s.serviceKey === sessionKey) ?? sessions[0];
  const service: Service | null = session ? { startMin: session.startMin, endMin: session.endMin, label: session.label } : null;

  const [orders, setOrders] = useState<Order[]>([]);
  const [ledger, setLedger] = useState<number[]>([]);
  const [confirmedFill, setConfirmedFill] = useState<number[]>([]); // patty in attesa per finestra
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<"dafare" | "consegnato" | "tutti">("dafare");
  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [pianoEspanso, setPianoEspanso] = useState(false);
  const [reconOpen, setReconOpen] = useState(false);

  useEffect(() => {
    if (!sessionKey) return;
    setLoadErr(null);
    setCellaPopup(null);
    setSelectedOrderId(null);
    return subscribeOrders(sessionKey, (o) => { setOrders(o); setLoadErr(null); },
      () => setLoadErr("Impossibile caricare gli ordini. Controlla la connessione e riprova."));
  }, [sessionKey]);
  useEffect(() => { if (service && sessionKey) return subscribeLedger(sessionKey, totalWindows(service), setLedger); }, [sessionKey, service?.startMin]);

  /* Traguardo 1000 ordini online: conteggio aggregato all'apertura e a ogni
     nuovo ordine online del servizio; raggiunto il traguardo si salva l'id
     del millesimo. Se quell'ordine viene poi eliminato (annullato), si ricalcola. */
  const millesimoId = settings.millesimoOrderId;
  const onlineInSessione = orders.filter((o) => o.channel !== "banco").length;
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        if (millesimoId) {
          if (!(await esisteOrdine(millesimoId)) && vivo) await clearMillesimo();
          return;
        }
        if ((await contaOrdiniOnline()) < TRAGUARDO_ORDINI_ONLINE || !vivo) return;
        const id = await trovaOrdineOnline(TRAGUARDO_ORDINI_ONLINE);
        if (id && vivo) await saveSettings({ millesimoOrderId: id });
      } catch (e) { console.warn("[Cheebo] traguardo 1000 ordini", e); }
    })();
    return () => { vivo = false; };
  }, [millesimoId, onlineInSessione]);
  useEffect(() => {
    if (!sessionKey || !service) return;
    const n = totalWindows(service);
    return subscribeHoldsConfirmed(sessionKey, n, setConfirmedFill);
  }, [sessionKey, service?.startMin]);
  useEffect(() => { const after = () => setPrintOrder(null); window.addEventListener("afterprint", after); return () => window.removeEventListener("afterprint", after); }, []);
  // Popup cella piastra: { wi, cellIndex } → mostra a chi appartiene quella cella
  const [cellaPopup, setCellaPopup] = useState<{ wi: number; cellIndex: number } | null>(null);
  // Ordine selezionato per highlight celle in tutte le fasce
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const [printing, setPrinting] = useState<string | null>(null); // orderId in corso
  const [printStatus, setPrintStatus] = useState<string>(""); // stato verboso stampa
  const printingRef = useRef<string | null>(null); // lock sincrono anti-doppio-click
  const doPrint = async (o: Order) => {
    if (!o.id) return;
    if (printingRef.current) return;
    printingRef.current = o.id;
    setPrinting(o.id);
    setPrintStatus("Generando comanda…");
    try {
      const r = await fetch(`/api/comanda-txt?order_id=${encodeURIComponent(o.id)}`);
      if (!r.ok) {
        const errBody = await r.text().catch(() => "");
        await logBLE("error", `comanda-txt HTTP ${r.status} — ordine ${o.id}`, { detail: errBody });
        setPrintStatus("Errore generazione");
        alert(`Errore generazione comanda (HTTP ${r.status})`);
        return;
      }
      const text = await r.text();

      if (bluetoothSupported()) {
        await printESCPOS(text, setPrintStatus);
      } else {
        setPrintStatus("Download…");
        const blob = new Blob([text], { type: "text/plain" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `comanda-${o.code ?? o.id.slice(0, 6)}.txt`;
        a.click();
        URL.revokeObjectURL(url);
        setPrintStatus("✓ Scaricato");
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "NotFoundError") { setPrintStatus("Annullato"); return; }
      await logBLE("error", "Errore in doPrint (AdminCassa)", {
        detail: err instanceof Error ? `${err.message}\n${err.stack ?? ""}` : String(err),
      });
      const msg = err instanceof Error ? err.message : "Errore sconosciuto";
      setPrintStatus(`⚠ ${msg.split("\n")[0]}`);
    } finally {
      printingRef.current = null;
      setPrinting(null);
      // Resetta il messaggio di stato dopo 3 secondi
      setTimeout(() => setPrintStatus(""), 3000);
    }
  };
  const [clearing, setClearing] = useState(false);

  if (!service) return <div style={{ color: C.muted }}>Nessun servizio disponibile.</div>;
  const n = totalWindows(service);
  const fill = ledger.length ? ledger : new Array(n).fill(0);
  const bloccate = new Set(blockedWindowsOf(settings, sessionKey));
  const lastUsed = fill.reduce((a, v, i) => (v > 0 ? i : a), -1);
  const shownBase = Math.min(n, Math.max(lastUsed + 2, 5));
  const shown = pianoEspanso ? n : shownBase;
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const isToday = sessionKey.slice(0, 10) === dateKey(new Date());
  const curWi = isToday && nowMin >= service.startMin && nowMin < service.endMin ? Math.floor((nowMin - service.startMin) / 10) : -1;
  const totalPatty = orders.reduce((s, o) => s + o.patties, 0);
  const counts = orders.reduce<Record<string, number>>((m, o) => ((m[o.status] = (m[o.status] || 0) + 1), m), {});
  const visible = orders
    .filter((o) => filter === "tutti" || (filter === "dafare" ? (o.status === "nuovo" || o.status === "in_consegna") : o.status === filter))
    .sort((a, b) => a.readyMin - b.readyMin);

  return (
    <>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
        <SessionPicker sessions={sessions} value={sessionKey} onChange={setSessionKey} />
        <div style={{ flex: 1 }} />
        <Stat n={orders.length} label="ordini" /><Stat n={totalPatty} label="patty" />
      </div>

      {loadErr && (
        <div style={{ background: "#FFF4F0", border: `1px solid #F3C9BC`, color: C.redline, borderRadius: 10, padding: "11px 14px", marginBottom: 16, fontSize: 13.5, fontWeight: 600 }}>
          ⚠️ {loadErr}
        </div>
      )}

      <div className="cols">
        <div className="piastra">
          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 14, padding: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <span className="arch" style={{ fontWeight: 800, fontSize: 18 }}>Occupazione piastra</span>
              <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 11, color: C.muted, display: "flex", alignItems: "center", gap: 5 }}><Flame size={13} color={C.redline} />{CAP}/10 min</span>
                <button onClick={() => setReconOpen(true)} title="Ricalcola la piastra dagli ordini effettivi (toglie i patty fantasma)"
                  style={{ display: "flex", alignItems: "center", gap: 5, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 8, padding: "5px 9px", fontSize: 12, fontWeight: 700, color: C.blue, cursor: "pointer" }}>
                  <RotateCcw size={12} /> Riconcilia
                </button>
              </span>
            </div>
            {Array.from({ length: shown }).map((_, wi) => {
              const used = fill[wi] || 0, confirmed = confirmedFill[wi] || 0, pending = Math.max(0, used - confirmed), wStart = windowStartMin(service, wi), here = orders.filter((c) => c.patties > 0 && (Array.isArray(c.cells) && c.cells.length > 0 ? c.cells.includes(wi) : c.windowIndex === wi)), isNow = wi === curWi, empty = used === 0;
              const isOverflow = used > CAP;
              const overflowDelta = isOverflow ? used - CAP : 0;
              return (
                <div key={wi} style={{ padding: "9px 0", borderBottom: wi < shown - 1 ? `1px solid ${C.line}` : "none" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <span style={{ fontSize: 12.5, fontWeight: isNow ? 700 : 500, color: isNow ? C.blue : C.ink, display: "flex", alignItems: "center", gap: 5 }}><Clock size={11} color={isNow ? C.blue : C.muted} />{fmt(wStart)}–{fmt(windowEndMin(service, wi))}{isNow && <span style={{ fontSize: 10, color: C.blue, marginLeft: 4 }}>ORA</span>}{bloccate.has(wi) && <span title="Ritiro chiuso alle prenotazioni online (Opzioni)" style={{ fontSize: 10, color: C.danger, marginLeft: 4, display: "inline-flex", alignItems: "center", gap: 2, fontWeight: 700 }}><Lock size={10} />NO ONLINE</span>}</span>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      {isOverflow && <Flame size={13} color={C.amber} />}
                      <span style={{ fontSize: 11.5, fontWeight: used ? 700 : 400, color: used >= CAP ? (isOverflow ? C.amber : C.redline) : empty ? "#b9b9cc" : C.muted }}>{empty ? "libera" : isOverflow ? `${CAP}+${overflowDelta}` : `${used}/${CAP}${used === CAP ? " · piena" : ""}`}</span>
                    </div>
                  </div>
                  {(() => {
                    // Mappa posizionale: per ogni cella occupata in questa finestra,
                    // a quale ordine appartiene? Scorre gli ordini che hanno celle in wi,
                    // assegna le posizioni in sequenza per createdAt.
                    const ordersInWi = here
                      .map((o) => ({
                        order: o,
                        countInWi: Array.isArray(o.cells) && o.cells.length > 0
                          ? o.cells.filter((c) => c === wi).length
                          : (o.windowIndex === wi ? o.patties : 0),
                      }))
                      .filter((x) => x.countInWi > 0);
                    // cellMap[s] = Order | null
                    const cellMap: (Order | null)[] = new Array(used).fill(null);
                    let cursor = 0;
                    for (const { order, countInWi } of ordersInWi) {
                      for (let i = 0; i < countInWi && cursor < cellMap.length; i++) cellMap[cursor++] = order;
                    }
                    return (
                      <div style={{ position: "relative" }}>
                        <div style={{ display: "flex", gap: 3, marginBottom: here.length ? 6 : 0 }}>
                          {Array.from({ length: CAP }).map((_, s) => {
                            const isConfirmed = s < Math.min(confirmed, CAP);
                            const isPending = !isConfirmed && s < Math.min(used, CAP);
                            const isOccupied = s < used;
                            const cellOwner = cellMap[s];
                            const isHighlighted = selectedOrderId !== null && cellOwner?.id === selectedOrderId;
                            const isDimmed = selectedOrderId !== null && isOccupied && !isHighlighted;
                            const baseBg = isConfirmed ? C.blue : isPending ? "#F4A8A8" : "#DEDEEC";
                            const bg = isDimmed ? "#DEDEEC" : isHighlighted ? "#FFD600" : baseBg;
                            const isActive = cellaPopup?.wi === wi && cellaPopup?.cellIndex === s;
                            return (
                              <div
                                key={s}
                                onClick={isOccupied ? () => setCellaPopup(isActive ? null : { wi, cellIndex: s }) : undefined}
                                style={{
                                  flex: 1, height: 9, borderRadius: 2, background: bg,
                                  cursor: isOccupied ? "pointer" : "default",
                                  outline: isActive ? `2px solid ${C.ink}` : "none",
                                  outlineOffset: 1,
                                  transition: "background 0.15s, outline 0.1s",
                                }}
                              />
                            );
                          })}
                        </div>
                        {cellaPopup?.wi === wi && (() => {
                          const owner = cellMap[cellaPopup.cellIndex] ?? null;
                          const countInWi = owner
                            ? (Array.isArray(owner.cells) && owner.cells.length > 0
                              ? owner.cells.filter((c) => c === wi).length
                              : owner.patties)
                            : 0;
                          return (
                            <div
                              style={{
                                position: "absolute", top: 20, left: 0, zIndex: 50,
                                background: "#fff", border: `1.5px solid ${C.line}`,
                                borderRadius: 10, padding: "10px 14px", minWidth: 200,
                                boxShadow: "0 4px 16px rgba(0,0,0,0.10)",
                              }}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: "uppercase", letterSpacing: 0.5 }}>
                                  Cella {cellaPopup.cellIndex + 1}
                                </span>
                                <button
                                  onClick={() => setCellaPopup(null)}
                                  style={{ background: "none", border: "none", cursor: "pointer", color: C.muted, padding: 0, lineHeight: 1 }}
                                >
                                  <X size={14} />
                                </button>
                              </div>
                              {owner ? (
                                <>
                                  <div style={{ fontWeight: 700, fontSize: 15, color: C.ink, marginBottom: 2 }}>{owner.name}</div>
                                  <div style={{ fontSize: 12.5, color: C.muted }}>
                                    {owner.patties} patty totali · {countInWi} in questa fascia
                                    {isOverflow && countInWi > 0 && (() => {
                                      const othersInWi = used - countInWi;
                                      const overflowOfOwner = Math.max(0, countInWi - Math.max(0, CAP - othersInWi));
                                      return overflowOfOwner > 0
                                        ? <span style={{ marginLeft: 4, color: C.amber, fontWeight: 700 }}>({overflowOfOwner} in overflow)</span>
                                        : null;
                                    })()}
                                  </div>
                                  <div style={{ fontSize: 12, color: C.muted, marginTop: 3 }}>
                                    {fmt(owner.readyMin)} · #{owner.code} · {owner.mode === "at" ? "orario scelto" : "primo disponibile"}
                                  </div>
                                </>
                              ) : (
                                <div style={{ fontSize: 13, color: C.muted }}>Cella non mappata</div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })()}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                    {here.map((c) => {
                      const cellsOfOrder: number[] = Array.isArray(c.cells) && c.cells.length > 0 ? c.cells : [];
                      const hasBefore = cellsOfOrder.some((w) => w < wi);
                      const hasAfter = cellsOfOrder.some((w) => w > wi);
                      const direction = hasBefore && hasAfter ? " · ↑↓" : hasAfter ? " · ↓" : hasBefore ? " · ↑" : "";
                      const isSelected = selectedOrderId === c.id;
                      return (
                        <span
                          key={c.id}
                          onClick={() => { setSelectedOrderId(isSelected ? null : c.id); setCellaPopup(null); }}
                          style={{
                            fontSize: 11, borderRadius: 20, padding: "2px 9px", cursor: "pointer",
                            display: "inline-flex", alignItems: "center", gap: 5,
                            background: isSelected ? C.ink : C.bg,
                            color: isSelected ? "#fff" : C.ink,
                            border: isSelected ? `1px solid ${C.ink}` : `1px solid ${C.line}`,
                            transition: "background 0.15s, color 0.15s",
                            userSelect: "none",
                          }}
                        >
                          {c.name} · {c.patties}p{direction}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {n > shownBase && (
              <button onClick={() => setPianoEspanso((v) => !v)}
                style={{ width: "100%", marginTop: 8, background: "none", border: "none", color: C.blue, fontSize: 12.5, fontWeight: 700, cursor: "pointer", padding: "6px 0" }}>
                {pianoEspanso ? "Comprimi" : `Mostra tutte le ${n} fasce`}
              </button>
            )}
          </div>
        </div>

        <div>
          <div style={{ display: "flex", gap: 7, marginBottom: 14, flexWrap: "wrap" }}>
            {(["dafare", "consegnato", "tutti"] as const).map((id) => {
              const c = id === "tutti" ? orders.length : id === "dafare" ? (counts["nuovo"] || 0) + (counts["in_consegna"] || 0) : counts[id] || 0;
              const label = id === "tutti" ? "Tutti" : id === "dafare" ? "Da fare" : "Consegnato";
              return <button key={id} onClick={() => setFilter(id)} style={chip(filter === id)}>{label} <span style={{ opacity: 0.7 }}>{c}</span></button>;
            })}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {visible.length === 0 && <div style={{ color: C.muted, fontSize: 14, padding: "18px 0", lineHeight: 1.5 }}>{orders.length === 0 ? "Nessun ordine per questo servizio." : filter === "dafare" ? "Tutto lavorato! Gli ordini consegnati sono nelle schede accanto." : "Nessun ordine in questa scheda."}</div>}
            {visible.map((o) => {
              const st = STATUS[o.status], dim = o.status === "consegnato";
              return (
                <div key={o.id} style={{ background: C.bg, border: `1px solid ${C.line}`, borderRadius: 12, padding: 14, opacity: dim ? 0.6 : 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 13, fontWeight: 800, color: "#fff", background: C.ink, borderRadius: 7, padding: "2px 8px" }}>#{o.code ?? "—"}</span><span style={{ fontWeight: 700, fontSize: 16 }}>{o.name}</span>{o.id === millesimoId && <MillesimoBadge />}<Badge color={st.color}>{st.label}</Badge>
                        {o.channel === "banco" && <span style={{ fontSize: 10.5, fontWeight: 700, color: "#8A5B12", background: "#FFF3DF", border: `1px solid #F0D9AE`, borderRadius: 20, padding: "2px 8px", display: "inline-flex", alignItems: "center", gap: 3 }}><Store size={10} /> Banco</span>}
                        <PagamentoBadge pay={o.pay} tender={o.tender} small />
                      </div>
                      <div style={{ fontSize: 11.5, color: C.muted, marginTop: 4 }}>{session.label} · {o.mode === "at" ? "orario scelto" : "primo disponibile"}{o.phone ? <> · <a href={`tel:${o.phone}`} style={{ color: C.blue, textDecoration: "none", fontWeight: 600 }}>{o.phone}</a></> : ""}</div>
                      <div style={{ fontSize: 13, marginTop: 6, lineHeight: 1.5 }}>{o.items.map((i, k) => <div key={k}>{i}</div>)}</div>
                      <div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>{o.patties} patty · <span style={{ color: C.blue, fontWeight: 700 }}>{euro(o.total ?? 0)}</span></div>
                    </div>
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div style={{ fontSize: 10.5, letterSpacing: 1, textTransform: "uppercase", color: C.muted }}>Pronto</div>
                      <div className="arch" style={{ fontWeight: 800, fontSize: 26, color: C.blue, lineHeight: 1 }}>{fmt(o.readyMin)}</div>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <button onClick={() => doPrint(o)} disabled={!!printing} style={{ ...btn("soft"), display: "flex", alignItems: "center", gap: 6, opacity: printing ? 0.6 : 1 }}>
                        <Printer size={15} />
                        {printing === o.id ? (printStatus || "Stampa in corso…") : "Stampa comanda"}
                      </button>
                      {printing === o.id && printStatus && (
                        <span style={{ fontSize: 11, color: printStatus.startsWith("⚠") ? C.redline : printStatus.startsWith("✓") ? C.green : C.muted, paddingLeft: 4 }}>{printStatus}</span>
                      )}
                    </div>
                    {st.next && <button onClick={() => setStatus(o.id, st.next!)} style={{ ...btn("primary"), flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>{o.status === "in_consegna" ? <Check size={15} /> : <ChevronRight size={15} />} {st.action}</button>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {reconOpen && (
        <ReconcileDialog serviceKey={sessionKey} service={service} title={`${session.dayLabel} · ${session.label}`} onClose={() => setReconOpen(false)} />
      )}

      <div className="comanda-print">
        {printOrder && (
          <div style={{ fontFamily: "'Courier New', Courier, monospace", color: "#000", width: "76mm", padding: "2mm 3mm", fontSize: "9pt", lineHeight: 1.4 }}>
            {/* Logo + Intestazione */}
            <div style={{ textAlign: "center", marginBottom: "1mm" }}>
              <img
                src="/cheebo-logo.png"
                alt="Cheebo"
                style={{ width: "18mm", height: "18mm", objectFit: "contain", display: "block", margin: "0 auto 2mm" }}
              />
              <div style={{ fontSize: "8pt", letterSpacing: 1 }}>COMANDA CUCINA</div>
            </div>
            <Dash />
            {/* Codice ritiro — elemento dominante */}
            <div style={{ textAlign: "center", fontWeight: 700, fontSize: "42pt", lineHeight: 1, margin: "2mm 0 1mm" }}>
              #{printOrder.code ?? "—"}
            </div>
            {/* Orario — secondo per importanza */}
            <div style={{ textAlign: "center", fontSize: "7pt", letterSpacing: 1, marginBottom: "0.5mm" }}>PRONTO ALLE</div>
            <div style={{ textAlign: "center", fontWeight: 700, fontSize: "22pt", lineHeight: 1, marginBottom: "2mm" }}>
              {fmt(printOrder.readyMin)}
            </div>
            <Dash />
            {/* Cliente */}
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "1mm" }}>
              <span style={{ fontSize: "8pt" }}>Cliente</span>
              <strong style={{ fontSize: "10pt" }}>{printOrder.name.toUpperCase()}</strong>
            </div>
            {printOrder.phone && (
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "1mm" }}>
                <span style={{ fontSize: "8pt" }}>Tel</span>
                <strong style={{ fontSize: "9pt" }}>{printOrder.phone}</strong>
              </div>
            )}
            <Dash />
            {/* Voci ordine */}
            {printOrder.items.map((item, k) => {
              const isExtra = item.startsWith("  ") || item.startsWith("+");
              return (
                <div key={k} style={{
                  fontWeight: isExtra ? 400 : 700,
                  fontSize: isExtra ? "8pt" : "10pt",
                  marginBottom: isExtra ? "0.5mm" : "2mm",
                  paddingLeft: isExtra ? "3mm" : 0,
                  color: isExtra ? "#333" : "#000",
                }}>
                  {item.trim()}
                </div>
              );
            })}
            <Dash />
            {/* Totale e pagamento */}
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "10pt", marginBottom: "1mm" }}>
              <span>TOTALE</span><span>{euro(printOrder.total ?? 0)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "8pt" }}>
              <span>Pagamento</span>
              <strong>{printOrder.pay === "online" ? "✓ PAGATO" : "IN LOCO"}</strong>
            </div>
            <Dash />
            {/* Footer */}
            <div style={{ textAlign: "center", fontSize: "7pt", color: "#555" }}>Bite the East Side · La Rustica</div>
          </div>
        )}
      </div>
    </>
  );
}

/* ---------------- INCASSI ---------------- */
function IncassiSection({ millesimoId }: { millesimoId?: string }) {
  const oggi = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(oggi);
  const [to, setTo]     = useState(oggi);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  // Carica gli ordini ogni volta che cambia il range
  useEffect(() => {
    if (from > to) { setLoadErr("La data iniziale è successiva a quella finale."); return; }
    setLoading(true); setLoadErr(null);
    fetchOrdersRange(from, to)
      .then(setOrders)
      .catch(() => setLoadErr("Errore nel caricamento degli ordini."))
      .finally(() => setLoading(false));
  }, [from, to]);

  const rows = [...orders].sort((a, b) => a.serviceKey.localeCompare(b.serviceKey) || a.readyMin - b.readyMin);
  const tot    = orders.reduce((s, o) => s + (o.total ?? 0), 0);
  const online = orders.filter((o) => o.pay === "online").reduce((s, o) => s + (o.total ?? 0), 0);
  const cassa  = tot - online;

  const dateInp: React.CSSProperties = { ...inp, padding: "9px 11px", fontSize: 13.5 };

  return (
    <div style={{ maxWidth: 820, margin: "0 auto" }}>
      {/* Selettore range date — controlla sia la lista che l'export */}
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 18 }}>
        <span style={{ fontSize: 13, color: C.muted, fontWeight: 600 }}>Dal</span>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={dateInp} />
        <span style={{ fontSize: 13, color: C.muted, fontWeight: 600 }}>Al</span>
        <input type="date" value={to}   onChange={(e) => setTo(e.target.value)}   style={dateInp} />
        {from === oggi && to === oggi && <span style={{ fontSize: 12, color: C.muted }}>Oggi</span>}
        {(from !== oggi || to !== oggi) && (
          <button onClick={() => { setFrom(oggi); setTo(oggi); }}
            style={{ fontSize: 12, color: C.blue, background: "none", border: "none", cursor: "pointer", padding: 0 }}>
            Torna a oggi
          </button>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10, marginBottom: 18 }}>
        <Money label="Incasso totale"     value={tot}    big />
        <Money label="Pagato online"      value={online} color={C.green} />
        <Money label="Incassato in cassa" value={cassa}  color={C.blue} />
      </div>

      {loading && <div style={{ color: C.muted, fontSize: 14, padding: "18px 0" }}>Caricamento…</div>}
      {loadErr && <div style={{ color: C.redline, fontSize: 13, marginBottom: 12 }}>{loadErr}</div>}

      {!loading && !loadErr && rows.length === 0 && (
        <div style={{ color: C.muted, fontSize: 14, padding: "18px 0" }}>Nessun incasso nel periodo selezionato.</div>
      )}

      {!loading && rows.length > 0 && (
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, overflow: "hidden" }}>
          <div style={{ display: "flex", padding: "10px 14px", background: C.surface, fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: C.muted, fontWeight: 700 }}>
            <span style={{ flex: 1 }}>Cliente</span>
            <span style={{ width: 130, textAlign: "center" }}>Servizio</span>
            <span style={{ width: 70,  textAlign: "center" }}>Pronto</span>
            <span style={{ width: 182, textAlign: "center" }}>Pagamento</span>
            <span style={{ width: 90,  textAlign: "right"  }}>Importo</span>
          </div>
          {rows.map((o, i) => (
            <div key={o.id} style={{ display: "flex", alignItems: "center", padding: "11px 14px", borderTop: i === 0 ? "none" : `1px solid ${C.line}`, fontSize: 14 }}>
              <span style={{ flex: 1, fontWeight: 600, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                <span style={{ color: C.muted, fontWeight: 700 }}>#{o.code ?? "—"}</span> {o.name}{o.id === millesimoId && <> <MillesimoBadge /></>}
              </span>
              <span style={{ width: 130, textAlign: "center", color: C.muted, fontSize: 12 }}>
                {o.serviceKey.slice(0, 10)} {o.serviceKey.split("-").slice(3).join("-")}
              </span>
              <span style={{ width: 70, textAlign: "center", color: C.muted }}>{fmt(o.readyMin)}</span>
              <span style={{ width: 182, textAlign: "center" }}>
                <PagamentoBadge pay={o.pay} tender={o.tender} />
              </span>
              <span style={{ width: 90, textAlign: "right", fontWeight: 700, color: C.blue }}>{euro(o.total ?? 0)}</span>
            </div>
          ))}
          <div style={{ display: "flex", alignItems: "center", padding: "12px 14px", borderTop: `2px solid ${C.line}`, background: C.surface }}>
            <span style={{ flex: 1, fontWeight: 700 }}>Totale · {rows.length} {rows.length === 1 ? "ordine" : "ordini"}</span>
            <span style={{ width: 90, textAlign: "right", fontWeight: 800, color: C.blue }} className="arch">{euro(tot)}</span>
          </div>
        </div>
      )}

      <div style={{ marginTop: 14, fontSize: 12, color: C.muted, lineHeight: 1.5 }}>
        "Online" = pagato dal cliente sul sito. "Cassa" = incassato al banco, con contanti o carta. La colonna a destra è l'importo di ciascun ordine.
      </div>

      <ExportPanel from={from} to={to} onFromChange={setFrom} onToChange={setTo} />
    </div>
  );
}

/* ============================================================================
   Export del riepilogo gestionale.
   ⚠️ Non è una chiusura fiscale: serve a riconciliare gli incassi (contanti /
   carta / online) con la chiusura giornaliera del registratore telematico.
   ========================================================================== */
/* ============================================================================
   STATISTICHE
   ========================================================================== */
/* ============================================================================
   STATISTICHE — Analytics dashboard
   ========================================================================== */

/* ---------- helpers UI ---------- */

function delta(cur: number, prev: number | undefined): string | null {
  if (prev === undefined || prev === 0) return null;
  const pct = ((cur - prev) / prev) * 100;
  return (pct >= 0 ? "↑ " : "↓ ") + Math.abs(pct).toFixed(1) + "%";
}

function KpiCard({ label, value, sub, trend }: { label: string; value: string; sub?: string; trend?: string | null }) {
  const up = trend?.startsWith("↑");
  const down = trend?.startsWith("↓");
  return (
    <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: "14px 16px" }}>
      <div style={{ fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: C.muted, fontWeight: 700, marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: C.ink, marginBottom: 4 }}>{value}</div>
      {trend && <div style={{ fontSize: 12, fontWeight: 700, color: up ? C.green : down ? "#ef4444" : C.muted }}>{trend}</div>}
      {sub && !trend && <div style={{ fontSize: 12, color: C.muted }}>{sub}</div>}
    </div>
  );
}

function MiniBar({ value, max, color = C.blue, height = 6 }: { value: number; max: number; color?: string; height?: number }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div style={{ flex: 1, height, background: C.line, borderRadius: 4, overflow: "hidden" }}>
      <div style={{ width: `${pct}%`, height: "100%", background: color, borderRadius: 4 }} />
    </div>
  );
}

function RankedList({ title, items, color }: { title: string; items: { name: string; qty: number; pct: number }[]; color?: string }) {
  const max = items[0]?.qty ?? 1;
  return (
    <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 16 }}>
      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>{title}</div>
      {items.length === 0 && <div style={{ color: C.muted, fontSize: 13 }}>Nessun dato</div>}
      {items.map((item, i) => (
        <div key={item.name} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <span style={{ fontSize: 11, color: C.muted, width: 14, textAlign: "right" }}>{i + 1}</span>
          <span style={{ fontSize: 13, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</span>
          <MiniBar value={item.qty} max={max} color={color} />
          <span style={{ fontSize: 12, color: C.muted, width: 28, textAlign: "right" }}>{item.qty}</span>
        </div>
      ))}
    </div>
  );
}

/* Classifica degli special nel periodo: chi ha venduto di più, in quanti
   servizi, il servizio migliore. L'incasso è stimato al prezzo attuale perché
   gli ordini salvano le etichette, non il prezzo di ogni riga. */
function SpecialStatsCard({ stats, scope, onScope, loading, etichetta }: {
  stats: SpecialStat[]; scope: "tutto" | "periodo"; onScope: (s: "tutto" | "periodo") => void;
  loading: boolean; etichetta: string;
}) {
  const max = stats[0]?.qty ?? 1;
  const top = stats[0];
  const pari = top ? stats.filter((s) => s.qty === top.qty) : [];
  return (
    <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 16, marginBottom: 14 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", gap: 6 }}><span style={{ color: C.amber }}>★</span> Special</div>
          <div style={{ fontSize: 11.5, color: C.muted, marginTop: 2 }}>{etichetta}</div>
        </div>
        <div role="group" aria-label="Periodo del box special" style={{ display: "flex", background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, padding: 2 }}>
          {([["tutto", "Tutto lo storico"], ["periodo", "Periodo selezionato"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => onScope(k)} aria-pressed={scope === k}
              style={{ border: "none", borderRadius: 6, padding: "5px 10px", fontSize: 12, fontWeight: scope === k ? 700 : 500, cursor: "pointer",
                       background: scope === k ? "#fff" : "transparent", color: scope === k ? C.blue : C.muted, boxShadow: scope === k ? "0 1px 3px rgba(27,27,71,.12)" : "none" }}>
              {l}
            </button>
          ))}
        </div>
      </div>
      {loading ? (
        <div style={{ color: C.muted, fontSize: 13 }}>Carico tutto lo storico…</div>
      ) : !top ? (
        <div style={{ color: C.muted, fontSize: 13 }}>Nessuno special venduto {scope === "tutto" ? "finora" : "nel periodo"}.</div>
      ) : (
        <>
          <div style={{ background: C.amberBg, border: "1px solid #F0D9AE", borderRadius: 10, padding: "12px 14px", marginBottom: 14, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span style={{ fontSize: 26, lineHeight: 1 }} aria-hidden="true">🏆</span>
            <div style={{ flex: 1, minWidth: 160 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#8A5B12", textTransform: "uppercase", letterSpacing: 0.6 }}>{pari.length > 1 ? "Pari merito" : "Lo special più venduto"}</div>
              <div className="arch" style={{ fontWeight: 800, fontSize: 19, color: C.ink, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                {pari.map((p, i) => <span key={p.id} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{i > 0 && <span style={{ color: C.muted, fontWeight: 600 }}>e</span>}{p.name}{p.veg && <Leaf size={14} color={C.veg} />}</span>)}
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="arch" style={{ fontWeight: 800, fontSize: 24, color: C.blue, lineHeight: 1 }}>{top.qty}</div>
              <div style={{ fontSize: 11, color: C.muted }}>pezzi{pari.length > 1 ? " ciascuno" : stats.length > 1 ? ` · ${Math.round(top.pct * 100)}% degli special` : ""}</div>
            </div>
          </div>
          {stats.map((sp, i) => (
            <div key={sp.id} style={{ padding: "8px 0", borderTop: i ? `1px solid ${C.line}` : "none" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 11, color: C.muted, width: 14, textAlign: "right" }}>{i + 1}</span>
                <span style={{ fontSize: 13.5, fontWeight: 600, flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 5 }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sp.name}</span>{sp.veg && <Leaf size={12} color={C.veg} style={{ flexShrink: 0 }} />}
                </span>
                <MiniBar value={sp.qty} max={max} color={C.amber} />
                <span style={{ fontSize: 13, fontWeight: 700, width: 34, textAlign: "right" }}>{sp.qty}</span>
              </div>
              <div style={{ fontSize: 11.5, color: C.muted, margin: "3px 0 0 22px", lineHeight: 1.5 }}>
                {sp.servizi} serviz{sp.servizi === 1 ? "io" : "i"} · {sp.mediaServizio.toFixed(1).replace(".", ",")} per servizio
                {sp.best && sp.servizi > 1 && <> · migliore: <b style={{ color: C.ink }}>{formatServiceKey(sp.best.serviceKey)}</b> ({sp.best.qty})</>}
                {" "}· ≈ {euro(sp.incassoStimato)}
              </div>
            </div>
          ))}
          <div style={{ fontSize: 11, color: C.muted, marginTop: 8, lineHeight: 1.45 }}>
            "Per servizio" conta i servizi con almeno una vendita. L'incasso (≈) è stimato al prezzo attuale.
            A fine periodo disattiva lo special invece di eliminarlo, così resta nelle statistiche.
          </div>
        </>
      )}
    </div>
  );
}

function StatisticheSection() {
  const oggi = localISODate(new Date());
  const [preset, setPreset] = useState<"oggi" | "7g" | "30g" | "90g" | "tutto" | "custom">("7g");
  /* "Da sempre": dal giorno del primo ordine (letto una volta), così il totale
     non richiede un filtro personalizzato. */
  const [primoOrdine, setPrimoOrdine] = useState<string | null | undefined>(undefined);
  useEffect(() => { fetchPrimoGiorno().then(setPrimoOrdine).catch(() => setPrimoOrdine(null)); }, []);
  const [customFrom, setCustomFrom] = useState(addDays(oggi, -29));
  const [customTo,   setCustomTo]   = useState(oggi);

  const { from, to } = useMemo(() => {
    if (preset === "oggi")   return { from: oggi, to: oggi };
    if (preset === "7g")     return { from: addDays(oggi, -6), to: oggi };
    if (preset === "30g")    return { from: addDays(oggi, -29), to: oggi };
    if (preset === "90g")    return { from: addDays(oggi, -89), to: oggi };
    if (preset === "tutto")  return { from: primoOrdine && primoOrdine < oggi ? primoOrdine : oggi, to: oggi };
    return { from: customFrom, to: customTo };
  }, [preset, oggi, customFrom, customTo, primoOrdine]);

  const prev = useMemo(() => prevPeriod(from, to), [from, to]);

  const [orders,     setOrders]     = useState<Order[]>([]);
  const [prevOrders, setPrevOrders] = useState<Order[]>([]);
  const [loading,    setLoading]    = useState(false);
  const [err,        setErr]        = useState<string | null>(null);

  useEffect(() => {
    if (preset === "tutto" && primoOrdine === undefined) { setLoading(true); return; }   // in attesa del primo giorno
    setLoading(true); setErr(null);
    Promise.all([
      fetchOrdersRange(from, to),
      fetchOrdersRange(prev.from, prev.to),
    ]).then(([cur, p]) => { setOrders(cur); setPrevOrders(p); })
      .catch(() => setErr("Errore nel caricamento."))
      .finally(() => setLoading(false));
  }, [from, to, prev.from, prev.to, preset, primoOrdine]);

  useEffect(() => { setTooltip(null); }, [from, to]);   // il dettaglio del giorno vale per il periodo mostrato

  const stats: Analytics = useMemo(
    () => computeAnalytics(orders, prevOrders, from, to),
    [orders, prevOrders, from, to],
  );

  // Special: tutte le voci di menu con configurazione special, anche disattivate
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  useEffect(() => subscribeMenu(setMenuItems, false), []);
  /* Box Special: gli special girano in momenti diversi, quindi di default si
     confrontano su TUTTO lo storico. Appena si sceglie un periodo per la pagina,
     il box si allinea a quello; dal box si torna allo storico completo. */
  const [specialScope, setSpecialScope] = useState<"tutto" | "periodo">("tutto");
  const [storico, setStorico] = useState<Order[] | null>(null);
  useEffect(() => {
    if (specialScope !== "tutto" || storico) return;
    fetchOrdersRange("2000-01-01", oggi).then(setStorico).catch(() => setStorico([]));
  }, [specialScope, storico, oggi]);
  const specialOrders = specialScope === "tutto" ? (storico ?? []) : orders;
  const specialStats: SpecialStat[] = useMemo(
    () => computeSpecialStats(specialOrders, menuItems.filter((m) => m.special).map((m) => ({ id: m.id, name: m.name, price: m.solo ?? 0, veg: m.veg }))),
    [specialOrders, menuItems],
  );
  const primoGiorno = storico && storico.length ? storico[0].serviceKey.slice(0, 10) : null;   // ordinati per serviceKey
  const fmtGiorno = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });
  const etichettaPeriodo = preset === "custom" ? `dal ${fmtGiorno(from)} al ${fmtGiorno(to)}`
    : preset === "oggi" ? "oggi" : preset === "tutto" ? `da sempre, dal ${fmtGiorno(from)}` : `ultimi ${preset.replace("g", "")} giorni`;

  const dateInp: React.CSSProperties = { ...inp, padding: "8px 10px", fontSize: 13 };
  /* Su schermi stretti, oltre un mese di barre giornaliere non si legge:
     il grafico passa a una barra per settimana. */
  const [stretto, setStretto] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const on = () => setStretto(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const settimanale = stretto && stats.trend.length > 31;
  const punti: (DayPoint | WeekPoint)[] = useMemo(() => settimanale ? raggruppaSettimane(stats.trend) : stats.trend, [settimanale, stats.trend]);
  const maxFat    = Math.max(...punti.map(d => d.fat), 1);
  const maxSlot   = Math.max(...stats.slotRitiro.map(s => s.count), 1);
  const [addOnTab, setAddOnTab] = useState<"extra" | "salse" | "bibite" | "sides" | "dolci">("extra");
  const [tooltip, setTooltip] = useState<{ day: DayPoint | WeekPoint; x: number; y: number } | null>(null);
  const [dowTip,  setDowTip]  = useState<typeof stats.byDow[0] | null>(null);

  const PRESETS: { id: typeof preset; label: string }[] = [
    { id: "oggi", label: "Oggi" },
    { id: "7g",   label: "7 giorni" },
    { id: "30g",  label: "30 giorni" },
    { id: "90g",  label: "90 giorni" },
    { id: "tutto", label: "Da sempre" },
    { id: "custom", label: "Personalizzato" },
  ];

  return (
    <div style={{ maxWidth: 900, margin: "0 auto" }}>

      {/* ── Filtro ── */}
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 20 }}>
        {PRESETS.map(p => (
          <button key={p.id} onClick={() => { setPreset(p.id); setSpecialScope("periodo"); }}
            style={{ padding: "7px 13px", borderRadius: 8, border: `1px solid ${preset === p.id ? C.blue : C.line}`,
                     background: preset === p.id ? C.blue : "#fff", color: preset === p.id ? "#fff" : C.ink,
                     fontWeight: preset === p.id ? 700 : 400, fontSize: 13, cursor: "pointer" }}>
            {p.label}
          </button>
        ))}
        {preset === "custom" && (
          <>
            <input type="date" value={customFrom} max={customTo} onChange={e => { setCustomFrom(e.target.value); setSpecialScope("periodo"); }} style={dateInp} />
            <span style={{ fontSize: 12, color: C.muted }}>→</span>
            <input type="date" value={customTo} min={customFrom} onChange={e => { setCustomTo(e.target.value); setSpecialScope("periodo"); }} style={dateInp} />
          </>
        )}
        {loading && <span style={{ fontSize: 12, color: C.muted, marginLeft: 8 }}>Caricamento…</span>}
        {err && <span style={{ fontSize: 12, color: "#ef4444" }}>{err}</span>}
      </div>

      {!loading && orders.length === 0 && !err && (
        <div style={{ color: C.muted, fontSize: 14, padding: "24px 0" }}>Nessun ordine nel periodo selezionato.</div>
      )}

      {!loading && orders.length > 0 && (<>

        {/* ── KPI ── */}
        <div className="stats-kpi" style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10, marginBottom: 20 }}>
          <KpiCard label="Ordini"       value={String(stats.ordini)}      trend={delta(stats.ordini, stats.prevOrdini)} />
          <KpiCard label="Incasso"    value={euro(stats.fatturato)}     trend={delta(stats.fatturato, stats.prevFatturato)} />
          <KpiCard label="Ordine medio" value={euro(stats.scontrinoMedio)} trend={delta(stats.scontrinoMedio, stats.prevScontrinoMedio)} />
          <KpiCard label="Con menù"     value={`${Math.round(stats.quotaMenu * 100)}%`} trend={stats.prevQuotaMenu !== undefined ? delta(stats.quotaMenu, stats.prevQuotaMenu) : null} />
        </div>

        {/* ── Trend ── */}
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 16, marginBottom: 16, position: "relative" }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 14 }}>
            Andamento incassi{settimanale && <span style={{ fontWeight: 500, fontSize: 12, color: C.muted }}> · per settimana</span>}
          </div>
          {(() => {
            /* Asse dei prezzi con linee guida a passi tondi (es. 0 · 250 · 500 · 750 €),
               così si vede a colpo d'occhio quali giorni superano una cifra. */
            const n = punti.length;
            const conValori = n <= 10;                       // fino a 10 giorni: importo su ogni barra
            const passo = n <= 7 ? 1 : Math.ceil(n / 7);      // etichette giorno: tutte, o ~7 distribuite
            const breve = (v: number) => v >= 1000 ? `${(v / 1000).toFixed(1).replace(".", ",")}k€` : `${Math.round(v)}€`;
            const STEPS = [50, 100, 250, 500, 1000, 2500, 5000, 10000];
            const stepY = STEPS.find((st) => Math.ceil(maxFat / st) <= 4) ?? 25000;
            const topY = Math.max(stepY, Math.ceil(maxFat / stepY) * stepY);
            const tacche = Array.from({ length: topY / stepY + 1 }, (_, i) => i * stepY);
            const H = 150, AXIS = 46;
            const sel = tooltip?.day;
            return (
              <>
                <div style={{ display: "flex", paddingTop: conValori ? 16 : 6 }}>
                  <div aria-hidden="true" style={{ width: AXIS, flexShrink: 0, position: "relative", height: H }}>
                    {tacche.map((v) => (
                      <span key={v} style={{ position: "absolute", right: 8, bottom: (v / topY) * H, transform: "translateY(50%)", fontSize: 10.5, color: C.muted, whiteSpace: "nowrap" }}>
                        {v.toLocaleString("it-IT")}€
                      </span>
                    ))}
                  </div>
                  <div style={{ flex: 1, minWidth: 0, position: "relative", height: H }}>
                    {tacche.map((v) => (
                      <div key={v} aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, bottom: (v / topY) * H, borderTop: `1px solid ${v === 0 ? "#C9C8DC" : "#EEEEF5"}` }} />
                    ))}
                    <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "flex-end", gap: 2 }}>
                      {punti.map(d => {
                        const h = Math.round((d.fat / topY) * H);
                        const attivo = sel?.date === d.date;
                        return (
                          <div key={d.date} style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", height: "100%", justifyContent: "flex-end", cursor: "pointer" }}
                            onMouseEnter={() => setTooltip({ day: d, x: 0, y: 0 })}
                            onClick={() => setTooltip({ day: d, x: 0, y: 0 })}>
                            {conValori && d.fat > 0 && (
                              <span className="trend-val" style={{ fontSize: 10.5, fontWeight: 700, color: C.ink, marginBottom: 3, whiteSpace: "nowrap" }}>{breve(d.fat)}</span>
                            )}
                            <div style={{ width: "100%", minWidth: 3, height: h, minHeight: d.fat > 0 ? 3 : 0,
                              background: attivo ? "#5452C4" : C.blue, borderRadius: "3px 3px 0 0" }} />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 2, marginTop: 6, marginLeft: AXIS }}>
                  {punti.map((d, i) => (
                    <span key={d.date} style={{ flex: 1, minWidth: 0, textAlign: "center", position: "relative",
                      fontSize: 10.5, color: C.muted, whiteSpace: "nowrap", overflow: "visible" }}>
                      {i === n - 1 && n > 7
                        // l'ultima etichetta si allinea al bordo destro, senza uscire dal riquadro
                        ? (i % passo === 0 || i % passo >= Math.ceil(passo / 2)) && <span style={{ position: "absolute", right: 0 }}>{d.label}</span>
                        : i % passo === 0 ? d.label : ""}
                    </span>
                  ))}
                </div>
                {/* Dettaglio del giorno (passaggio del mouse o tocco) */}
                <div style={{ fontSize: 12.5, color: C.muted, marginTop: 10, minHeight: 19 }}>
                  {sel
                    ? <><b style={{ color: C.ink }}>{"fino" in sel
                          ? `settimana ${new Date(sel.date + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" })} – ${new Date((sel as WeekPoint).fino + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" })}`
                          : new Date(sel.date + "T12:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}</b>
                        {sel.ord > 0
                          ? <>{" · "}incasso <b style={{ color: C.ink }}>{euro(sel.fat)}</b> · {sel.ord} {sel.ord === 1 ? "ordine" : "ordini"} · ordine medio {euro(sel.avg)}</>
                          : " · nessun ordine"}</>
                    : "Passa sopra una barra (o toccala) per il dettaglio del giorno"}
                </div>
              </>
            );
          })()}
        </div>

        {/* ── Panini + Orari ── */}
        <div style={{ marginBottom: 14 }}>
          <RankedList title="🍔 Panini più venduti" items={stats.topPanini} color={C.blue} />
        </div>

        <SpecialStatsCard stats={specialStats}
          scope={specialScope} onScope={setSpecialScope}
          loading={specialScope === "tutto" && storico === null}
          etichetta={specialScope === "tutto" ? (primoGiorno ? `tutto lo storico, dal ${fmtGiorno(primoGiorno)}` : "tutto lo storico") : etichettaPeriodo} />

        <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 16, marginBottom: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: C.ink }}>Orario di ritiro</div>
                {stats.fasciaPunta && <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>Fascia intensa: <strong>{stats.fasciaPunta}</strong></div>}
              </div>
              {stats.oraPunta && (
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 11, color: C.muted, marginBottom: 2 }}>ora di punta</div>
                  <div style={{ fontSize: 28, fontWeight: 700, color: C.blue, lineHeight: 1 }}>{stats.oraPunta}</div>
                </div>
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {stats.slotRitiro.map(s => (
                <div key={s.label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 13, color: s.label === stats.oraPunta ? C.blue : C.muted, fontWeight: s.label === stats.oraPunta ? 700 : 400, width: 40, flexShrink: 0 }}>{s.label}</span>
                  <MiniBar value={s.count} max={maxSlot} color={s.label === stats.oraPunta ? C.blue : "#f59e0b"} height={10} />
                  <span style={{ fontSize: 13, fontWeight: 700, width: 22, textAlign: "right" }}>{s.count}</span>
                </div>
              ))}
            </div>
          </div>


        <div className="stats-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
          {(() => {
            type AddOnTab = "extra" | "salse" | "bibite" | "sides" | "dolci";
            const tabItems: Record<AddOnTab, { name: string; qty: number; pct: number }[]> = {
              extra:  stats.topExtras,
              salse:  stats.topSalse,
              bibite: stats.topBibite,
              sides:  stats.topSides,
              dolci:  stats.topDolci,
            };
            const tabColor: Record<AddOnTab, string> = {
              extra: "#10b981", salse: "#8b5cf6", bibite: "#0ea5e9", sides: C.amber, dolci: C.redline,
            };
            const tabs: { id: AddOnTab; label: string }[] = [
              { id: "extra",  label: "Extra" },
              { id: "salse",  label: "Salse" },
              { id: "bibite", label: "Bibite" },
              { id: "sides",  label: "Sides" },
              { id: "dolci",  label: "Dolci" },
            ];
            return (
              <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 16 }}>
                <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
                  {tabs.map(t => (
                    <button key={t.id} onClick={() => setAddOnTab(t.id)}
                      style={{ padding: "5px 12px", borderRadius: 7, border: `1px solid ${addOnTab === t.id ? tabColor[t.id] : C.line}`,
                               background: addOnTab === t.id ? tabColor[t.id] : "#fff",
                               color: addOnTab === t.id ? "#fff" : C.ink,
                               fontWeight: addOnTab === t.id ? 700 : 400, fontSize: 12.5, cursor: "pointer" }}>
                      {t.label}
                    </button>
                  ))}
                </div>
                {tabItems[addOnTab].length === 0
                  ? <div style={{ color: C.muted, fontSize: 13 }}>Nessun dato nel periodo.</div>
                  : tabItems[addOnTab].map((item, i) => {
                      const max = tabItems[addOnTab][0]?.qty ?? 1;
                      return (
                        <div key={item.name} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                          <span style={{ fontSize: 11, color: C.muted, width: 14, textAlign: "right" }}>{i + 1}</span>
                          <span style={{ fontSize: 13, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</span>
                          <MiniBar value={item.qty} max={max} color={tabColor[addOnTab]} />
                          <span style={{ fontSize: 12, color: C.muted, width: 28, textAlign: "right" }}>{item.qty}</span>
                        </div>
                      );
                    })
                }
              </div>
            );
          })()}

          <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>📅 Per giorno della settimana</div>
            {stats.byDow.some(d => d.prevFat !== undefined) && (
              <div style={{ display: "flex", gap: 12, marginBottom: 10, fontSize: 11 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: C.blue, display: "inline-block" }} />Periodo</span>
                <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: "#A8B4E8", display: "inline-block" }} />Precedente</span>
              </div>
            )}
            <div style={{ display: "flex", gap: 6, alignItems: "flex-end", height: 90 }}>
              {stats.byDow.map(d => {
                const maxAll = Math.max(...stats.byDow.map(x => Math.max(x.fat, x.prevFat ?? 0)), 1);
                const h     = Math.round((d.fat / maxAll) * 100);
                const hPrev = d.prevFat !== undefined ? Math.round((d.prevFat / maxAll) * 100) : null;
                const diff  = d.prevFat !== undefined && d.prevFat > 0
                  ? ((d.fat - d.prevFat) / d.prevFat * 100)
                  : null;
                return (
                  <div key={d.label} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3, cursor: "pointer" }}
                    onMouseEnter={() => setDowTip(d)} onMouseLeave={() => setDowTip(null)}
                    onClick={() => setDowTip(v => v?.label === d.label ? null : d)}>
                    {/* Barre affiancate */}
                    <div style={{ width: "100%", display: "flex", gap: 1, alignItems: "flex-end", height: 80 }}>
                      <div style={{ flex: 1, height: `${h}%`, minHeight: d.fat > 0 ? 3 : 0,
                        background: d.fat > 0 ? C.blue : C.line, borderRadius: "3px 3px 0 0",
                        opacity: dowTip?.label === d.label ? 0.75 : 1 }} />
                      {hPrev !== null && (
                        <div style={{ flex: 1, height: `${hPrev}%`, minHeight: (d.prevFat ?? 0) > 0 ? 3 : 0,
                          background: "#A8B4E8", borderRadius: "3px 3px 0 0", opacity: 0.7 }} />
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: dowTip?.label === d.label ? C.blue : C.muted, fontWeight: dowTip?.label === d.label ? 700 : 400 }}>{d.label}</div>
                  </div>
                );
              })}
            </div>
            {dowTip && (() => {
              const diff = dowTip.prevFat !== undefined && dowTip.prevFat > 0
                ? ((dowTip.fat - dowTip.prevFat) / dowTip.prevFat * 100)
                : null;
              return (
                <div style={{ marginTop: 10, padding: "8px 12px", background: C.surface, borderRadius: 8, fontSize: 12.5, lineHeight: 1.7 }}>
                  <strong>{dowTip.label}</strong>
                  {" · "}Incasso: {euro(dowTip.fat)}
                  {dowTip.prevFat !== undefined && <span style={{ color: C.muted }}> (prec. {euro(dowTip.prevFat)})</span>}
                  {diff !== null && <span style={{ color: diff >= 0 ? C.green : "#ef4444", fontWeight: 700 }}> {diff >= 0 ? "+" : ""}{diff.toFixed(0)}%</span>}
                  {" · "}Ordini: {dowTip.ord}
                  {dowTip.avg > 0 && ` · Media: ${euro(dowTip.avg)}`}
                </div>
              );
            })()}
          </div>
        </div>

        {/* ── Preferenze menù ── */}
        <div className="stats-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>🍟 Preferenze menù</div>
            {stats.menuTot === 0
              ? <div style={{ color: C.muted, fontSize: 13 }}>Nessun ordine con menù nel periodo.</div>
              : (<>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <div>
                    <div style={{ fontSize: 12, color: C.muted }}>Patatine fritte</div>
                    <div style={{ fontSize: 20, fontWeight: 800 }}>
                      {Math.round((1 - stats.pateDolciCount / stats.menuTot) * 100)}%
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 12, color: C.muted }}>Patate dolci (+1€)</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: "#f59e0b" }}>
                      {Math.round(stats.pateDolciCount / stats.menuTot * 100)}%
                    </div>
                  </div>
                </div>
                <div style={{ height: 10, borderRadius: 5, background: C.line, overflow: "hidden", display: "flex" }}>
                  <div style={{ width: `${(1 - stats.pateDolciCount / stats.menuTot) * 100}%`, background: C.blue }} />
                  <div style={{ flex: 1, background: "#f59e0b" }} />
                </div>
                <div style={{ fontSize: 11, color: C.muted, marginTop: 6 }}>Su {stats.menuTot} menù ordinati</div>
              </>)
            }
          </div>
        </div>

      </>)}
    </div>
  );
}

function ExportPanel({ from, to, onFromChange, onToChange }: { from: string; to: string; onFromChange: (v: string) => void; onToChange: (v: string) => void }) {
  const [formato, setFormato] = useState<"xlsx" | "csv">("xlsx");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const esporta = async () => {
    if (from > to) { setErr("La data iniziale è successiva a quella finale."); return; }
    setBusy(true); setErr(null); setMsg(null);
    try {
      const orders = await fetchOrdersRange(from, to);
      if (!orders.length) { setErr("Nessun ordine nel periodo selezionato."); return; }
      const rows = buildRows(orders);
      const nome = `riepilogo-gestionale_${from}_${to}`;
      if (formato === "csv") downloadCSV(rows, nome);
      else await downloadXLSX(rows, summarize(orders), nome);
      setMsg(`Esportati ${orders.length} ordini.`);
    } catch (e) {
      console.error("[Cheebo] export", e);
      setErr("Export non riuscito. Controlla la connessione e riprova.");
    } finally { setBusy(false); }
  };

  const opt = (on: boolean): React.CSSProperties => ({
    flex: 1, padding: "10px 12px", borderRadius: 9, fontSize: 13.5, fontWeight: 700, cursor: "pointer",
    border: `1px solid ${on ? C.blue : C.line}`, background: on ? C.blue : C.bg, color: on ? "#fff" : C.ink,
  });
  const dateInp: React.CSSProperties = { ...inp, padding: "9px 11px", fontSize: 13.5 };

  return (
    <div style={{ marginTop: 26, border: `1px solid ${C.line}`, borderRadius: 14, padding: 18 }}>
      <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 3, display: "flex", alignItems: "center", gap: 7 }}>
        <Download size={16} /> Esporta riepilogo
      </div>
      <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.5, marginBottom: 14 }}>
        Documento gestionale, <b>privo di valore fiscale</b>: la chiusura fiscale resta a carico del registratore telematico.
        Serve a confrontare gli incassi per metodo di pagamento con la chiusura dell'RT. Non contiene dati dei clienti.
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 13 }}>
        <label style={{ flex: "1 1 150px" }}>
          <div style={{ fontSize: 10.5, letterSpacing: 1.2, textTransform: "uppercase", color: C.muted, fontWeight: 700, marginBottom: 5 }}>Dal</div>
          <input type="date" value={from} max={to} onChange={(e) => onFromChange(e.target.value)} style={dateInp} />
        </label>
        <label style={{ flex: "1 1 150px" }}>
          <div style={{ fontSize: 10.5, letterSpacing: 1.2, textTransform: "uppercase", color: C.muted, fontWeight: 700, marginBottom: 5 }}>Al</div>
          <input type="date" value={to} min={from} onChange={(e) => onToChange(e.target.value)} style={dateInp} />
        </label>
      </div>

      <div style={{ fontSize: 10.5, letterSpacing: 1.2, textTransform: "uppercase", color: C.muted, fontWeight: 700, marginBottom: 6 }}>Formato</div>
      <div style={{ display: "flex", gap: 8, marginBottom: 7 }}>
        <button onClick={() => setFormato("xlsx")} style={opt(formato === "xlsx")}>
          Excel (.xlsx)
          <div style={{ fontSize: 10.5, fontWeight: 600, opacity: 0.75, marginTop: 2 }}>Due fogli, importi sommabili</div>
        </button>
        <button onClick={() => setFormato("csv")} style={opt(formato === "csv")}>
          CSV
          <div style={{ fontSize: 10.5, fontWeight: 600, opacity: 0.75, marginTop: 2 }}>Solo dettaglio, universale</div>
        </button>
      </div>
      <div style={{ fontSize: 11.5, color: C.muted, marginBottom: 13, lineHeight: 1.45 }}>
        {formato === "xlsx"
          ? "Consigliato per il commercialista: foglio Dettaglio + foglio Riepilogo per servizio, con i totali già pronti."
          : "Da usare se il file va importato in un altro gestionale. Si apre in Excel italiano senza ritocchi."}
      </div>

      {err && <div style={{ color: C.redline, fontSize: 12.5, marginBottom: 9, fontWeight: 600 }}>{err}</div>}
      {msg && <div style={{ color: C.green, fontSize: 12.5, marginBottom: 9, fontWeight: 600 }}>{msg}</div>}

      <button onClick={esporta} disabled={busy} style={{ ...btn("primary"), width: "100%", padding: "13px", opacity: busy ? 0.5 : 1, cursor: busy ? "default" : "pointer" }}>
        {busy ? "Preparazione…" : `Scarica ${formato === "xlsx" ? "Excel" : "CSV"}`}
      </button>
    </div>
  );
}
function Money({ label, value, color, big }: { label: string; value: number; color?: string; big?: boolean }) {
  return (
    <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: "13px 15px" }}>
      <div style={{ fontSize: 10.5, letterSpacing: 1, textTransform: "uppercase", color: C.muted, fontWeight: 600, marginBottom: 4 }}>{label}</div>
      <div className="arch" style={{ fontWeight: 800, fontSize: big ? 28 : 22, color: color ?? C.blue, lineHeight: 1 }}>{euro(value)}</div>
    </div>
  );
}

/* ---------------- MENU ---------------- */
/** `_archivio`: nuova voce creata dall'Archivio special (non va mostrata nelle sezioni). */
type EditItem = MenuItem & { allergStr?: string; _new?: boolean; _archivio?: boolean };

/** Special archiviato: disattivato e senza sessioni future. Vive nell'Archivio
 *  special in fondo al menu, fuori dalle sezioni; resta nelle statistiche. */
const isArchivedSpecial = (it: MenuItem): boolean =>
  !!it.special && !it.active && !it.special.serviceKeys.some((k) => !isPastServiceKey(k));
type SpecialDraft = { serviceKeys: string[]; stock: number; patty?: number };
function MenuSection() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [editing, setEditing] = useState<EditItem | null>(null);
  const sessioni = useMemo(() => upcomingSessions(), []);
  useEffect(() => subscribeMenu(setItems, false), []);
  const activeCount = items.filter((i) => i.active).length;
  const blank = (type: MenuType): EditItem => isPanino(type)
    ? { id: "new_" + Date.now(), type, name: "", desc: "", solo: 0, menu: 0, veg: false, griddle: type === "smash", allergens: [], active: true, order: items.length, _new: true, allergStr: "",
        basePatty: 1, upgrades: type === "smash" ? ["doppio", "triplo"] : [] }
    : { id: "new_" + Date.now(), type, name: "", price: 0, active: true, order: items.length, _new: true };

  const [archivioAperto, setArchivioAperto] = useState(false);
  const archiviati = items.filter(isArchivedSpecial);

  /* Trascinamento dalla maniglia (puntini): pointer events, quindi funziona
     con mouse e dito. Si rilascia prima di una voce o in fondo a una sezione;
     tra sezioni solo i panini (Smashburgers ↔ Burgers). */
  const [drag, setDrag] = useState<{ id: string; name: string; type: MenuType; x: number; y: number } | null>(null);
  const [drop, setDrop] = useState<{ type: MenuType; beforeId: string | null } | null>(null);
  const [dragErr, setDragErr] = useState("");
  const dragRef = useRef<{ id: string; type: MenuType } | null>(null);
  const dropRef = useRef<{ type: MenuType; beforeId: string | null } | null>(null);
  const lastY = useRef(0);
  const itemsRef = useRef(items); itemsRef.current = items;

  const targetAt = (x: number, y: number): { type: MenuType; beforeId: string | null } | null => {
    const d = dragRef.current; if (!d) return null;
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const row = el?.closest("[data-menu-row]") as HTMLElement | null;
    const secEl = el?.closest("[data-menu-section]") as HTMLElement | null;
    if (!secEl) return null;
    const type = secEl.dataset.menuSection as MenuType;
    if (!canMoveTo(d.type, type)) return null;
    if (!row) return { type, beforeId: null };
    const r = row.getBoundingClientRect();
    if (y < r.top + r.height / 2) return { type, beforeId: row.dataset.menuRow! };
    const next = row.nextElementSibling?.closest("[data-menu-row]") as HTMLElement | null;
    return { type, beforeId: next?.dataset.menuRow ?? null };
  };

  const startDrag = (it: MenuItem, e: React.PointerEvent) => {
    if (editing || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    setDragErr("");
    dragRef.current = { id: it.id, type: it.type };
    lastY.current = e.clientY;
    setDrag({ id: it.id, name: it.name || "—", type: it.type, x: e.clientX, y: e.clientY });
    const move = (ev: PointerEvent) => {
      lastY.current = ev.clientY;
      setDrag((d) => d && { ...d, x: ev.clientX, y: ev.clientY });
      const t = targetAt(ev.clientX, ev.clientY);
      dropRef.current = t; setDrop(t);
    };
    // scorrimento automatico vicino ai bordi dello schermo
    const scroller = window.setInterval(() => {
      const y = lastY.current, edge = 70;
      if (y < edge) window.scrollBy(0, -Math.ceil((edge - y) / 4));
      else if (y > window.innerHeight - edge) window.scrollBy(0, Math.ceil((y - (window.innerHeight - edge)) / 4));
    }, 16);
    const end = async (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.clearInterval(scroller);
      const t = ev.type === "pointerup" ? dropRef.current : null;
      const d = dragRef.current;
      dragRef.current = null; dropRef.current = null;
      setDrag(null); setDrop(null);
      if (!t || !d) return;
      const moves = planMenuMove(itemsRef.current, SECTIONS.map((x) => x.type), d.id, t.type, t.beforeId);
      if (!moves.length) return;
      // aggiornamento ottimistico: la lista non "salta indietro" in attesa di Firestore
      setItems((cur) => cur.map((i) => { const m = moves.find((x) => x.id === i.id); return m ? { ...i, order: m.order, ...(m.type ? { type: m.type } : {}) } : i; })
        .sort((a, b) => a.order - b.order));
      try { await saveMenuOrder(moves); }
      catch { setDragErr("Spostamento non salvato: controlla la connessione e riprova."); }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  const dropLine = <div aria-hidden="true" style={{ height: 3, borderRadius: 2, background: C.blue, margin: "-1px 0" }} />;
  const toEdit = (it: MenuItem, patch: Partial<EditItem> = {}): EditItem =>
    ({ ...it, griddle: occupiesGriddle(it), allergStr: (it.allergens ?? []).join(","),
       ...(isPanino(it.type) ? { basePatty: basePattyOf(it), upgrades: availableFormats(it).filter((f): f is UpgradeId => f !== baseFormat(it)) } : {}),
       ...patch });
  const blankArchivio = (): EditItem => ({
    id: "new_" + Date.now(), type: "smash", name: "", desc: "", solo: 0, menu: 0, veg: false, griddle: true, allergens: [],
    active: false, order: items.length, _new: true, _archivio: true, allergStr: "", special: { serviceKeys: [], stock: 20 },
  });

  const save = async (e: EditItem) => {
    const { _new, _archivio, allergStr, ...rest } = e;
    const base = { ...rest } as MenuItem;
    if (isPanino(e.type)) {
      base.allergens = (allergStr ?? "").split(",").map((s) => Number(s.trim())).filter((x) => !Number.isNaN(x));
      base.basePatty = basePattyOf(base);
      base.upgrades = (base.upgrades ?? []).filter((f) => FORMATS[f].patty > base.basePatty!);
    } else delete base.griddle; // il flag piastra non ha senso su sides/dolci/drink
    // special: le sessioni dei giorni passati non servono più (le statistiche
    // leggono gli ordini, non questo elenco) → si tolgono al salvataggio
    if (base.special) base.special = { ...base.special, serviceKeys: [...new Set(base.special.serviceKeys)].filter((k) => !isPastServiceKey(k)).sort(compareServiceKeys) };
    await saveItem(base);
    setEditing(null);
  };

  return (
    <div style={{ maxWidth: 760, margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 12, color: C.muted }}>Le modifiche compaiono sul sito cliente in tempo reale</div>
        <div><span className="arch" style={{ fontWeight: 800, fontSize: 22, color: C.blue }}>{activeCount}</span> <span style={{ fontSize: 11, color: C.muted, textTransform: "uppercase" }}>attivi</span></div>
      </div>
      {dragErr && <div role="alert" style={{ marginTop: 12, fontSize: 13, color: C.danger, background: "#FDECE8", border: `1px solid #F3C9BC`, borderRadius: 9, padding: "8px 12px" }}>{dragErr}</div>}
      {SECTIONS.map((sec) => {
        const vietata = !!drag && !canMoveTo(drag.type, sec.type);
        const qui = drop?.type === sec.type;
        return (
        <div key={sec.type} data-menu-section={sec.type} style={{ opacity: vietata ? 0.35 : 1, transition: "opacity .15s" }}>
          <div className="arch" style={{ fontWeight: 900, fontSize: "clamp(26px,7vw,38px)", color: C.ghost, letterSpacing: -1, marginTop: 24, marginBottom: 6 }}>{sec.label}</div>
          {items.filter((i) => i.type === sec.type && !isArchivedSpecial(i)).map((it) =>
            editing?.id === it.id
              ? <EditForm key={it.id} item={editing} onChange={setEditing} onSave={save} onCancel={() => setEditing(null)} sessioni={sessioni} onDelete={async () => { await removeItem(it.id); setEditing(null); }} />
              : <div key={it.id} data-menu-row={it.id}>
                  {qui && drop?.beforeId === it.id && dropLine}
                  <MenuRow item={it} dragging={drag?.id === it.id} canDrag={!editing} onGrip={(e) => startDrag(it, e)}
                    onToggle={() => setActive(it.id, !it.active)} onEdit={() => setEditing(toEdit(it))} />
                </div>
          )}
          {qui && drop?.beforeId === null && dropLine}
          {editing?._new && !editing._archivio && editing.type === sec.type && <EditForm item={editing} onChange={setEditing} onSave={save} onCancel={() => setEditing(null)} sessioni={sessioni} />}
          {!(editing?._new && !editing._archivio && editing.type === sec.type) && <button onClick={() => setEditing(blank(sec.type))} style={{ display: "flex", alignItems: "center", gap: 8, background: C.surface, color: C.blue, border: `1px dashed ${C.blue}`, borderRadius: 10, padding: "11px 16px", fontSize: 14, fontWeight: 600, cursor: "pointer", width: "100%", marginTop: 10 }}>+ Aggiungi in {sec.label}</button>}
        </div>
        );
      })}
      {drag && (
        <div aria-hidden="true" style={{ position: "fixed", left: drag.x + 14, top: drag.y - 16, zIndex: 60, pointerEvents: "none", background: "#fff", border: `1px solid ${C.blue}`,
          color: C.blue, borderRadius: 9, padding: "6px 11px", fontSize: 13, fontWeight: 700, boxShadow: "0 6px 18px rgba(30,30,80,.18)", whiteSpace: "nowrap" }}>
          {drag.name}
        </div>
      )}
      {/* ── Archivio special: fuori vista, ripubblicabili ── */}
      <div style={{ marginTop: 30, border: `1px solid ${C.line}`, borderRadius: 12, background: C.surface }}>
        <button onClick={() => setArchivioAperto((o) => !o)} aria-expanded={archivioAperto}
          style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, background: "none", border: "none", padding: "13px 15px", cursor: "pointer", textAlign: "left", color: C.ink }}>
          <span style={{ color: C.amber, fontSize: 15 }}>★</span>
          <span style={{ flex: 1 }}>
            <span style={{ fontWeight: 700, fontSize: 14.5 }}>Archivio special</span>
            <span style={{ fontSize: 12.5, color: C.muted }}> · {archiviati.length} {archiviati.length === 1 ? "special passato" : "special passati"}</span>
          </span>
          <ChevronDown size={16} color={C.muted} style={{ transform: archivioAperto ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
        </button>
        {archivioAperto && (
          <div style={{ padding: "0 15px 14px" }}>
            <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.45, marginBottom: 6 }}>
              Special non più in vendita: non compaiono sul sito né in cassa, ma restano nelle statistiche.
              "Ripubblica" lo rimette in vendita scegliendo le sessioni.
            </div>
            {archiviati.length === 0 && !(editing?._archivio) && <div style={{ fontSize: 13, color: C.muted, padding: "8px 0" }}>Nessuno special archiviato.</div>}
            {archiviati.map((it) => editing?.id === it.id
              ? <EditForm key={it.id} item={editing} onChange={setEditing} onSave={save} onCancel={() => setEditing(null)} sessioni={sessioni} onDelete={async () => { await removeItem(it.id); setEditing(null); }} />
              : (
                <div key={it.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0", borderBottom: `1px solid ${C.line}` }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14.5, display: "flex", alignItems: "center", gap: 6 }}>{it.name || "—"}{it.veg && <Leaf size={13} color={C.veg} />}</div>
                    <div style={{ fontSize: 12, color: C.muted }}>★ special · {euro(it.solo ?? 0)}</div>
                  </div>
                  <button onClick={() => setEditing(toEdit(it, { active: true }))} title="Rimettilo in vendita scegliendo le sessioni"
                    style={{ ...btn("soft"), padding: "7px 12px", fontSize: 12.5, display: "flex", alignItems: "center", gap: 5, color: C.blue }}>
                    <RotateCcw size={13} /> Ripubblica
                  </button>
                  <button onClick={() => setEditing(toEdit(it))} aria-label={`Modifica ${it.name}`} style={{ width: 34, height: 34, borderRadius: 9, background: "#fff", border: `1px solid ${C.line}`, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><Pencil size={15} color={C.ink} /></button>
                </div>
              ))}
            {editing?._new && editing._archivio
              ? <EditForm item={editing} onChange={setEditing} onSave={save} onCancel={() => setEditing(null)} sessioni={sessioni} />
              : <button onClick={() => setEditing(blankArchivio())}
                  style={{ display: "flex", alignItems: "center", gap: 8, background: "#fff", color: C.blue, border: `1px dashed ${C.blue}`, borderRadius: 10, padding: "10px 14px", fontSize: 13.5, fontWeight: 600, cursor: "pointer", width: "100%", marginTop: 10 }}>
                  + Aggiungi uno special passato
                </button>}
          </div>
        )}
      </div>

      <div style={{ marginTop: 26, padding: "13px 15px", background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, fontSize: 12.5, color: C.muted, lineHeight: 1.5 }}>
        <b style={{ color: C.ink }}>Struttura standard automatica:</b> ogni panino ha Solo panino / Menu e gli Extra. Il formato a listino dipende dai patty di base; Doppio (+2€) e Triplo (+4€) solo se spuntati nel panino.
      </div>
    </div>
  );
}
function MenuRow({ item, onToggle, onEdit, onGrip, dragging, canDrag }: {
  item: MenuItem; onToggle: () => void; onEdit: () => void;
  onGrip: (e: React.PointerEvent) => void; dragging: boolean; canDrag: boolean;
}) {
  const off = !item.active;
  const panino = isPanino(item.type);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 0", borderBottom: `1px solid ${C.line}`, opacity: dragging ? 0.3 : off ? 0.55 : 1 }}>
      <span onPointerDown={onGrip} title={canDrag ? (panino ? "Trascina per spostare (anche tra Smashburgers e Burgers)" : "Trascina per riordinare") : undefined}
        aria-label={`Sposta ${item.name}`}
        style={{ flexShrink: 0, display: "flex", padding: "8px 4px", margin: "-8px -4px", cursor: canDrag ? (dragging ? "grabbing" : "grab") : "default", touchAction: "none", userSelect: "none" }}>
        <GripVertical size={16} color={canDrag ? "#9C9CB8" : "#C7C7DA"} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontWeight: 700, fontSize: 15 }}>{item.name || "—"}</span>{item.veg && <Leaf size={13} color={C.veg} />}
          {off && <span style={{ fontSize: 10, fontWeight: 700, color: C.muted, background: C.surface, border: `1px solid ${C.line}`, borderRadius: 20, padding: "1px 8px" }}>NON IN VENDITA</span>}
        </div>
        {panino && <div style={{ fontSize: 12, color: C.muted, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.desc}</div>}
        <div style={{ fontSize: 12.5, color: item.special ? C.amber : C.blue, fontWeight: 600, marginTop: 3 }}>{item.special ? `★ special · ${euro(item.solo ?? 0)}` : panino ? `solo ${euro(item.solo ?? 0)} · menu ${euro(item.menu ?? 0)}${basePattyOf(item) > 1 ? ` · ${basePattyOf(item)} patty` : ""}` : euro(item.price ?? 0)}</div>
      </div>
      <Switch on={item.active} onClick={onToggle} />
      <button onClick={onEdit} style={{ width: 34, height: 34, borderRadius: 9, background: C.surface, border: `1px solid ${C.line}`, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><Pencil size={15} color={C.ink} /></button>
    </div>
  );
}
/* Cosa manca perché la voce sia salvabile: lista vuota = si può salvare.
   Serve a SPIEGARE il blocco invece di limitarsi a disattivare il tasto, per
   qualsiasi tipo di voce. Lo special vive fuori menù, quindi il prezzo menu
   non è richiesto; conta solo il prezzo (`solo`) e almeno una sessione. */
function mancanzeVoce(item: EditItem): string[] {
  const m: string[] = [];
  if (!item.name.trim()) m.push("il nome");
  if (isPanino(item.type)) {
    if (!(Number(item.solo) > 0)) m.push(item.special ? "il prezzo dello special" : "il prezzo «solo»");
    if (!item.special && !(Number(item.menu) > 0)) m.push("il prezzo «menu»");
    // uno special DISATTIVATO senza sessioni è "archiviato": non compare da
    // nessuna parte ma tiene il nome per le statistiche degli ordini passati
    if (item.special && item.active && item.special.serviceKeys.filter((k) => !isPastServiceKey(k)).length === 0) m.push("almeno una sessione futura per lo special (oppure disattivalo per archiviarlo)");
  } else if (!(Number(item.price) > 0)) {
    m.push("il prezzo");
  }
  return m;
}

/* ----------------------------------------------------------------------------
   Configurazione di uno special: pezzi e patty per pezzo, sessioni in cui è
   attivo. Le sessioni si aggiungono per PERIODO (dal/al + servizi, per special
   che durano settimane) o singolarmente nella griglia dei prossimi giorni.
   Le sessioni di giorni passati non si mostrano e si tolgono al salvataggio.
   ---------------------------------------------------------------------------- */
/* Numero intero in un intervallo. Il testo digitato vive in uno stato locale e
   si corregge solo all'uscita dal campo: correggerlo a ogni tasto (come prima)
   rendeva impossibile svuotare il campo, quindi digitando "2" dopo "1" si
   otteneva "12" → riportato al massimo (5 patty, 200 pezzi). Ora il campo si
   può svuotare e, se il numero supera il massimo, vale l'ultima cifra. */
function IntInput({ value, min, max, onChange, disabled, style }: {
  value: number; min: number; max: number; onChange: (n: number) => void; disabled?: boolean; style?: React.CSSProperties;
}) {
  const [text, setText] = useState(String(value));
  const [focus, setFocus] = useState(false);
  useEffect(() => { if (!focus) setText(String(value)); }, [value, focus]);
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  return (
    <input type="text" inputMode="numeric" pattern="[0-9]*" value={text} disabled={disabled}
      onFocus={(e) => { setFocus(true); e.currentTarget.select(); }}
      onChange={(e) => {
        // oltre il massimo vale l'ultima cifra digitata: "1" + "2" con max 5 → "2"
        let t = e.target.value.replace(/\D/g, "");
        while (t.length > 1 && Number(t) > max) t = t.slice(1);
        if (t.length > 1) t = String(Number(t));
        setText(t);
        const n = Number(t);
        if (t !== "" && n >= min && n <= max) onChange(n);
      }}
      onBlur={() => { setFocus(false); const n = clamp(Number(text) || min); setText(String(n)); if (n !== value) onChange(n); }}
      style={style} />
  );
}

function SpecialEditor({ special, griddle, active, sessioni, onChange }: {
  special: SpecialDraft; griddle: boolean; active: boolean; sessioni: UpcomingSession[];
  onChange: (sp: SpecialDraft) => void;
}) {
  const oggi = dateKey(new Date());
  const fineMese = (() => { const d = new Date(); return dateKey(new Date(d.getFullYear(), d.getMonth() + 1, 0)); })();
  const [dal, setDal] = useState(oggi);
  const [al, setAl] = useState(fineMese);
  const [servizi, setServizi] = useState<string[]>(SERVICE_LABELS);
  const [elencoAperto, setElencoAperto] = useState(false);

  const keys = [...new Set(special.serviceKeys)];
  const future = keys.filter((k) => !isPastServiceKey(k)).sort(compareServiceKeys);
  const passate = keys.length - future.length;
  const periodo = sessionsBetween(dal, al, servizi);
  const nuove = periodo.filter((k) => !keys.includes(k));
  const setKeys = (ks: string[]) => onChange({ ...special, serviceKeys: [...new Set(ks)].sort(compareServiceKeys) });
  const toggle = (k: string) => setKeys(keys.includes(k) ? keys.filter((x) => x !== k) : [...keys, k]);

  // elenco raggruppato per giorno: "Mar 10/11" → ["Pranzo", "Cena"]
  const perGiorno = future.reduce((acc, k) => {
    const [giorno, servizio] = formatServiceKey(k).split(" · ");
    (acc[giorno] ??= []).push({ k, servizio });
    return acc;
  }, {} as Record<string, { k: string; servizio: string }[]>);

  const lbl: React.CSSProperties = { fontSize: 11.5, color: C.muted, marginBottom: 4 };
  const dateInp: React.CSSProperties = { ...inp, padding: "8px 10px", fontSize: 13 };
  const chip = (on: boolean): React.CSSProperties => ({ cursor: "pointer", borderRadius: 8, padding: "6px 12px", fontSize: 12.5, fontWeight: 600,
    background: on ? C.blue : C.bg, color: on ? "#fff" : C.ink, border: `1px solid ${on ? C.blue : C.line}` });

  return (
    <div style={{ marginTop: 14, background: "#FFF6E9", border: "1px solid #F2D9AE", borderRadius: 10, padding: "12px 14px" }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1.1, textTransform: "uppercase", color: "#8A5B12", marginBottom: 10 }}>★ Configurazione special</div>

      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <label style={{ flex: "0 0 130px" }}>
          <div style={lbl}>Pezzi per sessione</div>
          <IntInput value={special.stock} min={1} max={200} onChange={(n) => onChange({ ...special, stock: n })} style={inp} />
        </label>
        <label style={{ flex: "0 0 130px" }}>
          <div style={lbl}>Patty per pezzo</div>
          <IntInput value={special.patty ?? 1} min={1} max={5} disabled={!griddle} onChange={(n) => onChange({ ...special, patty: n })}
            style={{ ...inp, opacity: griddle ? 1 : 0.5 }} />
        </label>
        <div style={{ flex: "1 1 200px", fontSize: 11.5, color: "#8A5B12", lineHeight: 1.45, alignSelf: "flex-end", paddingBottom: 4 }}>
          {griddle
            ? <>Ogni pezzo occupa <b>{special.patty ?? 1} patty</b> sulla piastra (es. 2 per un panino con doppio patty).</>
            : <>La voce non è "da piastra": non occupa patty.</>}
        </div>
      </div>

      {/* Aggiungi per periodo */}
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid #F2D9AE" }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink, marginBottom: 8 }}>Aggiungi un periodo</div>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
          <label><div style={lbl}>Dal</div><input type="date" value={dal} min={oggi} onChange={(e) => setDal(e.target.value)} style={dateInp} /></label>
          <label><div style={lbl}>Al</div><input type="date" value={al} min={dal} onChange={(e) => setAl(e.target.value)} style={dateInp} /></label>
          <div style={{ display: "flex", gap: 6 }}>
            {SERVICE_LABELS.map((l) => {
              const on = servizi.includes(l);
              return <button key={l} type="button" aria-pressed={on} onClick={() => setServizi(on ? servizi.filter((x) => x !== l) : [...servizi, l])} style={chip(on)}>{l}</button>;
            })}
          </div>
          <button type="button" disabled={nuove.length === 0} onClick={() => setKeys([...keys, ...nuove])}
            style={{ ...btn("primary"), padding: "8px 14px", fontSize: 13, opacity: nuove.length ? 1 : 0.5 }}>
            {nuove.length ? `Aggiungi ${nuove.length} session${nuove.length === 1 ? "e" : "i"}` : periodo.length ? "Già tutte selezionate" : "Nessuna sessione"}
          </button>
        </div>
        <div style={{ fontSize: 11.5, color: C.muted, marginTop: 6 }}>Segue gli orari del locale (lunedì chiuso, pranzo solo da martedì a venerdì).</div>
      </div>

      {/* Prossimi giorni: selezione singola */}
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid #F2D9AE" }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink, marginBottom: 8 }}>Prossimi giorni</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {Object.entries(sessioni.reduce((acc, sess) => { (acc[sess.dayLabel] ??= []).push(sess); return acc; }, {} as Record<string, UpcomingSession[]>))
            .map(([giorno, delGiorno]) => (
              <div key={giorno} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 74, flexShrink: 0, fontSize: 12, fontWeight: 700, color: C.ink }}>{giorno}</span>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {delGiorno.map((sess) => (
                    <button key={sess.serviceKey} type="button" title={sess.serviceKey} onClick={() => toggle(sess.serviceKey)} style={chip(keys.includes(sess.serviceKey))}>{sess.label}</button>
                  ))}
                </div>
              </div>
            ))}
        </div>
      </div>

      {/* Riepilogo */}
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid #F2D9AE", fontSize: 12.5, color: "#8A5B12", lineHeight: 1.5 }}>
        {future.length === 0
          ? (active
              ? <b>Nessuna sessione selezionata: lo special non comparirà.</b>
              : <><b>Special archiviato</b>: disattivato e senza sessioni, non compare sul sito né in cassa ma resta nelle statistiche degli ordini passati.</>)
          : <>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span>Attivo in <b>{future.length} session{future.length === 1 ? "e" : "i"}</b>, da <b>{formatServiceKey(future[0])}</b> a <b>{formatServiceKey(future[future.length - 1])}</b>.</span>
                <button type="button" onClick={() => setElencoAperto((o) => !o)} style={{ background: "none", border: "none", color: C.blue, fontWeight: 700, fontSize: 12.5, cursor: "pointer", padding: 0 }}>
                  {elencoAperto ? "Nascondi elenco" : "Mostra elenco"}
                </button>
                <button type="button" onClick={() => setKeys([])} style={{ background: "none", border: "none", color: C.danger, fontWeight: 700, fontSize: 12.5, cursor: "pointer", padding: 0 }}>Togli tutte</button>
              </div>
              {elencoAperto && (
                <div style={{ display: "flex", flexDirection: "column", gap: 5, marginTop: 8, maxHeight: 220, overflowY: "auto", background: "#fff", border: "1px solid #F2D9AE", borderRadius: 8, padding: "8px 10px" }}>
                  {Object.entries(perGiorno).map(([giorno, voci]) => (
                    <div key={giorno} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ width: 74, flexShrink: 0, fontWeight: 700, color: C.ink, fontSize: 12 }}>{giorno}</span>
                      {voci.map(({ k, servizio }) => (
                        <button key={k} type="button" onClick={() => toggle(k)} title="Togli questa sessione"
                          style={{ display: "inline-flex", alignItems: "center", gap: 4, background: C.surface, border: `1px solid ${C.line}`, borderRadius: 6, padding: "3px 8px", fontSize: 12, color: C.ink, cursor: "pointer" }}>
                          {servizio} <X size={11} color={C.muted} />
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </>}
        {passate > 0 && (
          <div style={{ marginTop: 6, color: C.muted }}>
            {passate} session{passate === 1 ? "e passata" : "i passate"}: {passate === 1 ? "verrà tolta" : "verranno tolte"} al salvataggio.
          </div>
        )}
        <div style={{ marginTop: 6 }}>I pezzi valgono <b>per singola sessione</b>: ogni servizio riparte dal numero indicato. Finito lo stock, lo special appare "esaurito".</div>
      </div>
    </div>
  );
}

/* Formati di un panino: patty di base (fissa il formato a listino) e spunte
   per i formati superiori. Il formato base costa il prezzo di listino; doppio
   e triplo hanno i supplementi standard. Gli special hanno il proprio campo
   "Patty per pezzo" e nessun formato. */
function FormatiEditor({ item, onChange }: { item: EditItem; onChange: (e: EditItem) => void }) {
  const base = basePattyOf(item);
  const ups = item.upgrades ?? [];
  const setBase = (n: number) => onChange({ ...item, basePatty: n, upgrades: ups.filter((f) => FORMATS[f].patty > n) });
  const toggle = (f: UpgradeId) => onChange({ ...item, upgrades: ups.includes(f) ? ups.filter((x) => x !== f) : [...ups, f].sort((a, b) => FORMATS[a].patty - FORMATS[b].patty) });
  const chip = (on: boolean, disabled = false): React.CSSProperties => ({
    display: "inline-flex", alignItems: "center", gap: 7, padding: "7px 11px", borderRadius: 9, fontSize: 13, fontWeight: 600,
    border: `1px solid ${on ? C.blue : C.line}`, background: on ? "#EEF0FB" : C.bg, color: on ? C.blue : C.ink,
    cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.55 : 1, userSelect: "none",
  });
  const baseF = baseFormat(item);
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: "flex", gap: 22, flexWrap: "wrap", rowGap: 10 }}>
        <div>
          <div style={{ fontSize: 10.5, letterSpacing: 1.2, textTransform: "uppercase", color: C.muted, fontWeight: 700, marginBottom: 6 }}>Patty di base</div>
          <div role="radiogroup" aria-label="Patty di base" style={{ display: "flex", gap: 6 }}>
            {[1, 2, 3].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={base === n} onClick={() => setBase(n)}
                style={{ ...chip(base === n), width: 40, justifyContent: "center", padding: "7px 0" }}>{n}</button>
            ))}
          </div>
        </div>
        <div>
          <div style={{ fontSize: 10.5, letterSpacing: 1.2, textTransform: "uppercase", color: C.muted, fontWeight: 700, marginBottom: 6 }}>Ordinabile anche come</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {(["doppio", "triplo"] as UpgradeId[]).map((f) => {
              const diBase = FORMATS[f].patty <= base;
              const on = diBase ? FORMATS[f].patty === base : ups.includes(f);
              return (
                <label key={f} style={chip(on, diBase)} title={diBase ? "Formato già compreso nel panino" : undefined}>
                  <input type="checkbox" checked={on} disabled={diBase} onChange={() => toggle(f)}
                    style={{ width: 15, height: 15, margin: 0, accentColor: C.blue }} />
                  {FORMATS[f].label}
                  <span style={{ fontWeight: 500, opacity: 0.7 }}>{FORMATS[f].patty === base ? "di base" : diBase ? "—" : `+${FORMATS[f].surcharge}€`}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
      <div style={{ fontSize: 11.5, color: C.muted, marginTop: 6, lineHeight: 1.45 }}>
        A listino è <b>{FORMATS[baseF].label}</b> ({base} patty) al prezzo indicato
        {item.griddle ? "" : " · non è «da piastra»: i patty non occupano la piastra"}.
      </div>
    </div>
  );
}

function EditForm({ item, onChange, onSave, onCancel, onDelete, sessioni }: {
  item: EditItem; onChange: (e: EditItem) => void; onSave: (e: EditItem) => void;
  onCancel: () => void; onDelete?: () => void;
  /** sessioni proponibili per gli special */
  sessioni: UpcomingSession[];
}) {
  const set = (k: keyof EditItem, v: unknown) => onChange({ ...item, [k]: v } as EditItem);
  const panino = isPanino(item.type);
  const mancano = mancanzeVoce(item);
  const [provato, setProvato] = useState(false);
  const [confermaArchivio, setConfermaArchivio] = useState(false);
  // Non si blocca il tasto: al clic, se manca qualcosa lo si dice; altrimenti salva.
  const salva = () => { if (mancano.length) { setProvato(true); return; } onSave(item); };
  return (
    <div style={{ border: `1px solid ${C.blue}`, borderRadius: 12, padding: 16, marginTop: 12 }}>
      <Field label="Nome"><input value={item.name} onChange={(e) => set("name", e.target.value)} style={inp} /></Field>
      {panino ? (
        <>
          <Field label="Descrizione"><textarea value={item.desc ?? ""} onChange={(e) => set("desc", e.target.value)} rows={2} style={{ ...inp, resize: "vertical" }} /></Field>
          <div style={{ display: "flex", gap: 12 }}>
            <Field label="Prezzo solo (€)" flex><PriceInput value={item.solo} onChange={(v) => set("solo", v)} style={inp} ariaLabel="Prezzo solo" /></Field>
            <Field label="Prezzo menu (€)" flex><PriceInput value={item.menu} onChange={(v) => set("menu", v)} style={inp} ariaLabel="Prezzo menu" /></Field>
          </div>
          {item.special && <div style={{ fontSize: 11.5, color: "#8A5B12", marginTop: 4 }}>Lo special è <b>fuori menù</b>: conta il prezzo «solo». Il prezzo menu è facoltativo e, se lasciato a 0, viene ignorato.</div>}
          <Field label="Allergeni (es. 1,3,7)"><input value={item.allergStr ?? ""} onChange={(e) => set("allergStr", e.target.value)} style={inp} /></Field>
          {!item.special && <FormatiEditor item={item} onChange={onChange} />}
        </>
      ) : (
        <Field label="Prezzo (€)"><PriceInput value={item.price} onChange={(v) => set("price", v)} style={inp} ariaLabel="Prezzo" /></Field>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 6, flexWrap: "wrap", rowGap: 10 }}>
        {panino && <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, cursor: "pointer" }}><Switch on={!!item.veg} onClick={() => set("veg", !item.veg)} /> Vegetariano</label>}
        {panino && <label title="Se attivo, rientra nel limite della piastra (13 hamburger / 10 min). Se spento, ordinabile senza limiti." style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, cursor: "pointer" }}><Switch on={!!item.griddle} onClick={() => set("griddle", !item.griddle)} /> Da piastra (smash)</label>}
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, cursor: "pointer" }}><Switch on={item.active} onClick={() => set("active", !item.active)} /> Attivo sul sito</label>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, cursor: "pointer" }}>
          <Switch on={item.limitedStock != null} onClick={() => set("limitedStock", item.limitedStock != null ? null : 10)} />
          Scorta limitata
        </label>
        {item.limitedStock != null && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, paddingLeft: 36 }}>
            <span style={{ fontSize: 13, color: C.muted }}>Quantità disponibile:</span>
            <IntInput value={item.limitedStock} min={0} max={999} onChange={(n) => set("limitedStock", n)}
              style={{ width: 70, padding: "5px 8px", border: `1px solid ${C.line}`, borderRadius: 8, fontSize: 14, textAlign: "center" }} />
            <span style={{ fontSize: 12, color: C.muted }}>(0 = esaurito, item nascosto)</span>
          </div>
        )}
        {panino && (
          <label title="Proposta a disponibilità limitata: attiva solo nelle sessioni scelte, con un numero di pezzi per sessione."
                 style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, cursor: "pointer" }}>
            <Switch on={!!item.special} onClick={() => set("special", item.special ? undefined : { serviceKeys: [], stock: 20 } as SpecialDraft)} /> Special (pezzi limitati)
          </label>
        )}
      </div>

      {item.special && (
        <SpecialEditor special={item.special} griddle={!!item.griddle} active={item.active} sessioni={sessioni}
          onChange={(sp) => set("special", sp)} />
      )}
      {provato && mancano.length > 0 && (
        <div style={{ marginTop: 14, background: "#FFF4F0", border: `1px solid #F3C9BC`, color: C.redline, borderRadius: 10, padding: "10px 13px", fontSize: 12.5, lineHeight: 1.45 }}>
          Per salvare manca ancora: <b>{mancano.join(", ")}</b>.
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <button onClick={salva} style={{ ...btn("primary"), display: "flex", alignItems: "center", gap: 6 }}><Check size={15} /> Salva</button>
        <button onClick={onCancel} style={{ ...btn("soft"), display: "flex", alignItems: "center", gap: 6 }}><X size={15} /> Annulla</button>
        {item.special && !item._new && !isArchivedSpecial(item) && (
          <button onClick={() => { if (!confermaArchivio) { setConfermaArchivio(true); return; } onSave({ ...item, active: false, special: { ...item.special!, serviceKeys: [] } }); }}
            title="Toglie lo special dal sito e lo sposta nell'Archivio special, in fondo al menu"
            style={{ ...btn("soft"), display: "flex", alignItems: "center", gap: 6, color: confermaArchivio ? C.danger : C.ink }}>
            ★ {confermaArchivio ? "Conferma: togli dal sito" : "Archivia"}
          </button>
        )}
        {onDelete && <button onClick={onDelete} style={{ marginLeft: "auto", background: "none", color: C.danger, border: `1px solid ${C.line}`, borderRadius: 9, padding: "9px 14px", fontWeight: 600, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}><Trash2 size={15} /> Elimina</button>}
      </div>
    </div>
  );
}

/* ---------------- login ---------------- */
function Login() {
  const [email, setEmail] = useState(""); const [pw, setPw] = useState(""); const [err, setErr] = useState<string | null>(null);
  const go = async () => { setErr(null); try { await signInWithEmailAndPassword(auth, email, pw); } catch { setErr("Credenziali non valide."); } };
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: C.surface, fontFamily: "Inter, system-ui, sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Archivo:wght@900&family=Inter:wght@400;600;700&display=swap');.arch{font-family:'Archivo',sans-serif}`}</style>
      <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 16, padding: 28, width: 320 }}>
        <div className="arch" style={{ fontWeight: 900, fontSize: 26, color: C.blue, marginBottom: 4 }}>CHEEBO</div>
        <div style={{ fontSize: 12, color: C.muted, marginBottom: 18 }}>Accesso gestionale</div>
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" style={{ ...inp, marginBottom: 10 }} />
        <input value={pw} onChange={(e) => setPw(e.target.value)} type="password" placeholder="Password" onKeyDown={(e) => e.key === "Enter" && go()} style={{ ...inp, marginBottom: 14 }} />
        {err && <div style={{ color: C.danger, fontSize: 12.5, marginBottom: 10 }}>{err}</div>}
        <button onClick={go} style={{ ...btn("primary"), width: "100%" }}>Entra</button>
      </div>
    </div>
  );
}

/* ---------------- shared ---------------- */
function Center({ children }: { children: React.ReactNode }) { return <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", color: C.muted, fontFamily: "Inter, sans-serif" }}>{children}</div>; }
function NavSep() { return <span className="navsep" aria-hidden="true" style={{ width: 1, alignSelf: "center", height: 20, background: C.line, margin: "0 6px", flexShrink: 0 }} />; }
function NavTab({ label, icon, on, onClick }: { label: string; icon: React.ReactNode; on: boolean; onClick: () => void }) { return <button className="navtab" onClick={onClick} style={{ background: "none", border: "none", borderBottom: `3px solid ${on ? C.blue : "transparent"}`, color: on ? C.blue : C.muted, padding: "9px 10px", fontSize: 13.5, fontWeight: 700, cursor: "pointer", marginBottom: -1, display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap", flexShrink: 0 }}>{icon}{label}</button>; }
function Stat({ n, label }: { n: React.ReactNode; label: string }) { return <div style={{ textAlign: "right" }}><div className="arch" style={{ fontWeight: 800, fontSize: 24, color: C.blue, lineHeight: 1 }}>{n}</div><div style={{ fontSize: 10, color: C.muted, textTransform: "uppercase", letterSpacing: 1, marginTop: 2 }}>{label}</div></div>; }
/* Badge del pagamento, condiviso da Ordini e Incassi così le due schede non
   divergono. L'icona segue il metodo: banconota = contanti, carta = carta,
   scontrino = cassa senza dettaglio. */
function PagamentoBadge({ pay, tender, small }: { pay: PayMethod; tender?: Tender; small?: boolean }) {
  const s = small
    ? { font: 10.5, ic: 12, pad: "4px 10px", gap: 6 }
    : { font: 12, ic: 13, pad: "5px 12px", gap: 7 };
  if (pay === "online")
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: s.gap, fontSize: s.font, fontWeight: 700, color: "#fff", background: C.green, borderRadius: 20, padding: s.pad, whiteSpace: "nowrap", letterSpacing: 0.4 }}>
        <Check size={s.ic} /> Online
      </span>
    );
  const Ic = tender === "carta" ? CreditCard : tender === "contanti" ? Banknote : Receipt;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: s.gap, fontSize: s.font, fontWeight: 600, color: C.muted, border: `1px solid ${C.line}`, borderRadius: 20, padding: s.pad, whiteSpace: "nowrap", letterSpacing: 0.4 }}>
      <Ic size={s.ic} /> Cassa
      {tender && <><span style={{ opacity: 0.4 }}>·</span><span style={{ textTransform: "capitalize" }}>{tender}</span></>}
    </span>
  );
}
function Badge({ children, color }: { children: React.ReactNode; color: string }) { return <span style={{ fontSize: 10.5, fontWeight: 700, color: "#fff", background: color, borderRadius: 20, padding: "2px 9px", textTransform: "uppercase", letterSpacing: 0.5 }}>{children}</span>; }
function Dash() { return <div style={{ borderTop: "1px dashed #000", margin: "8px 0" }} />; }
function Switch({ on, onClick }: { on: boolean; onClick: () => void }) { return <button onClick={onClick} role="switch" aria-checked={on} style={{ width: 42, height: 24, borderRadius: 20, border: "none", background: on ? C.blue : "#CFCFE0", position: "relative", cursor: "pointer", flexShrink: 0 }}><span style={{ position: "absolute", top: 2, left: on ? 20 : 2, width: 20, height: 20, borderRadius: "50%", background: "#fff" }} /></button>; }
function Field({ label, children, flex }: { label: string; children: React.ReactNode; flex?: boolean }) { return <div style={{ marginBottom: 12, flex: flex ? 1 : undefined, minWidth: 0 }}><div style={{ fontSize: 10.5, letterSpacing: 1, textTransform: "uppercase", color: C.muted, fontWeight: 600, marginBottom: 5 }}>{label}</div>{children}</div>; }
const chip = (on: boolean): React.CSSProperties => ({ background: on ? C.blue : C.surface, color: on ? "#fff" : C.ink, border: `1px solid ${on ? C.blue : C.line}`, borderRadius: 20, padding: "6px 13px", fontSize: 13, fontWeight: 600, cursor: "pointer" });
const btn = (kind: "primary" | "soft"): React.CSSProperties => kind === "primary" ? { background: C.blue, color: "#fff", border: "none", borderRadius: 9, padding: "9px 14px", fontWeight: 700, fontSize: 13, cursor: "pointer" } : { background: C.surface, color: C.ink, border: `1px solid ${C.line}`, borderRadius: 9, padding: "9px 14px", fontWeight: 600, fontSize: 13, cursor: "pointer" };
const inp: React.CSSProperties = { width: "100%", background: C.surface, border: `1px solid ${C.line}`, borderRadius: 9, color: C.ink, padding: "10px 12px", fontSize: 14, fontFamily: "inherit", boxSizing: "border-box" };
