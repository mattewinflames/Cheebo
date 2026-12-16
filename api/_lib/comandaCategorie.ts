/* ============================================================================
   Categorie della comanda: in che sezione stampare ogni riga dell'ordine.
   La categoria si legge dal MENU (tipo della voce su Firestore), non dal nome:
   prima c'era un elenco di nomi scritto nel codice e ogni panino nuovo
   (es. "Lil Bruce") finiva sotto DRINKS. L'elenco resta solo come ripiego per
   ordini vecchi con voci non più nel menu.
   ========================================================================== */
export const CATEGORIA_ORDER = ["SPECIAL", "BURGER", "SMASHBURGER", "SIDES", "SALSE", "DOLCI", "DRINKS"] as const;
export type Categoria = typeof CATEGORIA_ORDER[number];

/** Converte i caratteri non-ASCII più comuni in equivalenti ASCII sicuri per ESC/POS. */
export function toASCII(text: string): string {
  return text
    .replace(/\u2122/g, "TM")
    .replace(/\u00AE/g, "(R)")
    .replace(/\u00A9/g, "(C)")
    .replace(/\u00B7/g, "-")
    .replace(/\u2022/g, "-")
    .replace(/\u00D7/g, "x")
    .replace(/[\u00E0\u00E1\u00E2\u00E3\u00E4\u00E5\u00C0\u00C1\u00C2\u00C3\u00C4\u00C5]/g, "a")
    .replace(/[\u00E8\u00E9\u00EA\u00EB\u00C8\u00C9\u00CA\u00CB]/g, "e")
    .replace(/[\u00EC\u00ED\u00EE\u00EF\u00CC\u00CD\u00CE\u00CF]/g, "i")
    .replace(/[\u00F2\u00F3\u00F4\u00F5\u00F6\u00D2\u00D3\u00D4\u00D5\u00D6]/g, "o")
    .replace(/[\u00F9\u00FA\u00FB\u00FC\u00D9\u00DA\u00DB\u00DC]/g, "u")
    .replace(/[\u00FD\u00FF\u00DD]/g, "y")
    .replace(/[\u00F1\u00D1]/g, "n")
    .replace(/[\u00E7\u00C7]/g, "c")
    .replace(/\u20AC/g, "EUR")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x00-\x7F]/g, " ");
}


const TYPE_CAT: Record<string, Categoria> = {
  smash: "SMASHBURGER", burger: "BURGER", side: "SIDES", salsa: "SALSE", dolce: "DOLCI", drink: "DRINKS",
};

export interface MenuRef { name: string; cat: Categoria }
const norm = (s: string) => toASCII(s).toLowerCase().replace(/\s+/g, " ").trim();

/** Voci del menu → riferimenti per la comanda (special sempre in SPECIAL). */
export function menuRefs(docs: { name?: unknown; type?: unknown; special?: unknown }[]): MenuRef[] {
  return docs
    .filter((d) => typeof d.name === "string" && d.name.trim())
    .map((d) => ({ name: norm(d.name as string), cat: d.special ? "SPECIAL" : (TYPE_CAT[String(d.type)] ?? "DRINKS") }));
}

/** Ripiego per voci non più nel menu (ordini vecchi). */
function categoriaEuristica(n: string): Categoria {
  if (n.startsWith("classic") || n.startsWith("oklahoma") || n.startsWith("crispy") || n.startsWith("smash")) return "SMASHBURGER";
  if (n.startsWith("chicken") || n.startsWith("pulled pork") || n.startsWith("burger")) return "BURGER";
  if (n.startsWith("tender") || n.startsWith("patatine") || n.startsWith("polpette") || n.startsWith("box patatine")) return "SIDES";
  if (n.startsWith("salsa") || n.startsWith("ketchup") || n.startsWith("maionese") || n.startsWith("honey mustard") || n.startsWith("bbq") || n.startsWith("agrodolce") || n.startsWith("curry")) return "SALSE";
  if (n.startsWith("nutellone") || n.startsWith("cookies") || n.startsWith("cinnamon")) return "DOLCI";
  if (/\b(singolo|doppio|triplo)$/.test(n)) return "SMASHBURGER";   // un formato indica un panino
  return "DRINKS";
}

/** Categoria di una riga: voce del menu col nome più lungo che combacia con l'inizio della riga. */
export function categoriaItem(nome: string, menu: MenuRef[]): Categoria {
  const n = norm(nome.replace(/^\d+[×x]\s*/, ""));
  let best: MenuRef | null = null;
  for (const m of menu) {
    if ((n === m.name || n.startsWith(m.name + " ")) && (!best || m.name.length > best.name.length)) best = m;
  }
  return best ? best.cat : categoriaEuristica(n);
}
