import { describe, it, expect } from "vitest";
import { euro, migliaia } from "./menu";
describe("formato euro", () => {
  it("punto delle migliaia, virgola dei decimali", () => {
    expect(euro(38680.5)).toBe("38.680,50€");
    expect(euro(1500)).toBe("1.500,00€");
    expect(euro(1234567.891)).toBe("1.234.567,89€");
  });
  it("sotto i mille invariato", () => {
    expect(euro(6)).toBe("6,00€");
    expect(euro(999.995)).toBe("1.000,00€");
    expect(euro(0)).toBe("0,00€");
    expect(euro(NaN as unknown as number)).toBe("0,00€");
  });
  it("negativi (rimborsi, differenze)", () => {
    expect(euro(-1250.4)).toBe("-1.250,40€");
  });
  it("asse del grafico", () => {
    expect(migliaia(1500)).toBe("1.500");
    expect(migliaia(250)).toBe("250");
    expect(migliaia(10000)).toBe("10.000");
  });
});
