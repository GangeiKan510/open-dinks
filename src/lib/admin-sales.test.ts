import { describe, expect, it } from "vitest";
import {
  formatCentavos,
  paymentAmountCentavos,
  saleKindLabel,
  summarizeSales,
  type SaleRecord,
} from "./admin-sales";

const NOW = new Date("2026-11-18T02:00:00.000Z");

function sale(overrides: Partial<SaleRecord>): SaleRecord {
  return {
    checkoutId: "cs_1",
    facilityName: "PicklePlace",
    kind: "club",
    amountCentavos: 69900,
    createdAt: "2026-11-02T02:00:00.000Z",
    ...overrides,
  };
}

describe("sales", () => {
  it("uses the stored centavos and falls back to the catalog price", () => {
    expect(paymentAmountCentavos({ kind: "club", amountCentavos: 50000 })).toBe(
      50000,
    );
    expect(paymentAmountCentavos({ kind: "club", amountCentavos: null })).toBe(
      69900,
    );
    expect(
      paymentAmountCentavos({ kind: "club_year", amountCentavos: null }),
    ).toBe(699000);
    expect(
      paymentAmountCentavos({ kind: "events", amountCentavos: null }),
    ).toBe(499900);
    expect(
      paymentAmountCentavos({ kind: "events_year", amountCentavos: null }),
    ).toBe(4500000);
    expect(paymentAmountCentavos({ kind: "day", amountCentavos: null })).toBe(
      179900,
    );
    expect(paymentAmountCentavos({ kind: "mini", amountCentavos: null })).toBe(
      49900,
    );
    expect(
      paymentAmountCentavos({ kind: "mini_upgrade", amountCentavos: null }),
    ).toBe(130000);
    expect(
      paymentAmountCentavos({ kind: "weekend", amountCentavos: null }),
    ).toBe(400000);
    expect(formatCentavos(69900)).toBe("₱699");
    expect(formatCentavos(150000)).toBe("₱1,500");
    expect(formatCentavos(75905)).toBe("₱759.05");
  });

  it("totals every payment and isolates the Manila month", () => {
    const summary = summarizeSales(
      [
        sale({ checkoutId: "club", kind: "club", amountCentavos: null }),
        sale({
          checkoutId: "day",
          kind: "day",
          amountCentavos: 150000,
          createdAt: "2026-11-10T02:00:00.000Z",
        }),
        sale({
          checkoutId: "old",
          kind: "weekend",
          amountCentavos: 400000,
          createdAt: "2026-10-15T02:00:00.000Z",
        }),
      ],
      NOW,
    );

    expect(summary.totalCentavos).toBe(69900 + 150000 + 400000);
    expect(summary.monthCentavos).toBe(69900 + 150000);
    expect(summary.byKind.club).toEqual({ count: 1, centavos: 69900 });
    expect(summary.byKind.day).toEqual({ count: 1, centavos: 150000 });
    expect(summary.byKind.weekend).toEqual({ count: 1, centavos: 400000 });
  });

  it("names each prepaid plan", () => {
    expect(saleKindLabel("club")).toBe("Open play month");
    expect(saleKindLabel("club_year")).toBe("Open play year");
    expect(saleKindLabel("events")).toBe("Club month");
    expect(saleKindLabel("events_year")).toBe("Club year");
    expect(saleKindLabel("day")).toBe("Tournament day");
    expect(saleKindLabel("mini")).toBe("Mini day");
    expect(saleKindLabel("mini_upgrade")).toBe("Mini upgrade");
  });
});
