import { describe, it, expect, vi } from "vitest";
vi.mock("./firebase", () => ({ db: {} }));
import { ennesimoPerPagamento } from "./orders";

const o = (id: string, t: number | null, total = 20, code = 1) =>
  ({ id, total, code, ...(t === null ? {} : { createdAt: { toMillis: () => t } }) });

describe("traguardo ordini online", () => {
  it("conta per ora di pagamento, non per ordine di lettura", () => {
    const list = [o("c", 300), o("a", 100), o("b", 200)];
    expect(ennesimoPerPagamento(list, 1)).toBe("a");
    expect(ennesimoPerPagamento(list, 3)).toBe("c");
  });
  it("traguardo non ancora raggiunto → null", () => {
    expect(ennesimoPerPagamento([o("a", 1), o("b", 2)], 3)).toBeNull();
  });
  it("esclude ordini a importo zero e senza data", () => {
    const list = [o("zero", 50, 0), o("nodata", null), o("a", 100), o("b", 200)];
    expect(ennesimoPerPagamento(list, 2)).toBe("b");
  });
  it("esclude gli ordini battuti al banco, include quelli senza canale (vecchi)", () => {
    const list = [{ ...o("banco", 50), channel: "banco" }, o("vecchio", 100), { ...o("web", 200), channel: "prenotazione" }];
    expect(ennesimoPerPagamento(list, 1)).toBe("vecchio");
    expect(ennesimoPerPagamento(list, 2)).toBe("web");
  });
  it("a parità di orario decide il codice ordine", () => {
    expect(ennesimoPerPagamento([o("x", 100, 20, 7), o("y", 100, 20, 3)], 1)).toBe("y");
  });
});
