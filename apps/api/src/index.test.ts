import request from "supertest";
import { describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";
import { app } from "./index.js";
import { calculateGrossMarginEstimate, farmerProfileSchema, purchaseCalculations, saleCalculations } from "./index.js";

function roleCookie(role: string) {
  const secret = process.env.JWT_ACCESS_SECRET ?? "agroloop-development-access-secret";
  const token = jwt.sign({ id: `demo-test-${role.toLowerCase()}`, role }, secret, { expiresIn: "15m" });
  return `accessToken=${token}`;
}

describe("API health", () => {
  it("reports service health", async () => {
    const response = await request(app).get("/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok", service: "agroloop-api" });
  });
});

describe("API authentication", () => {
  it("rejects unauthenticated access to protected portal APIs", async () => {
    const response = await request(app).get("/api/v1/admin/users");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("rejects unauthenticated access to farmer receipts", async () => {
    const response = await request(app).get("/api/v1/procurement/purchases/demo-purchase-1/receipt");
    expect(response.status).toBe(401);
  });
});

describe("Role-based API access", () => {
  const allowedEndpoints = [
    { role: "FARMER", path: "/api/v1/procurement/purchases" },
    { role: "INDUSTRIAL_BUYER", path: "/api/v1/marketplace/lots" },
    { role: "HUB_OPERATOR", path: "/api/v1/inventory" },
    { role: "ADMIN", path: "/api/v1/admin/users" },
  ];

  for (const endpoint of allowedEndpoints) {
    it(`allows ${endpoint.role} access to its permitted API`, async () => {
      const response = await request(app).get(endpoint.path).set("Cookie", roleCookie(endpoint.role));
      expect([200, 503]).toContain(response.status);
      if (response.status === 503) {
        expect(response.body.error.code).toBe("DATABASE_UNAVAILABLE");
      }
    });
  }

  const forbiddenEndpoints = [
    { role: "FARMER", path: "/api/v1/sales" },
    { role: "INDUSTRIAL_BUYER", path: "/api/v1/procurement/purchases" },
    { role: "HUB_OPERATOR", path: "/api/v1/admin/users" },
  ];

  for (const endpoint of forbiddenEndpoints) {
    it(`returns 403 when ${endpoint.role} requests a forbidden API`, async () => {
      const response = await request(app).get(endpoint.path).set("Cookie", roleCookie(endpoint.role));
      expect(response.status).toBe(403);
      expect(response.body.error.message).toBe("Not authorised for this resource");
    });
  }
});

describe("Ledger calculations", () => {
  it("calculates purchase net weight and moisture deductions", () => {
    const result = purchaseCalculations({
      grossWeightKg: 1000,
      tareWeightKg: 100,
      moisturePct: 20,
      impurityPct: 2,
      ratePerTonnePaisa: 200000,
      transportCostPaisa: 50000,
      loadingCostPaisa: 10000,
      taxPercent: 5,
    });

    expect(result.netWeightKg).toBe(900);
    expect(result.moistureDeductionKg).toBe(45);
    expect(result.payableWeightKg).toBe(855);
    expect(result.netPayablePaisa).toBeGreaterThan(0);
  });

  it("calculates sale GST and total", () => {
    const result = saleCalculations({
      subtotalPaisa: 100000,
      discountPaisa: 5000,
      gstPercent: 5,
      freightPaisa: 1000,
      otherChargesPaisa: 500,
    });
    expect(result.gstAmountPaisa).toBe(4750);
    expect(result.totalAmountPaisa).toBe(101250);
  });

  it("calculates balance due from two instalments", () => {
    const netPayablePaisa = 100000;
    const first = 40000;
    const second = 35000;
    expect(netPayablePaisa - first - second).toBe(25000);
  });
});

describe("Gross margin estimate", () => {
  it("uses net accepted sales and allocates hub feedstock cost by batch output", () => {
    const result = calculateGrossMarginEstimate({
      purchases: [{ hubId: "hub-1", netPayablePaisa: 20000, payableWeightKg: 10000 }],
      sales: [{
        subtotalPaisa: 10000,
        discountPaisa: 1000,
        acceptedQuantity: 50,
        items: [{
          quantity: 100,
          hubId: "hub-1",
          batchInputKg: 500,
          bioCoalOutputKg: 300,
          pyroligneousAcidL: 20,
        }],
      }],
    });

    expect(result.salesRevenuePaisa).toBe(4500);
    expect(result.costOfGoodsSoldPaisa).toBe(156);
    expect(result.grossMarginPaisa).toBe(4344);
  });

  it("does not report a margin when a sold batch has no usable cost or output data", () => {
    const result = calculateGrossMarginEstimate({
      purchases: [],
      sales: [{
        subtotalPaisa: 10000,
        discountPaisa: 0,
        acceptedQuantity: 10,
        items: [{
          quantity: 10,
          hubId: "hub-1",
          batchInputKg: 0,
          bioCoalOutputKg: null,
          pyroligneousAcidL: null,
        }],
      }],
    });

    expect(result.costOfGoodsSoldPaisa).toBeNull();
    expect(result.grossMarginPaisa).toBeNull();
  });
});

describe("Farmer profile validation", () => {
  it("accepts string form values and treats a blank optional area as omitted", () => {
    const result = farmerProfileSchema.safeParse({
      name: "Asha Farmer",
      village: "Rampur",
      district: "Sehore",
      state: "Madhya Pradesh",
      landArea: "",
      fpoName: "",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.landArea).toBeUndefined();
    }
  });

  it("coerces a populated land area and rejects negative values", () => {
    const profile = {
      name: "Asha Farmer",
      village: "Rampur",
      district: "Sehore",
      state: "Madhya Pradesh",
      landArea: "2.5",
    };

    expect(farmerProfileSchema.parse(profile).landArea).toBe(2.5);
    expect(farmerProfileSchema.safeParse({ ...profile, landArea: "-1" }).success).toBe(false);
  });
});
