import { test, expect } from "@playwright/test";

const accounts = {
  hub: ["hub@agroloop.demo", "Hub@12345"],
  farmer: ["farmer@agroloop.demo", "Farmer@12345"],
  buyer: ["buyer@agroloop.demo", "Buyer@12345"],
  admin: ["admin@agroloop.demo", "Admin@12345"],
} as const;

async function signIn(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login$/);
}

test("public research and data pages render", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Turning residue into industrial value" })).toBeVisible();
  await signIn(page, ...accounts.hub);
  await page.goto("/research");
  await expect(page.getByRole("heading", { name: "A circular platform for residue valorization" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "From residue collection to industrial lot" })).toBeVisible();
  await expect(page.locator(".research-page > section").last()).toHaveAttribute("id", "sdgs");
  const sdgNumbers = await page.locator(".sdg-overview-number").allTextContents();
  expect(sdgNumbers).toEqual(Array.from({ length: 17 }, (_, index) => String(index + 1)));
  await page.getByRole("link", { name: "SDGs", exact: true }).click();
  const sdgHeading = page.getByRole("heading", { name: "The 17 Sustainable Development Goals" });
  await expect(sdgHeading).toBeInViewport();
  const headingTop = await sdgHeading.evaluate(element => element.getBoundingClientRect().top);
  const navBottom = await page.locator(".research-nav").evaluate(element => element.getBoundingClientRect().bottom);
  expect(headingTop).toBeGreaterThan(navBottom);
  await page.goto("/data");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: "Residue data and benchmarks" })).toBeVisible();
  await expect(page.getByLabel("Residue")).toBeVisible();
  await expect(page.getByLabel("Residue").locator("option").first()).toBeAttached();
  await expect(page.getByRole("heading", { name: "Hub economics calculator" })).toBeVisible();
  const residueSelect = page.getByLabel("Residue");
  const paddyStrawValue = await residueSelect.locator("option").filter({ hasText: "Paddy straw" }).getAttribute("value");
  expect(paddyStrawValue).not.toBeNull();
  await residueSelect.selectOption(paddyStrawValue!);
  await expect(page.getByRole("heading", { name: /Paddy straw/ })).toBeVisible();
  const riceHuskValue = await residueSelect.locator("option").filter({ hasText: "Rice husk" }).getAttribute("value");
  expect(riceHuskValue).not.toBeNull();
  await residueSelect.selectOption(riceHuskValue!);
  await expect(residueSelect).toHaveValue(riceHuskValue!);
  await expect(page.getByRole("heading", { name: /Rice husk/ })).toBeVisible();
  await page.getByLabel("Processing tonnes per day").focus();
  await page.getByLabel("Processing tonnes per day").press("End");
  await expect(page.getByTestId("bio-coal-output")).toHaveText("3,400 kg");
});

test("language switch translates pages and persists the selection", async ({ page }) => {
  await page.goto("/");
  await signIn(page, ...accounts.farmer);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Turning residue into industrial value" })).toBeVisible();
  await page.getByRole("button", { name: "Switch to Hindi" }).click();
  await expect(page.getByRole("heading", { name: "कृषि अवशेषों को औद्योगिक मूल्य में बदलना" })).toBeVisible();
  await expect(page.getByRole("link", { name: "अनुसंधान", exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");

  await page.getByRole("link", { name: "अनुसंधान", exact: true }).click();
  await expect(page.getByText("संभावित सतत विकास लक्ष्य योगदान").first()).toBeVisible();
  await expect(page.getByText("सस्ती और स्वच्छ ऊर्जा", { exact: true })).toBeVisible();
  await expect(page.getByText("सम्मानजनक कार्य और आर्थिक विकास", { exact: true })).toBeVisible();
  await expect(page.getByText("संभावित लक्ष्य संरेखण: 7.2")).toBeVisible();
  await expect(page.getByRole("link", { name: "संयुक्त राष्ट्र के आधिकारिक SDG लक्ष्य देखें" }))
    .toHaveAttribute("href", "https://sdgs.un.org/goals");

  await page.reload();
  await expect(page.getByRole("heading", { name: "अवशेषों के मूल्यवर्धन के लिए एक चक्रीय मंच" })).toBeVisible();
  await page.getByRole("link", { name: "अवशेष बेचें", exact: true }).click();
  const baleOrLooseSelect = page.locator("select").nth(1);
  await baleOrLooseSelect.selectOption("loose");
  await expect(baleOrLooseSelect).toHaveValue("loose");
  await page.getByRole("button", { name: "हिंदी में बदलें" }).click();
  await page.getByRole("link", { name: "Research", exact: true }).click();
  await expect(page.getByRole("heading", { name: "A circular platform for residue valorization" })).toBeVisible();
});

test("public lot lookup page renders", async ({ page }) => {
  await page.goto("/lot/NOT-A-REAL-LOT");
  await expect(page.getByRole("heading", { name: "Public lot lookup" })).toBeVisible();
});

test("marketplace grade filter shows published lots", async ({ page }) => {
  await signIn(page, ...accounts.buyer);
  await page.goto("/marketplace");
  await expect(page.getByRole("heading", { name: "Marketplace" })).toBeVisible();
  await expect(page.getByText("LOT-AGL-001", { exact: true }).first()).toBeVisible();
  await page.getByLabel("Grade").selectOption("A");
  await expect(page.getByText("LOT-AGL-001", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("LOT-AGL-007")).not.toBeVisible();
  await page.getByLabel("Product").selectOption("PYROLIGNEOUS_ACID");
  await expect(page.getByText("LOT-SEED-10", { exact: true })).toBeVisible();
});

test("procurement, sales and inventory routes are accessible", async ({ page }) => {
  await signIn(page, ...accounts.hub);
  await page.goto("/procurement");
  await expect(page.getByRole("heading", { name: "Farmer purchases" })).toBeVisible();
  await page.goto("/sales");
  await expect(page.getByRole("heading", { name: "Customer sales" })).toBeVisible();
  await page.goto("/inventory");
  await expect(page.getByRole("heading", { name: "Inventory and reports" })).toBeVisible();
});

test("farmer and buyer features are accessible", async ({ page }) => {
  await signIn(page, ...accounts.farmer);
  await page.goto("/farmer");
  await expect(page.getByRole("heading", { name: "Farmer residue offer" })).toBeVisible();
  await page.context().clearCookies();
  await page.goto("/buyer");
  await expect(page).toHaveURL(/\/login$/);
  await signIn(page, ...accounts.buyer);
  await page.goto("/buyer");
  await expect(page.getByRole("heading", { name: "Industrial buyer portal" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "LOT-AGL-001" }).first()).toBeVisible();
});

test("unauthenticated portal access redirects to login", async ({ page }) => {
  await page.goto("/procurement");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
});

test("all demo accounts authenticate with their seeded roles", async ({ page }) => {
  const demoUsers: Array<{ credentials: readonly [string, string]; role: string }> = [
    { credentials: accounts.hub, role: "HUB OPERATOR" },
    { credentials: accounts.farmer, role: "FARMER" },
    { credentials: accounts.buyer, role: "INDUSTRIAL BUYER" },
    { credentials: accounts.admin, role: "ADMIN" },
  ];

  for (const { credentials, role } of demoUsers) {
    await signIn(page, credentials[0], credentials[1]);
    await expect(page.locator(".role-badge")).toHaveText(role);
    await page.context().clearCookies();
  }
});

test("role-based navigation and route guards", async ({ page }) => {
  let mockRole = "FARMER";
  await page.route("**/auth/me", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ id: "browser-role-test", email: "role@agroloop.demo", role: mockRole, verified: "VERIFIED" }),
  }));
  const cases = [
    { role: "FARMER", visible: ["Research", "Materials", "Sell residue", "My purchases"], hidden: ["Marketplace", "Procurement", "Sales", "Administration"], allowedPage: "/purchases", deniedPage: "/sales" },
    { role: "INDUSTRIAL_BUYER", visible: ["Research", "Materials", "Marketplace", "Request material"], hidden: ["Sell residue", "My purchases", "Procurement", "Administration"], allowedPage: "/buyer", deniedPage: "/procurement" },
    { role: "HUB_OPERATOR", visible: ["Research", "Materials", "Marketplace", "My purchases", "Request material", "Hub", "Procurement", "Sales", "Inventory"], hidden: ["Sell residue", "Administration"], allowedPage: "/procurement", deniedPage: "/admin" },
    { role: "ADMIN", visible: ["Administration", "Procurement", "Sales", "Inventory"], hidden: [], allowedPage: "/admin", deniedPage: null },
  ];

  for (const item of cases) {
    mockRole = item.role;
    await page.goto(item.allowedPage);
    const nav = page.locator("#primary-navigation");
    for (const label of item.visible) await expect(nav.getByRole("link", { name: label, exact: true })).toBeVisible();
    for (const label of item.hidden) await expect(nav.getByRole("link", { name: label, exact: true })).toHaveCount(0);

    if (item.role === "FARMER") await expect(page.getByRole("heading", { name: "Purchase records" })).toBeVisible();
    else if (item.role === "INDUSTRIAL_BUYER") await expect(page.getByRole("heading", { name: "Industrial buyer portal" })).toBeVisible();
    else if (item.role === "HUB_OPERATOR") await expect(page.getByRole("heading", { name: "Farmer purchases" })).toBeVisible();
    else await expect(page.getByRole("heading", { name: "Administration" })).toBeVisible();

    if (item.deniedPage) {
      await page.goto(item.deniedPage);
      await expect(page).toHaveURL(/\/not-authorised$/);
      await expect(page.getByRole("heading", { name: "Not authorised" })).toBeVisible();
    }
  }
});

test("landing and login heroes are responsive and theme toggle works", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.removeItem("agroloop-theme"));
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Turning residue into industrial value" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator(".home-hero img")).toHaveJSProperty("naturalWidth", width <= 700 ? 768 : 1376);
    await expect(page.locator(".home-hero img")).toHaveJSProperty("naturalHeight", width <= 700 ? 1024 : 768);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const lightBackground = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    await page.getByRole("button", { name: "Toggle dark mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const darkBackground = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    expect(darkBackground).not.toBe(lightBackground);
    await page.getByRole("button", { name: "Toggle dark mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in" }).last()).toBeVisible();
    await expect(page.locator(".login-visual img")).toHaveJSProperty("naturalWidth", width <= 700 ? 768 : 1376);
    await expect(page.locator(".login-visual img")).toHaveJSProperty("naturalHeight", width <= 700 ? 1024 : 768);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.getByRole("button", { name: "Toggle dark mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByRole("button", { name: "Toggle dark mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  }

  await page.route("**/auth/me", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ id: "process-image-test", email: "farmer@agroloop.demo", role: "FARMER", verified: "VERIFIED" }),
  }));
  await page.goto("/research");
  const processImage = page.locator(".process-visual-card img");
  await processImage.scrollIntoViewIfNeeded();
  await expect(processImage).toHaveJSProperty("naturalWidth", 1200);
  await expect(page.locator(".process-visual-card figcaption")).toHaveText("Illustrative diagram");
});
