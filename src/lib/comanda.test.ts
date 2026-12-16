import { describe, it, expect, vi } from "vitest";
vi.mock("../../api/_lib/admin.js", () => ({ adminDb: {} }));
import { buildComandaTxt } from "../../api/comanda-txt";
import { menuRefs, categoriaItem } from "../../api/_lib/comandaCategorie";

const MENU = menuRefs([
  { name: "Smash Brisket", type: "smash", special: { stock: 20 } },
  { name: "Classic", type: "smash" }, { name: "Oklahoma", type: "smash" }, { name: "Crispy", type: "smash" },
  { name: "Lil Bruce", type: "smash" }, { name: "Chicken", type: "burger" },
  { name: "Salsa Cheebo", type: "salsa" }, { name: "Acqua naturale", type: "drink" },
  { name: "Coca-Cola", type: "drink" }, { name: "Coca-Cola Zero", type: "drink" }, { name: "Thè alla pesca", type: "drink" },
]);

describe("comanda: categorie dal menu", () => {
  it("un panino nuovo va nella sua sezione, non in DRINKS", () => {
    expect(categoriaItem("Lil Bruce doppio", MENU)).toBe("SMASHBURGER");
    expect(categoriaItem("2× Lil Bruce triplo", MENU)).toBe("SMASHBURGER");
  });
  it("vince il nome più lungo (Coca-Cola Zero ≠ Coca-Cola) e gli accenti non contano", () => {
    expect(categoriaItem("Coca-Cola Zero", MENU)).toBe("DRINKS");
    expect(categoriaItem("The alla pesca", MENU)).toBe("DRINKS");
  });
  it("voce non più nel menu: ripiego sui nomi noti / sul formato", () => {
    expect(categoriaItem("Pulled Pork", [])).toBe("BURGER");
    expect(categoriaItem("Big Mystery doppio", [])).toBe("SMASHBURGER");
  });

  it("riproduce lo scontrino del 16/12: Lil Bruce tra gli smash, una sola sezione DRINKS", () => {
    const txt = buildComandaTxt({
      code: 4, name: "Lorenzo", readyMin: 20 * 60 + 20, total: 65, pay: "online", serviceKey: "2026-12-16-Cena",
      items: [
        "Smash Brisket",
        "Oklahoma doppio · menu con coca-cola",
        "Crispy singolo",
        "Crispy doppio · menu con coca-cola",
        "Salsa Cheebo",
        "Lil Bruce doppio",
        "Acqua naturale",
      ],
    }, MENU);
    const righe = txt.split("\n");
    const sez = (t: string) => righe.indexOf(t);
    expect(righe.filter((r) => r === "DRINKS")).toHaveLength(1);
    expect(sez("SMASHBURGER")).toBeLessThan(righe.findIndex((r) => r.includes("LIL BRUCE DOPPIO")));
    expect(righe.findIndex((r) => r.includes("LIL BRUCE DOPPIO"))).toBeLessThan(sez("SALSE"));
    const drinks = righe.slice(sez("DRINKS") + 1, righe.indexOf("", sez("DRINKS")));
    expect(drinks).toEqual(["2  COCA-COLA", "1  ACQUA NATURALE"]);
  });
});
