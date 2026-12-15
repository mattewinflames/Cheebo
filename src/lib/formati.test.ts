import { describe, it, expect } from "vitest";
import { availableFormats, baseFormat, resolveFormat, hasFormats, paninoPrice, griddlePatty, cartLabel, type MenuItem } from "./menu";

const mk = (p: Partial<MenuItem>) => ({ id: "x", type: "smash", name: "X", active: true, order: 1, solo: 9, menu: 14, griddle: true, ...p } as MenuItem);

describe("formati per panino", () => {
  it("smash salvati prima delle spunte: tutti i formati", () => {
    expect(availableFormats(mk({}))).toEqual(["singolo", "doppio", "triplo"]);
  });
  it("Burgers e singleFormatOnly senza spunte: solo il formato base", () => {
    expect(availableFormats(mk({ type: "burger" }))).toEqual(["singolo"]);
    expect(availableFormats(mk({ singleFormatOnly: true }))).toEqual(["singolo"]);
  });
  it("le spunte vincono sulla regola storica (anche sui Burgers)", () => {
    expect(availableFormats(mk({ type: "burger", upgrades: ["triplo"] }))).toEqual(["singolo", "triplo"]);
    expect(availableFormats(mk({ upgrades: [] }))).toEqual(["singolo"]);
  });
  it("panino da 2 patty: base Doppio, può diventare solo Triplo", () => {
    const d = mk({ basePatty: 2, upgrades: ["doppio", "triplo"] });
    expect(baseFormat(d)).toBe("doppio");
    expect(availableFormats(d)).toEqual(["doppio", "triplo"]);
    expect(resolveFormat(d, "singolo")).toBe("doppio");      // il server non accetta il singolo
    expect(griddlePatty(d, "doppio")).toBe(2);
    expect(griddlePatty(d, "triplo")).toBe(3);
  });
  it("prezzi: il base costa il listino, i superiori i supplementi standard (triplo +4)", () => {
    const d = mk({ basePatty: 2, upgrades: ["triplo"] });
    expect(paninoPrice(d, "doppio", "panino")).toBe(9);
    expect(paninoPrice(d, "triplo", "panino")).toBe(13);
    expect(paninoPrice(mk({}), "doppio", "panino")).toBe(11);
    expect(paninoPrice(mk({}), "triplo", "menu")).toBe(18);
  });
  it("formato non spuntato: forzato al base", () => {
    const d = mk({ upgrades: ["doppio"] });
    expect(resolveFormat(d, "triplo")).toBe("singolo");
    expect(resolveFormat(d, "doppio")).toBe("doppio");
  });
  it("etichetta: formato solo se il panino ne ha più di uno", () => {
    const fisso = mk({ name: "Big", basePatty: 2, upgrades: [] });
    expect(hasFormats(fisso)).toBe(false);
    expect(cartLabel({ item: fisso, format: "doppio", type: "panino" })).toBe("Big");
    const conTriplo = mk({ name: "Big", basePatty: 2, upgrades: ["triplo"] });
    expect(cartLabel({ item: conTriplo, format: "triplo", type: "panino" })).toBe("Big triplo");
  });
});
