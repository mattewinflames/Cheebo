/* ============================================================================
   CHEEBO · Spostamento delle voci nel menu admin (trascinamento).
   Una voce si sposta prima di un'altra voce o in fondo a una sezione. Tra
   sezioni diverse si spostano solo i panini (Smashburgers ↔ Burgers): hanno
   gli stessi campi (prezzo solo/menu, allergeni, piastra). Side, salse, dolci
   e drink si riordinano solo dentro la propria sezione.
   L'ordine sul sito segue il campo `order` (globale, crescente): dopo uno
   spostamento si rinumera tutto a passi di 10 e si salvano solo le voci
   cambiate (ordine o categoria).
   ========================================================================== */
import { isPanino, type MenuItem, type MenuType } from "./menu";

export interface MenuMove { id: string; order: number; type?: MenuType }

/** Si può portare una voce di tipo `from` nella sezione `to`? */
export const canMoveTo = (from: MenuType, to: MenuType): boolean =>
  from === to || (isPanino(from) && isPanino(to));

/**
 * Calcola le scritture per spostare `dragId` nella sezione `toType`, prima di
 * `beforeId` (null = in fondo alla sezione). `sections` è l'ordine delle
 * sezioni a video. Restituisce [] se lo spostamento non cambia nulla o non è
 * consentito.
 */
export function planMenuMove(
  items: MenuItem[], sections: MenuType[], dragId: string, toType: MenuType, beforeId: string | null,
): MenuMove[] {
  const drag = items.find((i) => i.id === dragId);
  if (!drag || !canMoveTo(drag.type, toType) || beforeId === dragId) return [];
  const byOrder = [...items].sort((a, b) => a.order - b.order);
  const rest = byOrder.filter((i) => i.id !== dragId);
  const moved: MenuItem = { ...drag, type: toType };

  // sequenza finale: sezione per sezione, nell'ordine a video; i tipi non
  // previsti dalle sezioni restano in coda nel loro ordine
  const seq: MenuItem[] = [];
  for (const t of sections) {
    const sec = rest.filter((i) => i.type === t);
    if (t === toType) {
      const at = beforeId ? sec.findIndex((i) => i.id === beforeId) : -1;
      if (at >= 0) sec.splice(at, 0, moved); else sec.push(moved);
    }
    seq.push(...sec);
  }
  seq.push(...rest.filter((i) => !sections.includes(i.type)));

  const out: MenuMove[] = [];
  seq.forEach((it, idx) => {
    const order = (idx + 1) * 10;
    const orig = items.find((i) => i.id === it.id)!;
    const typeChanged = orig.type !== it.type;
    if (orig.order !== order || typeChanged) out.push({ id: it.id, order, ...(typeChanged ? { type: it.type } : {}) });
  });
  // nessun cambio di posizione relativa né di categoria → niente da scrivere
  const sameRelative = byOrder.every((it, i) => it.id === seq[i]?.id) && drag.type === toType;
  return sameRelative ? [] : out;
}
