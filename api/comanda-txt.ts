/* ============================================================================
   GET /api/comanda-txt?order_id=...
   ----------------------------------------------------------------------------
   Genera la comanda come file .txt plain ASCII per stampa termica 58mm.
   32 caratteri per riga (area utile ~48mm con font standard ESC/POS).
   Formato allineato alla comanda fisica della cassa (raggruppamento per
   categoria, quantità davanti, * per aggiunte, # per rimozioni).
   ========================================================================== */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { adminDb } from "./_lib/admin.js";
import { ORDERS } from "./_lib/holds.js";
import { CATEGORIA_ORDER, categoriaItem, menuRefs, toASCII, type Categoria, type MenuRef } from "./_lib/comandaCategorie.js";

const MENU_COLLECTION = "menu";

const W = 32;

function fmtOra(min: number) {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}
function fmtEuro(euro: number) {
  return `${euro.toFixed(2)} EUR`;
}
function lr(left: string, right: string) {
  const spazio = W - left.length - right.length;
  return left + " ".repeat(Math.max(1, spazio)) + right;
}
function dash() { return "-".repeat(W); }

/** Word-wrap: spezza solo tra parole, mai a metà */
function wrap(text: string, maxLen: number, indent = ""): string[] {
  const words = text.trim().split(" ");
  const righe: string[] = [];
  let riga = indent;
  for (const w of words) {
    if (riga.length + (riga === indent ? 0 : 1) + w.length > maxLen) {
      if (riga.trim()) righe.push(riga);
      riga = indent + w;
    } else {
      riga += (riga === indent ? "" : " ") + w;
    }
  }
  if (riga.trim()) righe.push(riga);
  return righe;
}

/**
 * Parsa una riga item nel formato salvato da resolveCart.
 * Esempi:
 *   "Classic singolo"
 *   "Crispy doppio · menu con coca-cola · senza cipolla, pickles"
 *   "2× Tender di pollo"
 *   "Classic singolo + bacon, pickles"
 *
 * Restituisce:
 *   { qty, nome, extras: string[], rimozioni: string[] }
 *
 * - extras    → parti dopo "·" che NON iniziano con "senza" → riga "* TESTO"
 * - rimozioni → parti dopo "senza"                         → riga "# NO TESTO"
 */
type Riga = { qty: number; nome: string; menu: string | null; extras: string[]; rimozioni: string[] };
function parseItem(raw: string): Riga {
  // Estrai quantità PRIMA di toASCII (il simbolo × è U+00D7, toASCII lo converte in "x")
  const qtyMatch = raw.match(/^(\d+)[×x]\s*/i);
  const qty = qtyMatch ? parseInt(qtyMatch[1], 10) : 1;
  const rest = toASCII(qtyMatch ? raw.slice(qtyMatch[0].length) : raw);

  // Split per " · " (separatore di resolveCart) → toASCII lo converte in " - "
  const parti = rest.split(/\s+-\s+/).map(p => p.trim()).filter(Boolean);
  const nome = parti[0] ?? rest.trim();
  let menu: string | null = null;
  const extras: string[] = [];
  const rimozioni: string[] = [];

  for (let i = 1; i < parti.length; i++) {
    const p = parti[i];
    const senzaMatch = p.match(/^senza\s+(.+)/i);
    const menuMatch = p.match(/^menu\s+con\s+(.+)/i);
    if (senzaMatch) {
      // "senza cipolla, pickles" → ["NO CIPOLLA", "NO PICKLES"]
      const voci = senzaMatch[1].split(/,\s*/);
      for (const v of voci) rimozioni.push("NO " + v.trim().toUpperCase());
    } else if (menuMatch) {
      // "menu con coca-cola zero + bacon" → bibita="COCA-COLA ZERO", extra=["BACON"]
      const rawMenu = menuMatch[1].trim();
      const plusIdx = rawMenu.indexOf(" + ");
      if (plusIdx !== -1) {
        menu = rawMenu.slice(0, plusIdx).trim().toUpperCase();
        const extraDaMenu = rawMenu.slice(plusIdx + 3).trim();
        if (extraDaMenu) extras.push(extraDaMenu.toUpperCase());
      } else {
        menu = rawMenu.toUpperCase();
      }
    } else {
      extras.push(p.toUpperCase());
    }
  }

  return { qty, nome, menu, extras, rimozioni };
}


export type OrdineComanda = {
    code?: number; name: string; phone?: string; readyMin: number;
    items: string[]; total: number; serviceCharge?: number; pay: string;
    serviceKey?: string; createdAt?: { toDate?: () => Date };
  };

/** Testo della comanda (puro: niente accessi al database, testabile). */
export function buildComandaTxt(o: OrdineComanda, menu: MenuRef[]): string {
  // Data servizio: "2026-09-05-Cena" → "5-set-2026"
  const MESI = ["gen","feb","mar","apr","mag","giu","lug","ago","set","ott","nov","dic"];
  const dataServizio = (() => {
    const m = (o.serviceKey ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return "";
    const giorno = parseInt(m[3], 10);
    const mese = MESI[parseInt(m[2], 10) - 1] ?? m[2];
    return `${giorno}-${mese}-${m[1]}`;
  })();

  // Ora ricezione dal Timestamp Firestore (es. "23.05")
  const oraRicezione = (() => {
    const d = o.createdAt?.toDate?.();
    if (!d) return "";
    return d.toLocaleTimeString("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", hour12: false }).replace(":", ".");
  })();

  // Raggruppa items per categoria
  const gruppi = new Map<Categoria, Riga[]>();
  for (const cat of CATEGORIA_ORDER) gruppi.set(cat, []);

  for (const raw of o.items) {
    const parsed = parseItem(raw);
    const cat = categoriaItem(parsed.nome, menu);
    gruppi.get(cat)!.push(parsed);
  }

  // Costruzione righe
  const righe: string[] = [
    "",
    "",
    "",
    "",                               // spazio molletta
    "CHEEBO",                         // intestazione
    "",
    "- COMANDA -",
    ...(o.code != null ? [`Ordine:${o.code}`] : []),
    `Data:${dataServizio}`,
    ...(oraRicezione ? [`Ora:${oraRicezione}`] : []),
    dash(),
  ];

  // Sezioni per categoria. I DRINKS escono una volta sola, in fondo: bibite
  // ordinate a parte + bibite dei menu, sommate per nome (prima c'erano due
  // sezioni DRINKS separate).
  let hasContent = false;
  const pushRiga = (qty: number, testo: string) => {
    const qtyStr = String(qty);
    const prefixLen = qtyStr.length + 2;
    const nomeLines = wrap(testo, W - prefixLen);
    righe.push(qtyStr + "  " + (nomeLines[0] ?? ""));
    for (let i = 1; i < nomeLines.length; i++) righe.push(" ".repeat(prefixLen) + nomeLines[i]);
  };
  const bibite = new Map<string, number>();                       // bibite semplici, sommate
  const bibiteDettaglio: Riga[] = [];                             // bibite con aggiunte/rimozioni
  for (const cat of CATEGORIA_ORDER) {
    const items = gruppi.get(cat)!;
    for (const it of items) {
      if (it.menu) bibite.set(it.menu, (bibite.get(it.menu) ?? 0) + it.qty);
    }
    if (cat === "DRINKS") {
      for (const it of items) {
        if (!it.menu && !it.extras.length && !it.rimozioni.length) {
          const k = it.nome.toUpperCase();
          bibite.set(k, (bibite.get(k) ?? 0) + it.qty);
        } else bibiteDettaglio.push(it);
      }
      continue;
    }
    if (items.length === 0) continue;
    hasContent = true;
    righe.push(cat);
    for (const { qty, nome, menu, extras, rimozioni } of items) {
      pushRiga(qty, (menu ? "MENU " : "") + nome.toUpperCase());
      for (const ex of extras) for (const r of wrap(ex, W - 4, "   * ")) righe.push(r);          // "   * TESTO"
      for (const rm of rimozioni) for (const r of wrap(rm, W - 4, "   # ")) righe.push(r);      // "   # NO CIPOLLA"
    }
    righe.push("");
  }

  if (bibite.size > 0 || bibiteDettaglio.length > 0) {
    hasContent = true;
    righe.push("DRINKS");
    for (const [nome, qty] of bibite.entries()) pushRiga(qty, nome);
    for (const { qty, nome, menu, extras, rimozioni } of bibiteDettaglio) {
      pushRiga(qty, (menu ? "MENU " : "") + nome.toUpperCase());
      for (const ex of extras) for (const r of wrap(ex, W - 4, "   * ")) righe.push(r);
      for (const rm of rimozioni) for (const r of wrap(rm, W - 4, "   # ")) righe.push(r);
    }
    righe.push("");
  }

  if (!hasContent) righe.push("(nessun prodotto)");

  righe.push(
    dash(),
    lr("Cliente:", (o.name ?? "").toUpperCase().slice(0, W - 9)),
    ...(o.phone ? [lr("Tel:", o.phone.slice(0, W - 5))] : []),
    lr("Pagamento:", o.pay === "online" ? "PAGATO" : "IN LOCO"),
    dash(),
    lr("TOTALE:", fmtEuro(o.total ?? 0)),
    ...(o.serviceCharge && o.serviceCharge > 0 ? [
      lr("  Costo servizio:", fmtEuro(o.serviceCharge)),
      lr("  Prodotti:", fmtEuro(Math.round(((o.total ?? 0) - o.serviceCharge) * 100) / 100)),
    ] : []),
    dash(),
    `PRONTO ALLE ${fmtOra(o.readyMin)}`,
    "",
    "",
  );

  return righe.join("\n");
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return res.status(405).end();

  const orderId = req.query.order_id;
  if (typeof orderId !== "string" || !orderId)
    return res.status(400).json({ error: "order_id mancante" });

  const snap = await adminDb.collection(ORDERS).doc(orderId).get();
  if (!snap.exists) return res.status(404).json({ error: "ordine non trovato" });

  const o = snap.data() as OrdineComanda;

  // Menu completo (poche decine di voci): la categoria di ogni riga si legge dal
  // tipo della voce. Se la lettura fallisce si ripiega sui nomi noti.
  let menu: MenuRef[] = [];
  try {
    const menuSnap = await adminDb.collection(MENU_COLLECTION).get();
    menu = menuRefs(menuSnap.docs.map((d) => d.data()));
  } catch (e) {
    console.warn("[comanda] menu non leggibile, uso i nomi noti", e);
  }

  const txt = buildComandaTxt(o, menu);
  const filename = `comanda-${o.code ?? orderId.slice(0, 6)}.txt`;

  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Content-Length", Buffer.byteLength(txt, "utf-8"));
  res.status(200).send(txt);
}
