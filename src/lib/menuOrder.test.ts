import { describe, it, expect } from "vitest";
import { planMenuMove, canMoveTo } from "./menuOrder";
import type { MenuItem, MenuType } from "./menu";

const it_ = (id: string, type: MenuType, order: number) => ({ id, type, order, name: id, active: true } as unknown as MenuItem);
const SECTIONS: MenuType[] = ["smash", "burger", "side", "salsa", "dolce", "drink"];
const menu = [it_("classic", "smash", 1), it_("oklahoma", "smash", 2), it_("chicken", "burger", 3), it_("special", "burger", 4), it_("fries", "side", 5), it_("cola", "drink", 6)];
const apply = (items: MenuItem[], moves: ReturnType<typeof planMenuMove>) =>
  items.map((i) => { const m = moves.find((x) => x.id === i.id); return m ? { ...i, order: m.order, type: m.type ?? i.type } : i; })
    .sort((a, b) => a.order - b.order).map((i) => `${i.type}:${i.id}`);

describe("spostamento voci menu", () => {
  it("special da Burgers a Smashburgers, in fondo", () => {
    const mv = planMenuMove(menu, SECTIONS, "special", "smash", null);
    expect(mv.find((m) => m.id === "special")?.type).toBe("smash");
    expect(apply(menu, mv)).toEqual(["smash:classic", "smash:oklahoma", "smash:special", "burger:chicken", "side:fries", "drink:cola"]);
  });
  it("special in cima agli Smashburgers", () => {
    expect(apply(menu, planMenuMove(menu, SECTIONS, "special", "smash", "classic")))
      .toEqual(["smash:special", "smash:classic", "smash:oklahoma", "burger:chicken", "side:fries", "drink:cola"]);
  });
  it("riordino nella stessa sezione senza cambiare categoria", () => {
    const mv = planMenuMove(menu, SECTIONS, "oklahoma", "smash", "classic");
    expect(mv.every((m) => !m.type)).toBe(true);
    expect(apply(menu, mv).slice(0, 2)).toEqual(["smash:oklahoma", "smash:classic"]);
  });
  it("rilascio nella stessa posizione: nessuna scrittura", () => {
    expect(planMenuMove(menu, SECTIONS, "oklahoma", "smash", null)).toEqual([]);
    expect(planMenuMove(menu, SECTIONS, "classic", "smash", "oklahoma")).toEqual([]);
    expect(planMenuMove(menu, SECTIONS, "classic", "smash", "classic")).toEqual([]);
  });
  it("side e drink non cambiano sezione", () => {
    expect(canMoveTo("side", "drink")).toBe(false);
    expect(canMoveTo("smash", "side")).toBe(false);
    expect(planMenuMove(menu, SECTIONS, "fries", "smash", null)).toEqual([]);
  });
});
