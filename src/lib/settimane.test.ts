import { describe, it, expect } from "vitest";
import { raggruppaSettimane, type DayPoint } from "./analytics";

const giorno = (date: string, fat: number, ord: number): DayPoint => ({ date, label: date.slice(5), fat, ord, avg: ord ? fat / ord : 0 });

describe("andamento per settimana (mobile)", () => {
  it("raggruppa lunedì–domenica, con la prima settimana parziale", () => {
    // 2026-12-03 è giovedì; 2026-12-07 è lunedì
    const t = [giorno("2026-12-03", 100, 2), giorno("2026-12-04", 200, 4), giorno("2026-12-06", 50, 1),
               giorno("2026-12-07", 0, 0), giorno("2026-12-08", 300, 6)];
    const w = raggruppaSettimane(t);
    expect(w).toHaveLength(2);
    expect(w[0]).toMatchObject({ date: "2026-12-03", fino: "2026-12-06", fat: 350, ord: 7, avg: 50 });
    expect(w[1]).toMatchObject({ date: "2026-12-07", fino: "2026-12-08", fat: 300, ord: 6, avg: 50 });
  });
});
