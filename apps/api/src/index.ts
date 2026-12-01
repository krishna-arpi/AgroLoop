import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import multer from "multer";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { extname, join } from "node:path";
import { Prisma, PrismaClient } from "@prisma/client";
import swaggerUi from "swagger-ui-express";
import { z } from "zod";
import pino from "pino";
import PDFDocument from "pdfkit";

const logger = pino({ level: process.env.LOG_LEVEL ?? "info" });
const prisma = new PrismaClient();
const app = express();
app.set("trust proxy", 1);
app.use(helmet());
const configuredOrigins = (process.env.CORS_ORIGIN ?? "")
  .split(",")
  .map(origin => origin.trim())
  .filter(Boolean);
const vercelOrigins = [
  process.env.PUBLIC_APP_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined,
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
].filter((origin): origin is string => Boolean(origin));
app.use(cors({
  credentials: true,
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    if (configuredOrigins.includes(origin)) return callback(null, true);
    if ([...vercelOrigins].includes(origin)) return callback(null, true);
    if (process.env.NODE_ENV !== "production") {
      const isLocalOrLanOrigin = /^https?:\/\/(localhost|127(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|10(?:\.\d{1,3}){3}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})(:\d+)?$/i.test(origin);
      if (isLocalOrLanOrigin) return callback(null, true);
    }
    return callback(new Error("Origin is not allowed by CORS"));
  },
}));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use((req, res, next) => {
  const id = String(req.headers["x-request-id"] ?? randomUUID());
  res.setHeader("x-request-id", id);
  (req as Request & { requestId: string }).requestId = id;
  next();
});

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: "draft-8" });

const accessSecret = process.env.JWT_ACCESS_SECRET ?? "agroloop-development-access-secret";
const refreshSecret = process.env.JWT_REFRESH_SECRET ?? "agroloop-development-refresh-secret";
type AuthedRequest = Request & { user?: { id: string; role: string } };

function error(res: Response, status: number, code: string, message: string, details: unknown = null) {
  return res.status(status).json({ error: { code, message, details } });
}

function auth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = req.cookies?.accessToken;
  if (!token) return error(res, 401, "UNAUTHENTICATED", "Authentication required");
  try {
    req.user = jwt.verify(token, accessSecret) as { id: string; role: string };
    next();
  } catch {
    return error(res, 401, "INVALID_TOKEN", "Session expired");
  }
}

function roles(...allowed: string[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) =>
    req.user && allowed.includes(req.user.role) ? next() : error(res, 403, "FORBIDDEN", "Insufficient role");
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  return auth(req, _res, next);
}

async function audit(actorId: string | null, action: string, entity: string, entityId: string, before: unknown, after: unknown) {
  await prisma.auditLog.create({ data: { actorId, action, entity, entityId, before: before as never, after: after as never } });
}

async function notifyOperations(tx: Prisma.TransactionClient, title: string, body: string) {
  const recipients = await tx.user.findMany({
    where: { role: { in: ["ADMIN", "HUB_OPERATOR"] }, deletedAt: null },
    select: { id: true },
  });
  if (recipients.length === 0) return;
  await tx.notification.createMany({
    data: recipients.map(({ id }) => ({ userId: id, title, body })),
  });
}

function rupeesToPaisa(value: number) { return Math.round(value * 100); }
function paiseToRupees(value: number) { return (value / 100).toFixed(2); }
export function purchaseCalculations(input: {
  grossWeightKg: number;
  tareWeightKg: number;
  moisturePct: number;
  impurityPct: number;
  moistureDeductionPercent?: number;
  impurityDeductionPercent?: number;
  ratePerTonnePaisa: number;
  transportCostPaisa: number;
  loadingCostPaisa: number;
  taxPercent?: number;
}) {
  const netWeightKg = Math.max(0, input.grossWeightKg - input.tareWeightKg);
  const moistureDeductionKg = input.moisturePct > 15
    ? netWeightKg * ((input.moisturePct - 15) / 100)
    : 0;
  const impurityDeductionKg = netWeightKg * ((input.impurityDeductionPercent ?? 0) * input.impurityPct / 100);
  const payableWeightKg = Math.max(0, netWeightKg - moistureDeductionKg - impurityDeductionKg);
  const grossAmountPaisa = Math.round(payableWeightKg / 1000 * input.ratePerTonnePaisa);
  const deductionsPaisa = Math.round((moistureDeductionKg + impurityDeductionKg) / 1000 * input.ratePerTonnePaisa);
  const taxAmountPaisa = Math.round((grossAmountPaisa - deductionsPaisa + input.transportCostPaisa + input.loadingCostPaisa) * ((input.taxPercent ?? 0) / 100));
  const netPayablePaisa = grossAmountPaisa - deductionsPaisa + input.transportCostPaisa + input.loadingCostPaisa + taxAmountPaisa;
  return { netWeightKg, moistureDeductionKg, impurityDeductionKg, payableWeightKg, grossAmountPaisa, deductionsPaisa, taxAmountPaisa, netPayablePaisa };
}

export function saleCalculations(input: {
  subtotalPaisa: number;
  discountPaisa: number;
  gstPercent: number;
  freightPaisa: number;
  otherChargesPaisa: number;
}) {
  const gstAmountPaisa = Math.round((input.subtotalPaisa - input.discountPaisa) * input.gstPercent / 100);
  const totalAmountPaisa = input.subtotalPaisa - input.discountPaisa + gstAmountPaisa + input.freightPaisa + input.otherChargesPaisa;
  return { gstAmountPaisa, totalAmountPaisa };
}

export function calculateGrossMarginEstimate(input: {
  purchases: Array<{ hubId: string; netPayablePaisa: number; payableWeightKg: number }>;
  sales: Array<{
    subtotalPaisa: number;
    discountPaisa: number;
    acceptedQuantity: number;
    items: Array<{
      quantity: number;
      hubId: string;
      batchInputKg: number;
      bioCoalOutputKg: number | null;
      pyroligneousAcidL: number | null;
    }>;
  }>;
}) {
  const purchaseCosts = new Map<string, { costPaisa: number; weightKg: number }>();
  for (const purchase of input.purchases) {
    const total = purchaseCosts.get(purchase.hubId) ?? { costPaisa: 0, weightKg: 0 };
    total.costPaisa += purchase.netPayablePaisa;
    total.weightKg += purchase.payableWeightKg;
    purchaseCosts.set(purchase.hubId, total);
  }

  let salesRevenuePaisa = 0;
  let soldOutputUnits = 0;
  let estimatedCostPaisa = 0;
  let costUnavailable = false;
  for (const sale of input.sales) {
    const orderedQuantity = sale.items.reduce((sum, item) => sum + item.quantity, 0);
    const acceptedRatio = orderedQuantity > 0
      ? Math.min(1, Math.max(0, sale.acceptedQuantity / orderedQuantity))
      : 0;
    salesRevenuePaisa += Math.round((sale.subtotalPaisa - sale.discountPaisa) * acceptedRatio);

    for (const item of sale.items) {
      const acceptedQuantity = item.quantity * acceptedRatio;
      if (acceptedQuantity <= 0) continue;
      soldOutputUnits += acceptedQuantity;
      const purchase = purchaseCosts.get(item.hubId);
      // Allocate feedstock cost across the batch's reported co-product output units.
      const outputUnits = (item.bioCoalOutputKg ?? 0) + (item.pyroligneousAcidL ?? 0);
      if (!purchase || purchase.weightKg <= 0 || item.batchInputKg <= 0 || outputUnits <= 0) {
        costUnavailable = true;
        continue;
      }

      const feedstockCostPaisa = purchase.costPaisa / purchase.weightKg * item.batchInputKg;
      estimatedCostPaisa += feedstockCostPaisa * acceptedQuantity / outputUnits;
    }
  }

  const costOfGoodsSoldPaisa = costUnavailable ? null : Math.round(estimatedCostPaisa);
  return {
    salesRevenuePaisa,
    costOfGoodsSoldPaisa,
    grossMarginPaisa: costOfGoodsSoldPaisa === null ? null : salesRevenuePaisa - costOfGoodsSoldPaisa,
    grossMarginPerTonnePaisa: costOfGoodsSoldPaisa !== null && soldOutputUnits > 0
      ? Math.round((salesRevenuePaisa - costOfGoodsSoldPaisa) / (soldOutputUnits / 1000))
      : null,
  };
}

function cookie(res: Response, name: string, value: string, maxAge?: number) {
  res.cookie(name, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge,
  });
}

const uploadDirectory = process.env.VERCEL
  ? join("/tmp", "agroloop-uploads")
  : join(process.cwd(), "uploads");
mkdirSync(uploadDirectory, { recursive: true });
const upload = multer({
  dest: uploadDirectory,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    cb(null, ["image/jpeg", "image/png", "application/pdf"].includes(file.mimetype));
  },
});

const openApi = {
  openapi: "3.0.3",
  info: { title: "AgroLoop API", version: "1.0.0" },
  servers: [{ url: "/api/v1" }],
  paths: { "/health": { get: { responses: { "200": { description: "Healthy" } } } } },
};
app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApi));
app.get("/health", (_req, res) => res.json({ status: "ok", service: "agroloop-api" }));
app.get("/api/health", (_req, res) => res.json({ status: "ok", service: "agroloop-api", deployment: "vercel" }));

const registerSchema = z.object({
  email: z.string().email(),
  phone: z.string().optional(),
  password: z.string().min(8),
  role: z.enum(["FARMER", "INDUSTRIAL_BUYER"]),
});
app.post("/api/v1/auth/register", authLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid registration", parsed.error.flatten());
  const existing = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (existing) return error(res, 409, "CONFLICT", "Email already registered");
  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const user = await prisma.user.create({
    data: {
      email: parsed.data.email,
      phone: parsed.data.phone,
      passwordHash,
      role: parsed.data.role,
      verified: "PENDING",
    },
  });
  return res.status(201).json({ id: user.id, role: user.role, verified: user.verified });
});

app.post("/api/v1/auth/login", authLimiter, async (req, res) => {
  const parsed = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid login");
  let user;
  try {
    user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  } catch {
    return error(res, 503, "AUTH_UNAVAILABLE", "Authentication is temporarily unavailable");
  }
  if (!user || user.deletedAt || !(await bcrypt.compare(parsed.data.password, user.passwordHash)))
    return error(res, 401, "INVALID_CREDENTIALS", "Invalid email or password");
  if (user.email?.endsWith("@agroloop.demo") && process.env.NODE_ENV === "production" && process.env.DEMO_MODE !== "true")
    return error(res, 401, "DEMO_DISABLED", "Demo accounts are disabled");
  const accessToken = jwt.sign({ id: user.id, role: user.role }, accessSecret, { expiresIn: "15m" });
  const refreshToken = jwt.sign({ id: user.id }, refreshSecret, { expiresIn: "7d" });
  try {
    await prisma.user.update({ where: { id: user.id }, data: { refreshToken } });
  } catch {
    return error(res, 503, "AUTH_UNAVAILABLE", "Could not create a session");
  }
  cookie(res, "accessToken", accessToken, 15 * 60 * 1000);
  cookie(res, "refreshToken", refreshToken, 7 * 24 * 60 * 60 * 1000);
  res.json({ user: { id: user.id, email: user.email, role: user.role } });
});
app.post("/api/v1/auth/refresh", async (req, res) => {
  try {
    const payload = jwt.verify(req.cookies?.refreshToken, refreshSecret) as { id: string };
    const user = await prisma.user.findUnique({ where: { id: payload.id } });
    if (!user || user.deletedAt) return error(res, 401, "INVALID_TOKEN", "Session expired");
    const accessToken = jwt.sign({ id: user.id, role: user.role }, accessSecret, { expiresIn: "15m" });
    cookie(res, "accessToken", accessToken, 15 * 60 * 1000);
    res.json({ ok: true });
  } catch {
    return error(res, 401, "INVALID_TOKEN", "Session expired");
  }
});
app.post("/api/v1/auth/logout", auth, async (req: AuthedRequest, res) => {
  if (req.user) {
    try {
      await prisma.user.update({ where: { id: req.user.id }, data: { refreshToken: null } });
    } catch {}
  }
  res.clearCookie("accessToken");
  res.clearCookie("refreshToken");
  res.json({ ok: true });
});
app.post("/api/v1/auth/verify-otp", auth, async (req: AuthedRequest, res) => {
  const otp = z.object({ code: z.string().length(6) }).safeParse(req.body);
  if (!otp.success) return error(res, 400, "VALIDATION_ERROR", "OTP must contain 6 digits");
  await prisma.user.update({ where: { id: req.user!.id }, data: { verified: "VERIFIED" } });
  res.json({ verified: true });
});
app.get("/api/v1/auth/me", auth, async (req: AuthedRequest, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: { farmerProfile: true, hubProfile: true, buyerProfile: true },
    });
    if (!user || user.deletedAt) return error(res, 401, "INVALID_TOKEN", "Session expired");
    const { id, email, role, verified, farmerProfile, hubProfile, buyerProfile } = user;
    return res.json({ id, email, role, verified, farmerProfile, hubProfile, buyerProfile });
  } catch {
    return error(res, 503, "AUTH_UNAVAILABLE", "Could not load the current user");
  }
});

app.get("/api/v1/public/residue-types", async (_req, res) => {
  try {
    return res.json(await prisma.residueType.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }));
  } catch {
    return res.json([
      { id: "reference-paddy", name: "Paddy straw", rawHhv: 3150, bioCoalHhv: 5820, charYieldPct: 31.5, note: "High volatile K vaporized; safe < 950°C", provenance: "PROPOSAL_REPORTED", dataPending: false },
      { id: "reference-rice-husk", name: "Rice husk", rawHhv: 3380, bioCoalHhv: 5650, charYieldPct: 34, note: "SiO₂ matrix stabilized; no ash sintering", provenance: "PROPOSAL_REPORTED", dataPending: false },
      { id: "reference-bagasse", name: "Sugarcane bagasse", rawHhv: 3850, bioCoalHhv: 6180, charYieldPct: 29, note: "Low ash (< 3.5%)", provenance: "PROPOSAL_REPORTED", dataPending: false },
      { id: "reference-pulses", name: "Arhar/gram stalks", rawHhv: 3920, bioCoalHhv: 6350, charYieldPct: 33.2, note: "Dense fixed carbon", provenance: "PROPOSAL_REPORTED", dataPending: false },
      { id: "reference-corn", name: "Corn cobs", rawHhv: 4050, bioCoalHhv: 6480, charYieldPct: 30.8, note: "High mechanical strength", provenance: "PROPOSAL_REPORTED", dataPending: false },
      { id: "reference-wheat", name: "Wheat straw", rawHhv: null, bioCoalHhv: null, charYieldPct: null, note: "Data pending", provenance: "PROPOSAL_REPORTED", dataPending: true },
    ]);
  }
});
app.get("/api/v1/public/fuel-benchmarks", async (_req, res) => {
  try {
    return res.json(await prisma.fuelBenchmark.findMany({ orderBy: { hhvKcalKg: "asc" } }));
  } catch {
    return res.json([
      { id: "reference-pellets", name: "Densified pellets", hhvKcalKg: 3800, provenance: "PROPOSAL_REPORTED" },
      { id: "reference-coal", name: "Fossil coal G12", hhvKcalKg: 4200, provenance: "PROPOSAL_REPORTED" },
      { id: "reference-biocoal", name: "AgroLoop bio-coal", hhvKcalKg: 6100, provenance: "PROPOSAL_REPORTED" },
    ]);
  }
});
app.post("/api/v1/public/contact", async (req, res) => {
  const parsed = z.object({ name: z.string().min(2), email: z.string().email(), subject: z.string().optional(), message: z.string().min(10) }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid contact message", parsed.error.flatten());
  const message = await prisma.contactMessage.create({ data: parsed.data });
  res.status(201).json(message);
});
app.get("/api/v1/public/lots/:code", async (req, res) => {
  try {
    const lot = await prisma.productLot.findUnique({
      where: { code: String(req.params.code) },
      include: { batch: { include: { inputs: { include: { intake: { include: { listing: true } } } }, qualityTests: true } }, hub: { select: { name: true } } },
    });
    if (!lot) return error(res, 404, "NOT_FOUND", "Lot not found");
    return res.json({ ...lot, batch: { ...lot.batch, inputs: lot.batch.inputs.map(input => ({ id: input.id, intake: { weighedKg: input.intake.weighedKg, listing: { locationText: input.intake.listing.locationText } } })) }, orders: [] });
  } catch {
    return error(res, 503, "DATABASE_UNAVAILABLE", "Lot traceability is unavailable");
  }
});

function authorizePortalApi(req: AuthedRequest, res: Response, next: NextFunction) {
  const role = req.user?.role;
  const path = req.path;
  const method = req.method;
  const isRead = method === "GET";
  let allowed: string[];
  if (path.startsWith("/admin/")) {
    allowed = ["ADMIN"];
  } else if (path === "/farmer/profile") {
    allowed = isRead ? ["FARMER", "HUB_OPERATOR", "ADMIN"] : ["FARMER", "ADMIN"];
  } else if (path === "/farmer/listings") {
    allowed = isRead ? ["FARMER", "HUB_OPERATOR", "ADMIN"] : ["FARMER", "ADMIN"];
  } else if (/^\/farmer\/listings\/[^/]+\/pickup$/.test(path)) {
    allowed = ["FARMER"];
  } else if (path.startsWith("/farmer/")) {
    allowed = ["FARMER", "HUB_OPERATOR", "ADMIN"];
  } else if (path === "/buyer/orders") {
    allowed = isRead ? ["INDUSTRIAL_BUYER", "HUB_OPERATOR", "ADMIN"] : ["HUB_OPERATOR", "ADMIN"];
  } else if (path === "/buyer/profile") {
    allowed = isRead ? ["INDUSTRIAL_BUYER", "HUB_OPERATOR", "ADMIN"] : ["INDUSTRIAL_BUYER", "ADMIN"];
  } else if (path === "/buyer/enquiries") {
    allowed = ["INDUSTRIAL_BUYER", "HUB_OPERATOR", "ADMIN"];
  } else if (path.startsWith("/buyer/")) {
    allowed = ["INDUSTRIAL_BUYER", "HUB_OPERATOR", "ADMIN"];
  } else if (path === "/marketplace/lots") {
    allowed = ["INDUSTRIAL_BUYER", "HUB_OPERATOR", "ADMIN"];
  } else if (path.startsWith("/procurement/purchases")) {
    allowed = isRead ? ["FARMER", "HUB_OPERATOR", "ADMIN"] : ["HUB_OPERATOR", "ADMIN"];
  } else if (path.startsWith("/procurement/")) {
    allowed = ["HUB_OPERATOR", "ADMIN"];
  } else if (path.startsWith("/sales/customers")) {
    allowed = ["HUB_OPERATOR", "ADMIN"];
  } else if (path === "/sales" || /^\/sales\/[^/]+\/invoice$/.test(path)) {
    allowed = isRead ? ["INDUSTRIAL_BUYER", "HUB_OPERATOR", "ADMIN"] : ["HUB_OPERATOR", "ADMIN"];
  } else if (path.startsWith("/sales/")) {
    allowed = ["HUB_OPERATOR", "ADMIN"];
  } else if (path.startsWith("/hub/") || path.startsWith("/batches") || path.startsWith("/inventory") || path.startsWith("/reports/") || path.startsWith("/carbon/") || path.startsWith("/orders/")) {
    allowed = ["HUB_OPERATOR", "ADMIN"];
  } else {
    allowed = ["HUB_OPERATOR", "ADMIN"];
  }
  return role && allowed.includes(role)
    ? next()
    : error(res, 403, "FORBIDDEN", "Not authorised for this resource");
}

app.use("/api/v1", auth, authorizePortalApi);

app.get("/api/v1/farmer/profiles", roles("HUB_OPERATOR", "ADMIN"), async (_req, res) => {
  const profiles = await prisma.farmerProfile.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true, village: true, district: true, state: true, fpoName: true },
    orderBy: { name: "asc" },
  });
  res.json(profiles);
});

app.get("/api/v1/farmer/profile", optionalAuth, async (req: AuthedRequest, res) => {
  const profile = await prisma.farmerProfile.findUnique({ where: { userId: req.user!.role === "FARMER" ? req.user!.id : String(req.query.userId ?? "") } });
  res.json(profile);
});
const optionalProfileNumber = z.preprocess(
  value => value === "" || value === null ? undefined : value,
  z.coerce.number().optional(),
);
export const farmerProfileSchema = z.object({
  name: z.string().trim().min(2),
  village: z.string().trim().min(1),
  district: z.string().trim().min(1),
  state: z.string().trim().min(1),
  landArea: optionalProfileNumber.refine(value => value === undefined || value >= 0),
  fpoName: z.string().optional(),
  latitude: optionalProfileNumber,
  longitude: optionalProfileNumber,
});
app.put("/api/v1/farmer/profile", optionalAuth, async (req: AuthedRequest, res) => {
  const parsed = farmerProfileSchema.safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid profile");
  const profile = await prisma.farmerProfile.upsert({ where: { userId: req.user!.id }, create: { userId: req.user!.id, ...parsed.data }, update: parsed.data });
  res.json(profile);
});

app.get("/api/v1/farmer/listings", optionalAuth, async (req: AuthedRequest, res) => {
  const profile = await prisma.farmerProfile.findUnique({ where: { userId: req.user!.id } });
  const listings = await prisma.residueListing.findMany({
    where: req.user!.role === "FARMER" ? { farmerId: profile?.id ?? "__missing_farmer__" } : { deletedAt: null },
    include: { residueType: true, pickupRequests: true, intakes: true },
    orderBy: { createdAt: "desc" },
  });
  res.json(listings);
});
app.post("/api/v1/farmer/listings", optionalAuth, upload.array("photos", 5), async (req: AuthedRequest, res) => {
  const parsed = z.object({ residueTypeId: z.string(), quantityT: z.coerce.number().positive(), moisturePct: z.coerce.number().min(0).max(100), baleOrLoose: z.enum(["baled", "loose"]), locationText: z.string(), latitude: z.coerce.number().optional(), longitude: z.coerce.number().optional(), availableFrom: z.coerce.date(), availableTo: z.coerce.date() }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid listing", parsed.error.flatten());
  const profile = await prisma.farmerProfile.findUnique({ where: { userId: req.user!.id } });
  if (!profile) return error(res, 400, "PROFILE_REQUIRED", "Create a farmer profile first");
  const listing = await prisma.$transaction(async tx => {
    const created = await tx.residueListing.create({ data: { ...parsed.data, farmerId: profile.id } });
    await notifyOperations(tx, "New farmer sale request", `${profile.name} listed ${parsed.data.quantityT} tonnes of residue for sale.`);
    return created;
  });
  res.status(201).json(listing);
});

app.get("/api/v1/farmer/hubs", optionalAuth, async (req: AuthedRequest, res) => {
  const profile = await prisma.farmerProfile.findUnique({ where: { userId: req.user!.id } });
  if (!profile?.latitude || !profile.longitude) return res.json([]);
  const hubs = await prisma.hubProfile.findMany({ where: { approved: true, deletedAt: null } });
  const distance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const r = 6371, p = Math.PI / 180;
    const a = 0.5 - Math.cos((lat2-lat1)*p)/2 + Math.cos(lat1*p)*Math.cos(lat2*p)*(1-Math.cos((lon2-lon1)*p))/2;
    return 2*r*Math.asin(Math.sqrt(a));
  };
  res.json(hubs.map(hub => ({ ...hub, distanceKm: distance(profile.latitude!, profile.longitude!, hub.latitude, hub.longitude) })).sort((a,b) => a.distanceKm-b.distanceKm));
});
app.post("/api/v1/farmer/listings/:id/pickup", optionalAuth, async (req: AuthedRequest, res) => {
  const profile = await prisma.farmerProfile.findUnique({ where: { userId: req.user!.id } });
  const listing = await prisma.residueListing.findUnique({ where: { id: String(req.params.id) } });
  if (!listing || listing.farmerId !== profile?.id) return error(res, 404, "NOT_FOUND", "Listing not found");
  const parsed = z.object({ mode: z.enum(["PICKUP", "SELF_DELIVERY"]), scheduledAt: z.coerce.date().optional() }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid pickup request");
  const pickupRequest = await prisma.$transaction(async tx => {
    const created = await tx.pickupRequest.create({ data: { listingId: listing.id, ...parsed.data } });
    await notifyOperations(tx, "New pickup request", `${profile.name} requested ${parsed.data.mode.toLowerCase().replace("_", " ")} for a residue listing.`);
    return created;
  });
  res.status(201).json(pickupRequest);
});
app.get("/api/v1/farmer/notifications", optionalAuth, async (req: AuthedRequest, res) =>
  res.json(await prisma.notification.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: "desc" } })));
app.get("/api/v1/notifications", roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) =>
  res.json(await prisma.notification.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: "desc" }, take: 50 })));

app.get("/api/v1/hub/listings", optionalAuth, async (_req, res) =>
  res.json(await prisma.residueListing.findMany({ include: { residueType: true, farmer: true }, orderBy: { createdAt: "desc" } })));
app.post("/api/v1/hub/listings/:id/status", optionalAuth, async (req: AuthedRequest, res) => {
  const parsed = z.object({ status: z.enum(["HUB_ACCEPTED", "PICKUP_SCHEDULED", "COLLECTED", "WEIGHED", "PAID", "REJECTED"]), scheduledAt: z.coerce.date().optional() }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid status");
  const listing = await prisma.residueListing.findUnique({ where: { id: String(req.params.id) } });
  if (!listing) return error(res, 404, "NOT_FOUND", "Listing not found");
  const allowed: Record<string, string[]> = {
    LISTED: ["HUB_ACCEPTED", "REJECTED"],
    HUB_ACCEPTED: ["PICKUP_SCHEDULED", "REJECTED"],
    PICKUP_SCHEDULED: ["COLLECTED", "REJECTED"],
    COLLECTED: ["WEIGHED", "REJECTED"],
    WEIGHED: ["PAID"],
  };
  if (!allowed[listing.status]?.includes(parsed.data.status)) return error(res, 409, "INVALID_TRANSITION", `Cannot change ${listing.status} to ${parsed.data.status}`);
  const result = await prisma.$transaction(async tx => {
    const updated = await tx.residueListing.update({ where: { id: listing.id }, data: { status: parsed.data.status } });
    await tx.notification.create({ data: { userId: (await tx.farmerProfile.findUnique({ where: { id: listing.farmerId } }))?.userId ?? req.user!.id, title: "Listing status updated", body: `Your listing is now ${parsed.data.status}` } });
    await tx.auditLog.create({ data: { actorId: req.user!.id, action: "UPDATE_STATUS", entity: "ResidueListing", entityId: listing.id, before: { status: listing.status }, after: { status: parsed.data.status } } });
    return updated;
  });
  res.json(result);
});
app.post("/api/v1/hub/intakes", optionalAuth, async (req: AuthedRequest, res) => {
  const parsed = z.object({ listingId: z.string(), weighedKg: z.number().positive(), moisturePct: z.number().min(0).max(100), shreddingMm: z.number().optional() }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid intake");
  const hub = await prisma.hubProfile.findUnique({ where: { userId: req.user!.id } });
  if (!hub) return error(res, 400, "PROFILE_REQUIRED", "Create a hub profile first");
  const { listingId, ...intakeData } = parsed.data;
  const intake = await prisma.intakeRecord.create({ data: { listingId, hubId: hub.id, ...intakeData, rejected: parsed.data.moisturePct > 15, flagReason: parsed.data.moisturePct > 15 ? "Moisture above 15%" : null } });
  res.status(201).json(intake);
});
app.get("/api/v1/hub/dashboard", optionalAuth, async (req: AuthedRequest, res) => {
  const hub = req.user!.role === "ADMIN" ? await prisma.hubProfile.findFirst() : await prisma.hubProfile.findUnique({ where: { userId: req.user!.id } });
  const [batches, lots, intakes] = await Promise.all([
    prisma.batch.count({ where: hub ? { hubId: hub.id } : {} }),
    prisma.productLot.aggregate({ where: hub ? { hubId: hub.id } : {}, _sum: { quantityKg: true } }),
    prisma.intakeRecord.aggregate({ where: hub ? { hubId: hub.id } : {}, _sum: { weighedKg: true } }),
  ]);
  res.json({ batches, inventoryKg: lots._sum.quantityKg ?? 0, intakeKg: intakes._sum.weighedKg ?? 0 });
});

app.get("/api/v1/batches", optionalAuth, async (req: AuthedRequest, res) => {
  const hub = await prisma.hubProfile.findUnique({ where: { userId: req.user!.id } });
  res.json(await prisma.batch.findMany({ where: req.user!.role === "ADMIN" ? {} : { hubId: hub?.id }, include: { qualityTests: true, lots: true, inputs: true }, orderBy: { createdAt: "desc" } }));
});
app.post("/api/v1/batches", optionalAuth, async (req: AuthedRequest, res) => {
  const parsed = z.object({ code: z.string().optional(), peakTemperatureC: z.number().min(350).max(500), autothermalTempC: z.number().min(200).max(350), residenceMin: z.number().min(30).max(60), inputKg: z.number().positive(), outputBioCoalKg: z.number().positive(), pyroligneousAcidL: z.number().nonnegative(), intakeIds: z.array(z.string()).default([]) }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid batch", parsed.error.flatten());
  const hub = req.user!.role === "ADMIN" ? await prisma.hubProfile.findFirst() : await prisma.hubProfile.findUnique({ where: { userId: req.user!.id } });
  if (!hub) return error(res, 400, "PROFILE_REQUIRED", "Create a hub profile first");
  const batch = await prisma.$transaction(async tx => {
    const created = await tx.batch.create({ data: { code: parsed.data.code ?? `AGL-${randomUUID().slice(0, 8).toUpperCase()}`, hubId: hub.id, status: "PROCESSING", peakTemperatureC: parsed.data.peakTemperatureC, autothermalTempC: parsed.data.autothermalTempC, residenceMin: parsed.data.residenceMin, inputKg: parsed.data.inputKg, outputBioCoalKg: parsed.data.outputBioCoalKg, pyroligneousAcidL: parsed.data.pyroligneousAcidL, charYieldPct: parsed.data.outputBioCoalKg / parsed.data.inputKg * 100, startedAt: new Date() } });
    await tx.inventoryMovement.create({ data: { hubId: hub.id, type: "BATCH_CONSUME", stockKind: "RESIDUE", batchId: created.id, quantityKg: -parsed.data.inputKg, referenceId: created.code, remarks: "Residue consumed by batch" } });
    await tx.inventoryMovement.create({ data: { hubId: hub.id, type: "BATCH_OUTPUT", stockKind: "PRODUCT", batchId: created.id, quantityKg: parsed.data.outputBioCoalKg, referenceId: created.code, remarks: "Bio-coal batch output" } });
    await tx.auditLog.create({ data: { actorId: req.user!.id, action: "CREATE_BATCH", entity: "Batch", entityId: created.id, after: { code: created.code, inputKg: parsed.data.inputKg, outputKg: parsed.data.outputBioCoalKg } } });
    return created;
  });
  res.status(201).json(batch);
});
app.post("/api/v1/batches/:id/quality", optionalAuth, async (req: AuthedRequest, res) => {
  const parsed = z.object({ hhvKcalKg: z.number().positive(), moisturePct: z.number().nonnegative(), ashPct: z.number().nonnegative(), volatileMatterPct: z.number().optional(), fixedCarbonPct: z.number().optional(), alkaliIndex: z.number().optional(), chlorinePct: z.number().optional(), ashFusionTempC: z.number().optional(), testStandard: z.string().optional(), provenance: z.enum(["PROPOSAL_REPORTED", "LITERATURE", "MODELLED", "MEASURED"]).default("MEASURED") }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid quality test");
  const grade = parsed.data.hhvKcalKg >= 5800 ? "A" : parsed.data.hhvKcalKg >= 5000 ? "B" : "C";
  const batchId = String(req.params.id);
  const test = await prisma.qualityTest.create({ data: { batchId, grade, ...parsed.data } });
  await prisma.batch.update({ where: { id: batchId }, data: { status: "TEST_PENDING" } });
  res.status(201).json(test);
});
app.post("/api/v1/batches/:id/lot", optionalAuth, upload.single("report"), async (req: AuthedRequest, res) => {
  const parsed = z.object({ productType: z.enum(["BIO_COAL", "PYROLIGNEOUS_ACID"]), quantityKg: z.number().positive(), pricePerT: z.number().positive(), hhvKcalKg: z.number().optional(), ashPct: z.number().optional(), moisturePct: z.number().optional(), grade: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid lot");
  const hub = req.user!.role === "ADMIN" ? await prisma.hubProfile.findFirst() : await prisma.hubProfile.findUnique({ where: { userId: req.user!.id } });
  if (!hub) return error(res, 400, "PROFILE_REQUIRED", "Create a hub profile first");
  const lot = await prisma.productLot.create({ data: { code: `LOT-${randomUUID().slice(0, 8).toUpperCase()}`, batchId: String(req.params.id), hubId: hub.id, published: true, qrPayload: "", ...parsed.data } });
  await prisma.productLot.update({ where: { id: lot.id }, data: { qrPayload: lot.code } });
  res.status(201).json(lot);
});
app.get("/api/v1/marketplace/lots", auth, roles("INDUSTRIAL_BUYER", "HUB_OPERATOR", "ADMIN"), async (req, res) => {
  const grade = typeof req.query.grade === "string" ? req.query.grade : undefined;
  const productType = typeof req.query.productType === "string" ? req.query.productType : undefined;
  const maxPrice = typeof req.query.maxPrice === "string" ? Number(req.query.maxPrice) : undefined;
  try {
    const lots = await prisma.productLot.findMany({
      where: {
        published: true,
        ...(grade ? { grade } : {}),
        ...(productType ? { productType } : {}),
        ...(Number.isFinite(maxPrice) ? { pricePerT: { lte: maxPrice } } : {}),
      },
      include: { hub: true, batch: { include: { qualityTests: true } } },
      orderBy: { createdAt: "desc" },
    });
    return res.json(lots);
  } catch {
    return error(res, 503, "DATABASE_UNAVAILABLE", "Marketplace lots are unavailable");
  }
});

app.put("/api/v1/buyer/profile", optionalAuth, async (req: AuthedRequest, res) => {
  const parsed = z.object({ companyName: z.string(), industryType: z.string(), minHhv: z.number().optional(), maxAsh: z.number().optional(), maxMoisture: z.number().optional(), latitude: z.number().optional(), longitude: z.number().optional() }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid buyer profile");
  res.json(await prisma.buyerProfile.upsert({ where: { userId: req.user!.id }, create: { userId: req.user!.id, ...parsed.data }, update: parsed.data }));
});
app.post("/api/v1/buyer/enquiries", optionalAuth, async (req: AuthedRequest, res) => {
  const parsed = z.object({ lotCode: z.string(), message: z.string().min(5), quantityKg: z.coerce.number().positive().optional() }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid enquiry");
  if (!parsed.data.lotCode) return error(res, 400, "VALIDATION_ERROR", "Lot code is required");
  const buyer = await prisma.buyerProfile.findUnique({ where: { userId: req.user!.id } });
  const lot = await prisma.productLot.findUnique({ where: { code: parsed.data.lotCode } });
  if (!buyer || !lot) return error(res, 404, "NOT_FOUND", "Buyer or lot not found");
  const quantityKg = parsed.data.quantityKg ?? lot.quantityKg;
  if (quantityKg > lot.quantityKg) return error(res, 400, "QUANTITY_EXCEEDS_STOCK", "Requested quantity exceeds the available lot quantity");
  const order = await prisma.$transaction(async tx => {
    const created = await tx.order.create({
      data: { buyerId: buyer.id, lotId: lot.id, quantityKg, status: "RFQ", events: { create: { status: "RFQ", note: parsed.data.message } } },
    });
    await notifyOperations(tx, "New buyer purchase request", `${buyer.companyName} requested ${quantityKg} kg from lot ${lot.code}.`);
    return created;
  });
  res.status(201).json(order);
});
app.get("/api/v1/buyer/orders", optionalAuth, async (req: AuthedRequest, res) => {
  try {
    const buyer = await prisma.buyerProfile.findUnique({ where: { userId: req.user!.id } });
    const where = req.user!.role === "INDUSTRIAL_BUYER" ? { buyerId: buyer?.id ?? "__missing_buyer__" } : {};
    return res.json(await prisma.order.findMany({ where, include: { lot: true, events: true }, orderBy: { createdAt: "desc" } }));
  } catch {
    return error(res, 503, "DATABASE_UNAVAILABLE", "Buyer orders are unavailable");
  }
});
app.post("/api/v1/orders/:id/status", optionalAuth, async (req: AuthedRequest, res) => {
  const parsed = z.object({ status: z.enum(["QUOTED", "ORDERED", "DISPATCHED", "DELIVERED", "ACCEPTED", "CANCELLED"]), quotedPricePerT: z.number().optional(), receivedKg: z.number().optional(), qualityRemarks: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid order status");
  const order = await prisma.order.findUnique({ where: { id: String(req.params.id) } });
  if (!order) return error(res, 404, "NOT_FOUND", "Order not found");
  const allowed: Record<string, string[]> = { RFQ: ["QUOTED", "CANCELLED"], QUOTED: ["ORDERED", "CANCELLED"], ORDERED: ["DISPATCHED", "CANCELLED"], DISPATCHED: ["DELIVERED", "CANCELLED"], DELIVERED: ["ACCEPTED"] };
  if (!allowed[order.status]?.includes(parsed.data.status)) return error(res, 409, "INVALID_TRANSITION", `Cannot change ${order.status}`);
  const updated = await prisma.$transaction(async tx => {
    const next = await tx.order.update({ where: { id: order.id }, data: { status: parsed.data.status, quotedPricePerT: parsed.data.quotedPricePerT ?? order.quotedPricePerT, receivedKg: parsed.data.receivedKg, qualityRemarks: parsed.data.qualityRemarks } });
    await tx.orderEvent.create({ data: { orderId: order.id, status: parsed.data.status, note: parsed.data.qualityRemarks } });
    await tx.auditLog.create({ data: { actorId: req.user?.id ?? null, action: "UPDATE_ORDER_STATUS", entity: "Order", entityId: order.id, before: { status: order.status }, after: { status: parsed.data.status } } });
    return next;
  });
  res.json(updated);
});

app.get("/api/v1/admin/analytics", optionalAuth, async (_req, res) => {
  try {
    const [users, hubs, listings, batches, lots, orders] = await Promise.all([
      prisma.user.count(), prisma.hubProfile.count(), prisma.residueListing.aggregate({ _sum: { quantityT: true } }),
      prisma.batch.aggregate({ _sum: { outputBioCoalKg: true } }), prisma.productLot.aggregate({ _sum: { quantityKg: true } }), prisma.order.count(),
    ]);
    return res.json({ users, hubs, residueDivertedT: listings._sum.quantityT ?? 0, bioCoalProducedKg: batches._sum.outputBioCoalKg ?? 0, lotInventoryKg: lots._sum.quantityKg ?? 0, orders });
  } catch {
    return error(res, 503, "DATABASE_UNAVAILABLE", "Analytics are unavailable");
  }
});
app.get("/api/v1/admin/users", optionalAuth, async (_req, res) => {
  try {
    return res.json(await prisma.user.findMany({ include: { farmerProfile: true, hubProfile: true, buyerProfile: true }, orderBy: { createdAt: "desc" } }));
  } catch {
    return error(res, 503, "DATABASE_UNAVAILABLE", "Users are unavailable");
  }
});
app.post("/api/v1/admin/users/:id/verify", optionalAuth, async (req: AuthedRequest, res) => {
  const parsed = z.object({ verified: z.enum(["PENDING", "VERIFIED", "REJECTED"]) }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid verification");
  res.json(await prisma.user.update({ where: { id: String(req.params.id) }, data: { verified: parsed.data.verified } }));
});
app.get("/api/v1/admin/audit", optionalAuth, async (_req, res) => res.json(await prisma.auditLog.findMany({ include: { actor: true }, orderBy: { createdAt: "desc" }, take: 200 })));
app.get("/api/v1/admin/enquiries", optionalAuth, async (_req, res) => res.json(await prisma.contactMessage.findMany({ orderBy: { createdAt: "desc" } })));
app.get("/api/v1/admin/export", optionalAuth, async (req, res) => {
  const format = req.query.format === "json" ? "json" : "csv";
  const data = await prisma.residueListing.findMany({ include: { residueType: true, farmer: true } });
  if (format === "json") return res.json(data);
  const header = "id,residue,quantityT,status\n";
  res.type("text/csv").send(header + data.map(x => `${x.id},${x.residueType.name},${x.quantityT},${x.status}`).join("\n"));
});
app.put("/api/v1/admin/residue-types/:id", optionalAuth, async (req, res) => {
  const parsed = z.object({ rawHhv: z.number().nullable().optional(), bioCoalHhv: z.number().nullable().optional(), charYieldPct: z.number().nullable().optional(), note: z.string().optional(), provenance: z.enum(["PROPOSAL_REPORTED", "LITERATURE", "MODELLED", "MEASURED"]) }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid residue data");
  res.json(await prisma.residueType.update({ where: { id: String(req.params.id) }, data: parsed.data }));
});

app.get("/api/v1/admin/settings", auth, roles("ADMIN"), async (_req, res) => {
  const defaults = [
    ["MOISTURE_DEDUCTION_START_PCT", "15", "Deduct moisture above this percentage"],
    ["FARMER_MIN_RATE_PAISA", "180000", "Minimum farmer procurement price per tonne"],
    ["FARMER_MAX_RATE_PAISA", "220000", "Maximum farmer procurement price per tonne"],
    ["GST_DEFAULT_PERCENT", "5", "Default GST percentage"],
    ["PURCHASE_PREFIX", "PUR", "Purchase number prefix"],
    ["SALE_PREFIX", "SAL", "Sale invoice number prefix"],
  ];
  const stored = await prisma.ledgerSetting.findMany();
  const map = new Map(stored.map(row => [row.key, row]));
  res.json(defaults.map(([key, value, description]) => ({ key, value: map.get(key)?.value ?? value, description })));
});
app.put("/api/v1/admin/settings", auth, roles("ADMIN"), async (req: AuthedRequest, res) => {
  const parsed = z.array(z.object({ key: z.string().min(2), value: z.string() })).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid settings");
  await prisma.$transaction(parsed.data.map(setting => prisma.ledgerSetting.upsert({ where: { key: setting.key }, create: setting, update: { value: setting.value } })));
  await audit(req.user!.id, "UPDATE_SETTINGS", "LedgerSetting", "multiple", null, parsed.data);
  res.json({ ok: true });
});

app.get("/api/v1/procurement/purchases", optionalAuth, roles("HUB_OPERATOR", "ADMIN", "FARMER"), async (req: AuthedRequest, res) => {
  const page = Number(req.query.page ?? 1);
  const limit = Math.min(Number(req.query.limit ?? 20), 100);
  const where: any = {};
  if (req.user!.role === "FARMER") {
    const farmer = await prisma.farmerProfile.findUnique({ where: { userId: req.user!.id } });
    if (!farmer) return res.json({ rows: [], page, limit, total: 0, totals: { tonnes: 0, amountPaisa: 0, paidPaisa: 0, duePaisa: 0 } });
    where.farmerId = farmer.id;
  }
  if (typeof req.query.paymentStatus === "string") where.paymentStatus = req.query.paymentStatus;
  if (typeof req.query.residueTypeId === "string") where.residueTypeId = req.query.residueTypeId;
  if (req.user!.role !== "FARMER" && typeof req.query.farmerId === "string") where.farmerId = req.query.farmerId;
  if (typeof req.query.search === "string" && req.query.search) {
    where.OR = [
      { purchaseNo: { contains: req.query.search, mode: "insensitive" } },
      { farmerNameSnapshot: { contains: req.query.search, mode: "insensitive" } },
    ];
  }
  if (req.query.from || req.query.to) {
    where.purchaseDate = {};
    if (req.query.from) where.purchaseDate.gte = new Date(String(req.query.from));
    if (req.query.to) where.purchaseDate.lte = new Date(String(req.query.to));
  }
  const [rows, total] = await Promise.all([
    prisma.purchase.findMany({ where, include: { farmer: true, residueType: true, hub: true, payments: true }, orderBy: { purchaseDate: "desc" }, skip: (page - 1) * limit, take: limit }),
    prisma.purchase.count({ where }),
  ]);
  const aggregate = await prisma.purchase.aggregate({ where, _sum: { payableWeightKg: true, netPayablePaisa: true, amountPaidPaisa: true, balanceDuePaisa: true } });
  res.json({ rows, page, limit, total, totals: { tonnes: Number(aggregate._sum.payableWeightKg ?? 0) / 1000, amountPaisa: aggregate._sum.netPayablePaisa ?? 0, paidPaisa: aggregate._sum.amountPaidPaisa ?? 0, duePaisa: aggregate._sum.balanceDuePaisa ?? 0 } });
});

app.post("/api/v1/procurement/purchases", optionalAuth, roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) => {
  const parsed = z.object({
    listingId: z.string().optional(),
    intakeRecordId: z.string().optional(),
    farmerId: z.string().optional(),
    residueTypeId: z.string(),
    purchaseDate: z.coerce.date().optional(),
    form: z.enum(["loose", "baled"]),
    grossWeightKg: z.number().nonnegative(),
    tareWeightKg: z.number().nonnegative(),
    moisturePct: z.number().min(0).max(100),
    impurityPct: z.number().min(0).max(100),
    ratePerTonne: z.number().positive(),
    transportMode: z.enum(["HUB_PICKUP", "FARMER_DELIVERY"]),
    vehicleNo: z.string().optional(),
    distanceKm: z.number().nonnegative(),
    transportCost: z.number().nonnegative().default(0),
    loadingCost: z.number().nonnegative().default(0),
    taxPercent: z.number().min(0).max(100).default(0),
    remarks: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid purchase", parsed.error.flatten());
  const hub = req.user!.role === "ADMIN" ? await prisma.hubProfile.findFirst() : await prisma.hubProfile.findUnique({ where: { userId: req.user!.id } });
  if (!hub) return error(res, 400, "PROFILE_REQUIRED", "Create a hub profile first");
  let listing = parsed.data.listingId ? await prisma.residueListing.findUnique({ where: { id: parsed.data.listingId }, include: { farmer: true, residueType: true } }) : null;
  let farmer = parsed.data.farmerId ? await prisma.farmerProfile.findUnique({ where: { id: parsed.data.farmerId } }) : listing?.farmer ?? null;
  if (!farmer) return error(res, 400, "FARMER_REQUIRED", "Select a farmer");
  const residueType = await prisma.residueType.findUnique({ where: { id: parsed.data.residueTypeId } });
  if (!residueType) return error(res, 404, "NOT_FOUND", "Residue type not found");
  const calc = purchaseCalculations({
    grossWeightKg: parsed.data.grossWeightKg,
    tareWeightKg: parsed.data.tareWeightKg,
    moisturePct: parsed.data.moisturePct,
    impurityPct: parsed.data.impurityPct,
    ratePerTonnePaisa: rupeesToPaisa(parsed.data.ratePerTonne),
    transportCostPaisa: rupeesToPaisa(parsed.data.transportCost),
    loadingCostPaisa: rupeesToPaisa(parsed.data.loadingCost),
    taxPercent: parsed.data.taxPercent,
  });
  const grade = parsed.data.moisturePct <= 15 && parsed.data.impurityPct <= 5 ? "A" : parsed.data.moisturePct <= 20 && parsed.data.impurityPct <= 10 ? "B" : "C";
  const count = await prisma.purchase.count();
  const purchaseNo = `PUR-${new Date().getFullYear()}-${String(count + 123).padStart(6, "0")}`;
  const purchase = await prisma.$transaction(async tx => {
    const created = await tx.purchase.create({
      data: {
        purchaseNo,
        purchaseDate: parsed.data.purchaseDate ?? new Date(),
        hubId: hub.id,
        farmerId: farmer!.id,
        farmerNameSnapshot: farmer!.name,
        farmerPhoneSnapshot: (await tx.user.findUnique({ where: { id: farmer!.userId } }))?.phone ?? null,
        farmerVillageSnapshot: farmer!.village,
        farmerDistrictSnapshot: farmer!.district,
        fpoNameSnapshot: farmer!.fpoName,
        listingId: parsed.data.listingId,
        intakeRecordId: parsed.data.intakeRecordId,
        residueTypeId: residueType.id,
        form: parsed.data.form,
        grade,
        grossWeightKg: parsed.data.grossWeightKg,
        tareWeightKg: parsed.data.tareWeightKg,
        netWeightKg: calc.netWeightKg,
        moisturePct: parsed.data.moisturePct,
        impurityPct: parsed.data.impurityPct,
        moistureDeductionKg: calc.moistureDeductionKg,
        impurityDeductionKg: calc.impurityDeductionKg,
        payableWeightKg: calc.payableWeightKg,
        ratePerTonnePaisa: rupeesToPaisa(parsed.data.ratePerTonne),
        grossAmountPaisa: calc.grossAmountPaisa,
        deductionsPaisa: calc.deductionsPaisa,
        transportCostPaisa: rupeesToPaisa(parsed.data.transportCost),
        loadingCostPaisa: rupeesToPaisa(parsed.data.loadingCost),
        taxAmountPaisa: calc.taxAmountPaisa,
        netPayablePaisa: calc.netPayablePaisa,
        balanceDuePaisa: calc.netPayablePaisa,
        transportMode: parsed.data.transportMode,
        vehicleNo: parsed.data.vehicleNo,
        distanceKm: parsed.data.distanceKm,
        remarks: parsed.data.remarks,
        createdById: req.user!.id,
      },
    });
    await tx.auditLog.create({ data: { actorId: req.user!.id, action: "CREATE_DRAFT", entity: "Purchase", entityId: created.id, after: { purchaseNo, status: "DRAFT" } } });
    return created;
  });
  res.status(201).json(purchase);
});

app.post("/api/v1/procurement/purchases/:id/confirm", optionalAuth, roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) => {
  const result = await prisma.$transaction(async tx => {
    const purchase = await tx.purchase.findUnique({ where: { id: String(req.params.id) } });
    if (!purchase) throw new Error("NOT_FOUND");
    if (purchase.status !== "DRAFT") throw new Error("INVALID_STATUS");
    if (req.user!.role === "HUB_OPERATOR") {
      const hub = await tx.hubProfile.findUnique({ where: { userId: req.user!.id } });
      if (purchase.hubId !== hub?.id) throw new Error("FORBIDDEN");
    }
    const confirmed = await tx.purchase.update({ data: { status: "CONFIRMED", approvedById: req.user!.id }, where: { id: purchase.id } });
    await tx.inventoryMovement.create({ data: { hubId: purchase.hubId, type: "PURCHASE_IN", stockKind: "RESIDUE", residueTypeId: purchase.residueTypeId, purchaseId: purchase.id, quantityKg: purchase.payableWeightKg, referenceId: purchase.purchaseNo, remarks: "Confirmed farmer purchase" } });
    await tx.auditLog.create({ data: { actorId: req.user!.id, action: "CONFIRM", entity: "Purchase", entityId: purchase.id, before: { status: "DRAFT" }, after: { status: "CONFIRMED" } } });
    return confirmed;
  }).catch(caught => {
    if (caught instanceof Error && caught.message === "NOT_FOUND") return null;
    if (caught instanceof Error && caught.message === "INVALID_STATUS") throw new Error("INVALID_STATUS");
    if (caught instanceof Error && caught.message === "FORBIDDEN") throw new Error("FORBIDDEN");
    throw caught;
  });
  if (!result) return error(res, 404, "NOT_FOUND", "Purchase not found");
  res.json(result);
});

app.get("/api/v1/procurement/purchases/:id", auth, roles("HUB_OPERATOR", "ADMIN", "FARMER"), async (req: AuthedRequest, res) => {
  const purchase = await prisma.purchase.findUnique({ where: { id: String(req.params.id) }, include: { farmer: true, residueType: true, hub: true, listing: true, intakeRecord: true, payments: true, inventoryMovements: true } });
  if (!purchase) return error(res, 404, "NOT_FOUND", "Purchase not found");
  if (req.user!.role === "FARMER") {
    const farmer = await prisma.farmerProfile.findUnique({ where: { userId: req.user!.id } });
    if (purchase.farmerId !== farmer?.id) return error(res, 403, "FORBIDDEN", "Not your purchase");
  }
  res.json(purchase);
});

app.post("/api/v1/procurement/purchases/:id/payments", optionalAuth, roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) => {
  const parsed = z.object({ amount: z.number().positive(), paidAt: z.coerce.date().optional(), method: z.enum(["CASH", "UPI", "BANK", "CHEQUE"]), referenceNo: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid payment");
  const amountPaisa = rupeesToPaisa(parsed.data.amount);
  const purchase = await prisma.purchase.findUnique({ where: { id: String(req.params.id) } });
  if (!purchase) return error(res, 404, "NOT_FOUND", "Purchase not found");
  if (purchase.status !== "CONFIRMED") return error(res, 409, "INVALID_STATUS", "Purchase must be confirmed");
  if (amountPaisa > purchase.balanceDuePaisa) return error(res, 409, "OVERPAYMENT", "Payment exceeds balance due");
  const updated = await prisma.$transaction(async tx => {
    await tx.purchasePayment.create({ data: { purchaseId: purchase.id, amountPaisa, paidAt: parsed.data.paidAt ?? new Date(), method: parsed.data.method, referenceNo: parsed.data.referenceNo, mockMarker: true, createdById: req.user!.id } });
    const amountPaidPaisa = purchase.amountPaidPaisa + amountPaisa;
    const balanceDuePaisa = purchase.netPayablePaisa - amountPaidPaisa;
    const next = await tx.purchase.update({ where: { id: purchase.id }, data: { amountPaidPaisa, balanceDuePaisa, paymentStatus: balanceDuePaisa === 0 ? "PAID" : "PARTIAL", paymentMethod: parsed.data.method, paymentDate: parsed.data.paidAt ?? new Date(), paymentReference: parsed.data.referenceNo } });
    await tx.auditLog.create({ data: { actorId: req.user!.id, action: "RECORD_PURCHASE_PAYMENT", entity: "Purchase", entityId: purchase.id, before: { amountPaidPaisa: purchase.amountPaidPaisa }, after: { amountPaidPaisa, balanceDuePaisa }, } });
    return next;
  });
  res.status(201).json({ ...updated, mockMarker: "record-keeping only, no real gateway" });
});

app.post("/api/v1/sales/:id/cancel", auth, roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) => {
  const parsed = z.object({ reason: z.string().min(5) }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Cancellation reason required");
  const sale = await prisma.sale.findUnique({ where: { id: String(req.params.id) }, include: { items: true } });
  if (!sale) return error(res, 404, "NOT_FOUND", "Sale not found");
  if (sale.status === "CANCELLED") return error(res, 409, "INVALID_STATUS", "Sale already cancelled");
  const updated = await prisma.$transaction(async tx => {
    if (sale.status === "CONFIRMED") {
      for (const item of sale.items) await tx.productLot.update({ where: { id: item.lotId }, data: { quantityKg: { increment: Number(item.quantity) } } });
    }
    const next = await tx.sale.update({ where: { id: sale.id }, data: { status: "CANCELLED", remarks: parsed.data.reason } });
    await tx.auditLog.create({ data: { actorId: req.user!.id, action: "CANCEL", entity: "Sale", entityId: sale.id, before: { status: sale.status }, after: { status: "CANCELLED", reason: parsed.data.reason } } });
    return next;
  });
  res.json(updated);
});

app.get("/api/v1/sales/:id/invoice", auth, roles("HUB_OPERATOR", "ADMIN", "INDUSTRIAL_BUYER"), async (req: AuthedRequest, res) => {
  const sale = await prisma.sale.findUnique({ where: { id: String(req.params.id) }, include: { customer: true, hub: true, items: true, payments: true } });
  if (!sale) return error(res, 404, "NOT_FOUND", "Sale not found");
  if (req.user!.role === "INDUSTRIAL_BUYER") {
    const buyer = await prisma.buyerProfile.findUnique({ where: { userId: req.user!.id }, include: { customer: true } });
    if (sale.customerId !== buyer?.customer?.id) return error(res, 403, "FORBIDDEN", "Not your sale");
  }
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${sale.saleNo}-invoice.pdf"`);
  const doc = new PDFDocument({ margin: 48 });
  doc.pipe(res);
  doc.fontSize(20).text("AgroLoop Tax Invoice", { align: "center" });
  doc.moveDown();
  doc.fontSize(11).text(`Invoice / Sale No: ${sale.saleNo}`);
  doc.text(`Date: ${sale.saleDate.toISOString().slice(0, 10)} | Hub: ${sale.hub.name}`);
  doc.text(`Customer: ${sale.customer.name}`);
  doc.moveDown();
  for (const item of sale.items) doc.text(`${item.lotCodeSnapshot}: ${Number(item.quantity).toFixed(3)} ${item.unit} @ ₹${paiseToRupees(item.ratePaisa)} / tonne — ₹${paiseToRupees(item.amountPaisa)}`);
  doc.moveDown();
  doc.text(`Subtotal: ₹${paiseToRupees(sale.subtotalPaisa)}`);
  doc.text(`GST (${Number(sale.gstPercent)}%): ₹${paiseToRupees(sale.gstAmountPaisa)}`);
  doc.text(`Freight / other charges: ₹${paiseToRupees(sale.freightPaisa + sale.otherChargesPaisa)}`);
  doc.fontSize(13).text(`Total: ₹${paiseToRupees(sale.totalAmountPaisa)}`);
  doc.fontSize(11).text(`Paid: ₹${paiseToRupees(sale.amountPaidPaisa)} | Balance: ₹${paiseToRupees(sale.balanceDuePaisa)}`);
  doc.moveDown().text("Payment record is mock record-keeping only; no real payment gateway is used.");
  doc.end();
});

app.get("/api/v1/inventory", optionalAuth, roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) => {
  let hubId: string | undefined;
  if (req.user!.role === "HUB_OPERATOR") {
    const hub = await prisma.hubProfile.findUnique({ where: { userId: req.user!.id } });
    if (!hub) return res.json({ residue: [], productLots: [], movements: [] });
    hubId = hub.id;
  }
  const movements = await prisma.inventoryMovement.findMany({ where: hubId ? { hubId } : {}, include: { residueType: true, lot: true }, orderBy: { createdAt: "desc" }, take: 500 });
  const residueMap = new Map<string, { residueTypeId: string; name: string; quantityKg: number }>();
  const lotMap = new Map<string, { lotId: string; code: string; quantityKg: number }>();
  for (const movement of movements) {
    if (movement.stockKind === "RESIDUE" && movement.residueTypeId) {
      const id = movement.residueTypeId;
      const current = residueMap.get(id) ?? { residueTypeId: id, name: movement.residueType?.name ?? "Unknown", quantityKg: 0 };
      current.quantityKg += Number(movement.quantityKg);
      residueMap.set(id, current);
    }
    if (movement.stockKind === "PRODUCT" && movement.lotId) {
      const id = movement.lotId;
      const current = lotMap.get(id) ?? { lotId: id, code: movement.lot?.code ?? "Unknown", quantityKg: 0 };
      current.quantityKg += Number(movement.quantityKg);
      lotMap.set(id, current);
    }
  }
  res.json({ residue: [...residueMap.values()], productLots: [...lotMap.values()], movements });
});

app.get("/api/v1/reports/mass-balance", optionalAuth, roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) => {
  const hubId = req.user!.role === "HUB_OPERATOR"
    ? (await prisma.hubProfile.findUnique({ where: { userId: req.user!.id } }))?.id
    : typeof req.query.hubId === "string" ? req.query.hubId : undefined;
  const from = req.query.from ? new Date(String(req.query.from)) : new Date("2000-01-01");
  const to = req.query.to ? new Date(String(req.query.to)) : new Date();
  const hubWhere = hubId ? { hubId } : {};
  const [purchases, batches, sales] = await Promise.all([
    prisma.purchase.aggregate({ where: { ...hubWhere, status: "CONFIRMED", purchaseDate: { gte: from, lte: to } }, _sum: { payableWeightKg: true } }),
    prisma.batch.aggregate({ where: { ...hubWhere, createdAt: { gte: from, lte: to } }, _sum: { inputKg: true, outputBioCoalKg: true } }),
    prisma.sale.findMany({
      where: { ...hubWhere, status: "CONFIRMED", saleDate: { gte: from, lte: to } },
      select: {
        deliveredQuantity: true,
        items: { select: { quantity: true, unit: true, lot: { select: { productType: true } } } },
      },
    }),
  ]);
  const residuePurchasedKg = Number(purchases._sum.payableWeightKg ?? 0);
  const residueConsumedKg = Number(batches._sum.inputKg ?? 0);
  const bioCoalProducedKg = Number(batches._sum.outputBioCoalKg ?? 0);
  const bioCoalSoldKg = sales.reduce((soldKg, sale) => {
    const orderedQuantity = sale.items.reduce((sum, item) => sum + Number(item.quantity), 0);
    const bioCoalQuantity = sale.items.reduce((sum, item) =>
      item.lot.productType === "BIO_COAL" && item.unit === "kg" ? sum + Number(item.quantity) : sum, 0);
    const deliveryRatio = orderedQuantity > 0
      ? Math.min(1, Number(sale.deliveredQuantity) / orderedQuantity)
      : 0;
    return soldKg + bioCoalQuantity * deliveryRatio;
  }, 0);
  const yieldPct = residueConsumedKg > 0 ? bioCoalProducedKg / residueConsumedKg * 100 : 0;
  const unexplainedLossKg = residueConsumedKg - bioCoalProducedKg;
  res.json({ residuePurchasedKg, residueConsumedKg, bioCoalProducedKg, bioCoalSoldKg, yieldPct, unexplainedLossKg, anomaly: bioCoalSoldKg > bioCoalProducedKg });
});

app.get("/api/v1/reports/profit", optionalAuth, roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) => {
  const hubId = req.user!.role === "HUB_OPERATOR"
    ? (await prisma.hubProfile.findUnique({ where: { userId: req.user!.id } }))?.id
    : typeof req.query.hubId === "string" ? req.query.hubId : undefined;
  const where = hubId ? { hubId } : {};
  const [purchases, sales] = await Promise.all([
    prisma.purchase.groupBy({
      by: ["hubId"],
      where: { ...where, status: "CONFIRMED" },
      _sum: { netPayablePaisa: true, payableWeightKg: true },
    }),
    prisma.sale.findMany({
      where: { ...where, status: "CONFIRMED" },
      select: {
        subtotalPaisa: true,
        discountPaisa: true,
        acceptedQuantity: true,
        items: {
          select: {
            quantity: true,
            lot: {
              select: {
                hubId: true,
                batch: { select: { inputKg: true, outputBioCoalKg: true, pyroligneousAcidL: true } },
              },
            },
          },
        },
      },
    }),
  ]);
  const estimate = calculateGrossMarginEstimate({
    purchases: purchases.map(purchase => ({
      hubId: purchase.hubId,
      netPayablePaisa: Number(purchase._sum.netPayablePaisa ?? 0),
      payableWeightKg: Number(purchase._sum.payableWeightKg ?? 0),
    })),
    sales: sales.map(sale => ({
      subtotalPaisa: sale.subtotalPaisa,
      discountPaisa: sale.discountPaisa,
      acceptedQuantity: Number(sale.acceptedQuantity),
      items: sale.items.map(item => ({
        quantity: Number(item.quantity),
        hubId: item.lot.hubId,
        batchInputKg: Number(item.lot.batch.inputKg),
        bioCoalOutputKg: Number(item.lot.batch.outputBioCoalKg),
        pyroligneousAcidL: Number(item.lot.batch.pyroligneousAcidL),
      })),
    })),
  });
  res.json({ label: "Management estimate", ...estimate });
});

app.get("/api/v1/reports/ageing", optionalAuth, roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) => {
  const sales = await prisma.sale.findMany({ where: { status: "CONFIRMED", balanceDuePaisa: { gt: 0 } }, include: { customer: true }, orderBy: { dueDate: "asc" } });
  const now = new Date();
  const buckets = { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
  for (const sale of sales) {
    const dueDate = sale.dueDate ?? sale.saleDate;
    const days = Math.max(0, Math.floor((now.getTime() - dueDate.getTime()) / 86400000));
    if (days <= 30) buckets["0-30"] += sale.balanceDuePaisa;
    else if (days <= 60) buckets["31-60"] += sale.balanceDuePaisa;
    else if (days <= 90) buckets["61-90"] += sale.balanceDuePaisa;
    else buckets["90+"] += sale.balanceDuePaisa;
  }
  res.json({ buckets, invoices: sales });
});

app.get("/api/v1/procurement/export", optionalAuth, async (req, res) => {
  const rows = await prisma.purchase.findMany({ include: { farmer: true, residueType: true, hub: true }, orderBy: { purchaseDate: "desc" } });
  const headers = ["Purchase No", "Date", "Hub", "Farmer", "Residue", "Payable Kg", "Net Payable Rs", "Paid Rs", "Balance Rs", "Payment Status", "Status"];
  const values = rows.map(row => [row.purchaseNo, row.purchaseDate.toISOString().slice(0, 10), row.hub.name, row.farmerNameSnapshot, row.residueType.name, Number(row.payableWeightKg).toFixed(3), paiseToRupees(row.netPayablePaisa), paiseToRupees(row.amountPaidPaisa), paiseToRupees(row.balanceDuePaisa), row.paymentStatus, row.status]);
  if (req.query.format === "xls") {
    const table = `<table><thead><tr>${headers.map(value => `<th>${value}</th>`).join("")}</tr></thead><tbody>${values.map(row => `<tr>${row.map(value => `<td>${String(value).replace(/&/g, "&amp;")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    res.setHeader("Content-Type", "application/vnd.ms-excel");
    res.setHeader("Content-Disposition", 'attachment; filename="purchases.xls"');
    return res.send(table);
  }
  const csv = [headers, ...values].map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\n");
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", 'attachment; filename="purchases.csv"');
  res.send(csv);
});

app.get("/api/v1/sales/export", optionalAuth, async (req, res) => {
  const rows = await prisma.sale.findMany({ include: { customer: true, hub: true, items: true }, orderBy: { saleDate: "desc" } });
  const headers = ["Sale No", "Date", "Hub", "Customer", "Product", "Subtotal Rs", "GST Rs", "Total Rs", "Paid Rs", "Balance Rs", "Payment Status", "Delivery Status"];
  const values = rows.map(row => [row.saleNo, row.saleDate.toISOString().slice(0, 10), row.hub.name, row.customer.name, row.items.map(item => item.unit === "L" ? "PYROLIGNEOUS_ACID" : "BIO_COAL").join(";"), paiseToRupees(row.subtotalPaisa), paiseToRupees(row.gstAmountPaisa), paiseToRupees(row.totalAmountPaisa), paiseToRupees(row.amountPaidPaisa), paiseToRupees(row.balanceDuePaisa), row.paymentStatus, row.deliveryStatus]);
  if (req.query.format === "xls") {
    const table = `<table><thead><tr>${headers.map(value => `<th>${value}</th>`).join("")}</tr></thead><tbody>${values.map(row => `<tr>${row.map(value => `<td>${String(value).replace(/&/g, "&amp;")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    res.setHeader("Content-Type", "application/vnd.ms-excel");
    res.setHeader("Content-Disposition", 'attachment; filename="sales.xls"');
    return res.send(table);
  }
  const csv = [headers, ...values].map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\n");
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", 'attachment; filename="sales.csv"');
  res.send(csv);
});

app.post("/api/v1/procurement/purchases/:id/cancel", optionalAuth, async (req: AuthedRequest, res) => {
  const parsed = z.object({ reason: z.string().min(5) }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Cancellation reason required");
  const purchase = await prisma.purchase.findUnique({ where: { id: String(req.params.id) } });
  if (!purchase) return error(res, 404, "NOT_FOUND", "Purchase not found");
  if (purchase.status !== "CONFIRMED" && purchase.status !== "DRAFT") return error(res, 409, "INVALID_STATUS", "Purchase already cancelled");
  const updated = await prisma.$transaction(async tx => {
    const next = await tx.purchase.update({ where: { id: purchase.id }, data: { status: "CANCELLED", cancellationReason: parsed.data.reason } });
    if (purchase.status === "CONFIRMED") await tx.inventoryMovement.create({ data: { hubId: purchase.hubId, type: "ADJUSTMENT", stockKind: "RESIDUE", residueTypeId: purchase.residueTypeId, purchaseId: purchase.id, quantityKg: -Number(purchase.payableWeightKg), referenceId: `CANCEL-${purchase.purchaseNo}`, remarks: parsed.data.reason } });
    await tx.auditLog.create({ data: { actorId: req.user!.id, action: "CANCEL", entity: "Purchase", entityId: purchase.id, before: { status: purchase.status }, after: { status: "CANCELLED", reason: parsed.data.reason } } });
    return next;
  });
  res.json(updated);
});

app.get("/api/v1/procurement/purchases/:id/receipt", optionalAuth, roles("HUB_OPERATOR", "ADMIN", "FARMER"), async (req: AuthedRequest, res) => {
  let purchaseData: {
    purchaseNo: string;
    purchaseDate: Date;
    hubName: string;
    farmerName: string;
    village: string;
    district: string;
    residueName: string;
    grossWeightKg: number;
    tareWeightKg: number;
    netWeightKg: number;
    moisturePct: number;
    impurityPct: number;
    moistureDeductionKg: number;
    payableWeightKg: number;
    ratePerTonnePaisa: number;
    grossAmountPaisa: number;
    deductionsPaisa: number;
    transportCostPaisa: number;
    loadingCostPaisa: number;
    taxAmountPaisa: number;
    netPayablePaisa: number;
    amountPaidPaisa: number;
    balanceDuePaisa: number;
    paymentStatus: string;
  } | null = null;

  try {
    const purchase = await prisma.purchase.findUnique({ where: { id: String(req.params.id) }, include: { farmer: true, residueType: true, hub: true } });
    if (purchase) {
      if (req.user!.role === "FARMER") {
        const farmer = await prisma.farmerProfile.findUnique({ where: { userId: req.user!.id } });
        if (purchase.farmerId !== farmer?.id) return error(res, 403, "FORBIDDEN", "Not your purchase");
      }
      purchaseData = {
        purchaseNo: purchase.purchaseNo,
        purchaseDate: purchase.purchaseDate,
        hubName: purchase.hub.name,
        farmerName: purchase.farmerNameSnapshot,
        village: purchase.farmerVillageSnapshot,
        district: purchase.farmerDistrictSnapshot,
        residueName: purchase.residueType.name,
        grossWeightKg: Number(purchase.grossWeightKg),
        tareWeightKg: Number(purchase.tareWeightKg),
        netWeightKg: Number(purchase.netWeightKg),
        moisturePct: Number(purchase.moisturePct),
        impurityPct: Number(purchase.impurityPct),
        moistureDeductionKg: Number(purchase.moistureDeductionKg),
        payableWeightKg: Number(purchase.payableWeightKg),
        ratePerTonnePaisa: purchase.ratePerTonnePaisa,
        grossAmountPaisa: purchase.grossAmountPaisa,
        deductionsPaisa: purchase.deductionsPaisa,
        transportCostPaisa: purchase.transportCostPaisa,
        loadingCostPaisa: purchase.loadingCostPaisa,
        taxAmountPaisa: purchase.taxAmountPaisa,
        netPayablePaisa: purchase.netPayablePaisa,
        amountPaidPaisa: purchase.amountPaidPaisa,
        balanceDuePaisa: purchase.balanceDuePaisa,
        paymentStatus: purchase.paymentStatus,
      };
    }
  } catch {
    return error(res, 503, "DATABASE_UNAVAILABLE", "Receipt is unavailable while PostgreSQL is disconnected");
  }
  if (!purchaseData) return error(res, 404, "NOT_FOUND", "Purchase not found");

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${purchaseData.purchaseNo}-receipt.pdf"`);
  const doc = new PDFDocument({ size: "A4", margin: 42 });
  doc.pipe(res);

  doc.rect(42, 42, 511, 74).fill("#173a29");
  doc.fillColor("#ffffff").fontSize(22).text("AGROLOOP", 62, 62, { characterSpacing: 1.2 });
  doc.fontSize(10).text("PURCHASE RECEIPT / WEIGHMENT VOUCHER", 62, 91);
  doc.fontSize(10).text(purchaseData.purchaseNo, 420, 62, { width: 112, align: "right" });
  doc.text(purchaseData.purchaseDate.toISOString().slice(0, 10), 420, 78, { width: 112, align: "right" });

  doc.fillColor("#173a29").fontSize(11).text("ISSUED BY", 42, 138);
  doc.font("Helvetica-Bold").text(purchaseData.hubName, 42, 154);
  doc.font("Helvetica").text("Village hub / Procurement division", 42, 170);

  doc.fontSize(11).text("FARMER DETAILS", 330, 138);
  doc.font("Helvetica-Bold").text(purchaseData.farmerName, 330, 154);
  doc.font("Helvetica").text(`${purchaseData.village}, ${purchaseData.district}`, 330, 170);

  doc.moveTo(42, 198).lineTo(553, 198).strokeColor("#d7d1b5").stroke();
  doc.fillColor("#173a29").fontSize(11).text("WEIGHMENT", 42, 214);

  const weightRows = [
    ["Residue", purchaseData.residueName],
    ["Gross weight", `${purchaseData.grossWeightKg.toFixed(3)} kg`],
    ["Tare weight", `${purchaseData.tareWeightKg.toFixed(3)} kg`],
    ["Net weight", `${purchaseData.netWeightKg.toFixed(3)} kg`],
    ["Moisture", `${purchaseData.moisturePct.toFixed(2)}%`],
    ["Impurity", `${purchaseData.impurityPct.toFixed(2)}%`],
    ["Deducted weight", `${purchaseData.moistureDeductionKg.toFixed(3)} kg`],
    ["Payable weight", `${purchaseData.payableWeightKg.toFixed(3)} kg`],
  ];
  let rowY = 236;
  for (const [label, value] of weightRows) {
    doc.fillColor("#667268").text(label, 42, rowY, { width: 150 });
    doc.fillColor("#173a29").font("Helvetica-Bold").text(value, 200, rowY, { width: 180 });
    doc.font("Helvetica");
    rowY += 24;
  }

  doc.moveTo(330, 214).lineTo(330, 428).strokeColor("#d7d1b5").stroke();
  doc.fillColor("#173a29").fontSize(11).text("AMOUNT SUMMARY", 350, 214);
  const amountRows = [
    ["Gross value", `₹${paiseToRupees(purchaseData.grossAmountPaisa)}`],
    ["Weight deductions", `- ₹${paiseToRupees(purchaseData.deductionsPaisa)}`],
    ["Transport", `₹${paiseToRupees(purchaseData.transportCostPaisa)}`],
    ["Loading", `₹${paiseToRupees(purchaseData.loadingCostPaisa)}`],
    ["Tax", `₹${paiseToRupees(purchaseData.taxAmountPaisa)}`],
  ];
  let amountY = 244;
  for (const [label, value] of amountRows) {
    doc.fillColor("#667268").text(label, 350, amountY, { width: 110 });
    doc.fillColor("#173a29").font("Helvetica-Bold").text(value, 460, amountY, { width: 93, align: "right" });
    doc.font("Helvetica");
    amountY += 28;
  }
  doc.rect(350, 390, 203, 42).fill("#dde8c9");
  doc.fillColor("#173a29").fontSize(10).text("NET PAYABLE", 360, 402);
  doc.fontSize(15).text(`₹${paiseToRupees(purchaseData.netPayablePaisa)}`, 430, 399, { width: 112, align: "right" });

  doc.fillColor("#173a29").fontSize(11).text("PAYMENT", 42, 452);
  doc.font("Helvetica-Bold").text(purchaseData.paymentStatus, 42, 470);
  doc.font("Helvetica").fontSize(10).fillColor("#667268");
  doc.text(`Amount paid: ₹${paiseToRupees(purchaseData.amountPaidPaisa)}`, 42, 492);
  doc.text(`Balance due: ₹${paiseToRupees(purchaseData.balanceDuePaisa)}`, 42, 508);
  doc.text(`Rate applied: ₹${paiseToRupees(purchaseData.ratePerTonnePaisa)} per tonne`, 42, 524);

  doc.rect(42, 575, 511, 52).fill("#f7f4e8");
  doc.fillColor("#667268").fontSize(9);
  doc.text("MOCK PAYMENT RECORD", 62, 588);
  doc.text("This voucher is for record-keeping only. No real payment gateway or bank transfer is implied.", 62, 604, { width: 470 });

  doc.fillColor("#173a29").fontSize(9).text("Authorized signature", 42, 695);
  doc.moveTo(42, 720).lineTo(220, 720).strokeColor("#173a29").stroke();
  doc.text("Farmer acknowledgement", 360, 695);
  doc.moveTo(360, 720).lineTo(553, 720).stroke();
  doc.end();
});

app.get("/api/v1/sales/customers", optionalAuth, roles("HUB_OPERATOR", "ADMIN"), async (_req: AuthedRequest, res) => {
  try {
    const rows = await prisma.customer.findMany({ where: { deletedAt: null }, include: { sales: true }, orderBy: { name: "asc" } });
    return res.json(rows);
  } catch {
    return error(res, 503, "DATABASE_UNAVAILABLE", "Customers are unavailable");
  }
});
app.post("/api/v1/sales/customers", optionalAuth, roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) => {
  const parsed = z.object({
    name: z.string().min(2),
    industryType: z.string().min(2),
    gstin: z.string().optional(),
    pan: z.string().optional(),
    address: z.string().optional(),
    state: z.string().optional(),
    contactPerson: z.string().optional(),
    phone: z.string().optional(),
    email: z.string().email().optional(),
    creditTermsDays: z.number().int().nonnegative().default(30),
    creditLimit: z.number().nonnegative().default(0),
    notes: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid customer", parsed.error.flatten());
  const customer = await prisma.customer.create({ data: { ...parsed.data, creditLimitPaisa: rupeesToPaisa(parsed.data.creditLimit) } });
  await audit(req.user!.id, "CREATE", "Customer", customer.id, null, customer);
  res.status(201).json(customer);
});

app.get("/api/v1/sales/customers/:id", auth, roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) => {
  const customer = await prisma.customer.findUnique({ where: { id: String(req.params.id) }, include: { sales: { include: { items: true, payments: true }, orderBy: { saleDate: "desc" } } } });
  if (!customer) return error(res, 404, "NOT_FOUND", "Customer not found");
  const totalSoldPaisa = customer.sales.reduce((sum, sale) => sum + sale.totalAmountPaisa, 0);
  const outstandingPaisa = customer.sales.reduce((sum, sale) => sum + sale.balanceDuePaisa, 0);
  const totalQuantityKg = customer.sales.flatMap(sale => sale.items).reduce((sum, item) => sum + Number(item.quantity), 0);
  res.json({ customer, totals: { totalSoldPaisa, outstandingPaisa, totalQuantityKg, salesCount: customer.sales.length } });
});

app.get("/api/v1/sales", optionalAuth, roles("HUB_OPERATOR", "ADMIN", "INDUSTRIAL_BUYER"), async (req: AuthedRequest, res) => {
  const page = Number(req.query.page ?? 1);
  const limit = Math.min(Number(req.query.limit ?? 20), 100);
  const where: any = {};
  if (req.user!.role === "INDUSTRIAL_BUYER") {
    const buyer = await prisma.buyerProfile.findUnique({ where: { userId: req.user!.id }, include: { customer: true } });
    if (!buyer?.customer) return res.json({ rows: [], page, limit, total: 0, totals: { quantityKg: 0, amountPaisa: 0, paidPaisa: 0, duePaisa: 0 } });
    where.customerId = buyer.customer.id;
  }
  if (typeof req.query.paymentStatus === "string") where.paymentStatus = req.query.paymentStatus;
  if (typeof req.query.deliveryStatus === "string") where.deliveryStatus = req.query.deliveryStatus;
  if (req.user!.role !== "INDUSTRIAL_BUYER" && typeof req.query.customerId === "string") where.customerId = req.query.customerId;
  if (typeof req.query.productType === "string") where.items = { some: { lot: { productType: req.query.productType } } };
  const [rows, total] = await Promise.all([
    prisma.sale.findMany({ where, include: { customer: true, hub: true, items: { include: { lot: true } }, payments: true, order: true }, orderBy: { saleDate: "desc" }, skip: (page - 1) * limit, take: limit }),
    prisma.sale.count({ where }),
  ]);
  const aggregate = await prisma.sale.aggregate({ where, _sum: { totalAmountPaisa: true, amountPaidPaisa: true, balanceDuePaisa: true } });
  res.json({ rows, page, limit, total, totals: { amountPaisa: aggregate._sum.totalAmountPaisa ?? 0, paidPaisa: aggregate._sum.amountPaidPaisa ?? 0, duePaisa: aggregate._sum.balanceDuePaisa ?? 0 } });
});

app.post("/api/v1/sales", optionalAuth, roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) => {
  const parsed = z.object({
    customerId: z.string(),
    orderId: z.string().optional(),
    saleDate: z.coerce.date().optional(),
    gstPercent: z.number().min(0).max(100).default(5),
    discount: z.number().nonnegative().default(0),
    freight: z.number().nonnegative().default(0),
    otherCharges: z.number().nonnegative().default(0),
    paymentTerms: z.string().optional(),
    dueDate: z.coerce.date().optional(),
    items: z.array(z.object({ lotId: z.string(), quantity: z.number().positive(), unit: z.enum(["kg", "L"]), ratePerTonne: z.number().positive() })).min(1),
  }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid sale", parsed.error.flatten());
  const hub = req.user!.role === "ADMIN" ? await prisma.hubProfile.findFirst() : await prisma.hubProfile.findUnique({ where: { userId: req.user!.id } });
  if (!hub) return error(res, 400, "PROFILE_REQUIRED", "Create a hub profile first");
  const customer = await prisma.customer.findUnique({ where: { id: parsed.data.customerId } });
  if (!customer) return error(res, 404, "NOT_FOUND", "Customer not found");
  const lots = await prisma.productLot.findMany({ where: { id: { in: parsed.data.items.map(item => item.lotId) } } });
  if (lots.length !== parsed.data.items.length) return error(res, 404, "NOT_FOUND", "One or more lots not found");
  let subtotalPaisa = 0;
  const itemData = parsed.data.items.map(item => {
    const lot = lots.find(candidate => candidate.id === item.lotId)!;
    const amountPaisa = item.unit === "kg"
      ? Math.round(item.quantity / 1000 * rupeesToPaisa(item.ratePerTonne))
      : Math.round(item.quantity * rupeesToPaisa(item.ratePerTonne) / 1000);
    subtotalPaisa += amountPaisa;
    return {
      lotId: lot.id,
      lotCodeSnapshot: lot.code,
      quantity: item.quantity,
      unit: item.unit,
      ratePaisa: rupeesToPaisa(item.ratePerTonne),
      gradeSnapshot: lot.grade ?? "C",
      hhvSnapshot: lot.hhvKcalKg,
      ashSnapshot: lot.ashPct,
      amountPaisa,
    };
  });
  const discountPaisa = rupeesToPaisa(parsed.data.discount);
  const freightPaisa = rupeesToPaisa(parsed.data.freight);
  const otherChargesPaisa = rupeesToPaisa(parsed.data.otherCharges);
  const gstAmountPaisa = Math.round((subtotalPaisa - discountPaisa) * parsed.data.gstPercent / 100);
  const totalAmountPaisa = subtotalPaisa - discountPaisa + gstAmountPaisa + freightPaisa + otherChargesPaisa;
  const count = await prisma.sale.count();
  const saleNo = `SAL-${new Date().getFullYear()}-${String(count + 45).padStart(6, "0")}`;
  const sale = await prisma.sale.create({
    data: {
      saleNo,
      saleDate: parsed.data.saleDate ?? new Date(),
      hubId: hub.id,
      customerId: customer.id,
      orderId: parsed.data.orderId,
      subtotalPaisa,
      discountPaisa,
      gstPercent: parsed.data.gstPercent,
      gstAmountPaisa,
      freightPaisa,
      otherChargesPaisa,
      totalAmountPaisa,
      balanceDuePaisa: totalAmountPaisa,
      deliveredQuantity: 0,
      acceptedQuantity: 0,
      rejectedQuantity: 0,
      dueDate: parsed.data.dueDate,
      paymentTerms: parsed.data.paymentTerms,
      createdById: req.user!.id,
      items: { create: itemData },
    },
    include: { items: true, customer: true },
  });
  await audit(req.user!.id, "CREATE_DRAFT", "Sale", sale.id, null, { saleNo, status: "DRAFT" });
  res.status(201).json(sale);
});

app.post("/api/v1/sales/:id/confirm", optionalAuth, roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) => {
  const saleId = String(req.params.id);
  try {
    const sale = await prisma.$transaction(async tx => {
      const draft = await tx.sale.findUnique({ where: { id: saleId }, include: { items: true } });
      if (!draft) throw new Error("NOT_FOUND");
      if (draft.status !== "DRAFT") throw new Error("INVALID_STATUS");
      for (const item of draft.items) {
        const lot = await tx.productLot.findUnique({ where: { id: item.lotId } });
        if (!lot || Number(lot.quantityKg) < Number(item.quantity)) throw new Error("OVERSELL");
      }
      for (const item of draft.items) {
        await tx.productLot.update({ where: { id: item.lotId }, data: { quantityKg: { decrement: Number(item.quantity) } } });
        await tx.inventoryMovement.create({ data: { hubId: draft.hubId, type: "SALE_OUT", stockKind: "PRODUCT", lotId: item.lotId, saleId: draft.id, quantityKg: -Number(item.quantity), referenceId: draft.saleNo, remarks: "Confirmed sale dispatch commitment" } });
      }
      const confirmed = await tx.sale.update({ where: { id: draft.id }, data: { status: "CONFIRMED", deliveryStatus: "PLANNED" } });
      await tx.auditLog.create({ data: { actorId: req.user!.id, action: "CONFIRM", entity: "Sale", entityId: draft.id, before: { status: "DRAFT" }, after: { status: "CONFIRMED" } } });
      return confirmed;
    });
    res.json(sale);
  } catch (caught) {
    if (caught instanceof Error && caught.message === "NOT_FOUND") return error(res, 404, "NOT_FOUND", "Sale not found");
    if (caught instanceof Error && caught.message === "INVALID_STATUS") return error(res, 409, "INVALID_STATUS", "Sale is not a draft");
    if (caught instanceof Error && caught.message === "OVERSELL") return error(res, 409, "OVERSELL", "Sale exceeds lot availability");
    throw caught;
  }
});

app.post("/api/v1/sales/:id/delivery", optionalAuth, roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) => {
  const parsed = z.object({
    status: z.enum(["DISPATCHED", "DELIVERED", "ACCEPTED", "DISPUTED"]),
    vehicleNo: z.string().optional(),
    driverName: z.string().optional(),
    dispatchDate: z.coerce.date().optional(),
    deliveryDate: z.coerce.date().optional(),
    deliveredQuantity: z.number().nonnegative().optional(),
    acceptedQuantity: z.number().nonnegative().optional(),
    rejectedQuantity: z.number().nonnegative().optional(),
    rejectionReason: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid delivery");
  const sale = await prisma.sale.findUnique({ where: { id: String(req.params.id) } });
  if (!sale) return error(res, 404, "NOT_FOUND", "Sale not found");
  if (sale.status !== "CONFIRMED") return error(res, 409, "INVALID_STATUS", "Sale must be confirmed");
  const updated = await prisma.$transaction(async tx => {
    const next = await tx.sale.update({ where: { id: sale.id }, data: {
      deliveryStatus: parsed.data.status,
      vehicleNo: parsed.data.vehicleNo ?? sale.vehicleNo,
      driverName: parsed.data.driverName ?? sale.driverName,
      dispatchDate: parsed.data.dispatchDate ?? sale.dispatchDate,
      deliveryDate: parsed.data.deliveryDate ?? sale.deliveryDate,
      deliveredQuantity: parsed.data.deliveredQuantity ?? sale.deliveredQuantity,
      acceptedQuantity: parsed.data.acceptedQuantity ?? sale.acceptedQuantity,
      rejectedQuantity: parsed.data.rejectedQuantity ?? sale.rejectedQuantity,
      rejectionReason: parsed.data.rejectionReason,
    } });
    await tx.auditLog.create({ data: { actorId: req.user!.id, action: "UPDATE_DELIVERY", entity: "Sale", entityId: sale.id, before: { deliveryStatus: sale.deliveryStatus }, after: { deliveryStatus: parsed.data.status } } });
    return next;
  });
  res.json(updated);
});

app.post("/api/v1/sales/:id/payments", optionalAuth, roles("HUB_OPERATOR", "ADMIN"), async (req: AuthedRequest, res) => {
  const parsed = z.object({ amount: z.number().positive(), paidAt: z.coerce.date().optional(), method: z.enum(["CASH", "UPI", "BANK", "CHEQUE"]), referenceNo: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid payment");
  const amountPaisa = rupeesToPaisa(parsed.data.amount);
  const sale = await prisma.sale.findUnique({ where: { id: String(req.params.id) } });
  if (!sale) return error(res, 404, "NOT_FOUND", "Sale not found");
  if (sale.status !== "CONFIRMED") return error(res, 409, "INVALID_STATUS", "Sale must be confirmed");
  if (amountPaisa > sale.balanceDuePaisa) return error(res, 409, "OVERPAYMENT", "Payment exceeds balance due");
  const updated = await prisma.$transaction(async tx => {
    await tx.salePayment.create({ data: { saleId: sale.id, amountPaisa, paidAt: parsed.data.paidAt ?? new Date(), method: parsed.data.method, referenceNo: parsed.data.referenceNo, mockMarker: true, createdById: req.user!.id } });
    const amountPaidPaisa = sale.amountPaidPaisa + amountPaisa;
    const balanceDuePaisa = sale.totalAmountPaisa - amountPaidPaisa;
    const overdue = balanceDuePaisa > 0 && sale.dueDate && sale.dueDate < new Date();
    const next = await tx.sale.update({ where: { id: sale.id }, data: { amountPaidPaisa, balanceDuePaisa, paymentStatus: balanceDuePaisa === 0 ? "PAID" : overdue ? "OVERDUE" : "PARTIAL" } });
    await tx.auditLog.create({ data: { actorId: req.user!.id, action: "RECORD_SALE_PAYMENT", entity: "Sale", entityId: sale.id, before: { amountPaidPaisa: sale.amountPaidPaisa }, after: { amountPaidPaisa, balanceDuePaisa } } });
    return next;
  });
  res.status(201).json({ ...updated, mockMarker: "record-keeping only, no real gateway" });
});

app.get("/api/v1/carbon/batch/:batchId", auth, roles("ADMIN", "HUB_OPERATOR"), async (req, res) => {
  const batch = await prisma.batch.findUnique({ where: { id: String(req.params.batchId) }, include: { carbonEstimates: true } });
  if (!batch) return error(res, 404, "NOT_FOUND", "Batch not found");
  res.json(batch.carbonEstimates);
});
app.post("/api/v1/carbon/batch/:batchId/estimate", auth, roles("ADMIN", "HUB_OPERATOR"), async (req, res) => {
  const parsed = z.object({ transportKm: z.number().nonnegative().default(25), processEmissionT: z.number().nonnegative().default(0.12), transportEmissionT: z.number().nonnegative().default(0.08) }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "VALIDATION_ERROR", "Invalid carbon inputs");
  const batch = await prisma.batch.findUnique({ where: { id: String(req.params.batchId) } });
  if (!batch) return error(res, 404, "NOT_FOUND", "Batch not found");
  const avoidedBurningT = batch.inputKg / 1000 * 1.4;
  const displacedCoalT = batch.outputBioCoalKg ? batch.outputBioCoalKg / 1000 * 6100 / 4200 : 0;
  const net = avoidedBurningT + displacedCoalT - parsed.data.processEmissionT - parsed.data.transportEmissionT;
  const estimate = await prisma.carbonEstimate.create({ data: { batchId: batch.id, avoidedBurningT, displacedCoalT, processT: parsed.data.processEmissionT, transportT: parsed.data.transportEmissionT, netEstimatedT: net, assumptions: `25 km reference transport; open-burning factor 1.4 tCO2e/t residue; energy equivalence uses 6100/4200 HHV`, formula: "estimated abatement (not verified) = avoided open burning + displaced coal (HHV energy equivalence) - process - transport" } });
  res.status(201).json(estimate);
});

app.use((caught: unknown, _req: Request, res: Response, _next: NextFunction) => {
  logger.error(caught);
  const code = caught && typeof caught === "object"
    ? ("code" in caught ? caught.code : "errorCode" in caught ? caught.errorCode : undefined)
    : undefined;
  const initializationFailure = caught instanceof Error && caught.name === "PrismaClientInitializationError";
  if (initializationFailure || ["P1000", "P1001", "P1002", "P1003", "P1008", "P1010", "P1011", "P1017", "P2024"].includes(String(code))) {
    return error(res, 503, "DATABASE_UNAVAILABLE", "Database is unavailable; check the connection and migrations");
  }
  return error(res, 500, "INTERNAL_ERROR", "An unexpected error occurred");
});

export { app, prisma };
export default app;
if (process.env.NODE_ENV !== "test" && !process.env.VERCEL) {
  app.listen(Number(process.env.API_PORT ?? 4000), "0.0.0.0", () => logger.info({ port: process.env.API_PORT ?? 4000 }, "AgroLoop API listening"));
}
