/**
 * Testing, etapa 9 (iteración 2): verificación independiente de las correcciones.
 *
 * - QA-001 sin falsos conflictos: tras guardar una edición, registrar un pago o cambiar el
 *   estado DESDE LA PROPIA INTERFAZ, volver a abrir «Editar» y guardar no debe mostrar el
 *   aviso de conflicto (la versión `updated_at` del formulario debe ser la actual), ni en el
 *   listado ni en el detalle.
 * - QA-004/QA-005: ninguna pantalla genera violaciones de la CSP ni errores de consola en el
 *   build de producción; `connect-src` incluye el origen de Supabase; la app no se puede
 *   incrustar en un iframe de otro origen (`frame-ancestors 'none'` / `X-Frame-Options`).
 *
 * Cada test usa su propia cuenta; los datos auxiliares se crean con el cliente del usuario.
 */
import { expect, test, type ConsoleMessage, type Page } from "@playwright/test";

import { getRenewalDate } from "@/lib/domain/billing";
import { addDays, todayInMadrid } from "@/lib/domain/dates";

import { createConfirmedAccount, loginAs } from "./helpers/auth";
import { signInClient, type UserClient } from "./helpers/categories";
import { addPayment, addSubscription, chooseSubscriptionAction, findSubscription } from "./helpers/subscriptions";

const today = todayInMadrid();
const CONFLICT_TEXT = "La suscripción ha cambiado mientras la editabas";

async function addPastMonthly(client: UserClient, name: string) {
  const startDate = addDays(today, -20);
  return addSubscription(client, {
    name,
    amountCents: 1000,
    startDate,
    nextBillingDate: getRenewalDate(startDate, "monthly", 1),
  });
}

async function stored(client: UserClient, name: string) {
  const row = await findSubscription(client, name);
  if (!row) throw new Error(`No se encontró ${name}`);
  return row;
}

/** Guarda el formulario abierto y comprueba que se cierra sin aviso de conflicto. */
async function saveWithoutConflict(page: Page): Promise<void> {
  const form = page.getByRole("dialog");
  await form.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText(CONFLICT_TEXT)).toHaveCount(0);
}

async function registerPaymentInOpenDialog(page: Page): Promise<void> {
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Registrar pago" })).toBeVisible();
  await dialog.getByRole("button", { name: "Continuar" }).click();
  await dialog.getByRole("button", { name: "Confirmar pago" }).click();
  await expect(dialog).toBeHidden();
}

test.describe("QA-001: sin falsos conflictos al editar varias veces seguidas", () => {
  test("listado: editar, reabrir y editar otra vez; registrar un pago y editar", async ({ page }) => {
    const account = await createConfirmedAccount("t-iter2-list");
    const client = await signInClient(account);
    await addPastMonthly(client, "Seguida");
    await loginAs(page, account);
    await page.goto("/subscriptions");

    await chooseSubscriptionAction(page, "Seguida", "Editar");
    await page.getByRole("dialog").getByLabel("Nombre").fill("Seguida A");
    await saveWithoutConflict(page);

    await chooseSubscriptionAction(page, "Seguida A", "Editar");
    await page.getByRole("dialog").getByLabel("Nombre").fill("Seguida B");
    await saveWithoutConflict(page);
    expect((await stored(client, "Seguida B")).name).toBe("Seguida B");

    await chooseSubscriptionAction(page, "Seguida B", "Registrar pago");
    await registerPaymentInOpenDialog(page);
    const afterPayment = await stored(client, "Seguida B");

    await chooseSubscriptionAction(page, "Seguida B", "Editar");
    await expect(page.getByRole("dialog").getByLabel("Próxima renovación")).toHaveValue(afterPayment.next_billing_date);
    await page.getByRole("dialog").getByLabel("Nombre").fill("Seguida C");
    await saveWithoutConflict(page);
    expect(await stored(client, "Seguida C")).toMatchObject({ next_billing_date: afterPayment.next_billing_date });
  });

  test("detalle: editar dos veces, registrar un pago, pausar y editar sin conflicto", async ({ page }) => {
    const account = await createConfirmedAccount("t-iter2-detail");
    const client = await signInClient(account);
    const subscription = await addPastMonthly(client, "Detalle");
    await loginAs(page, account);
    await page.goto(`/subscriptions/${subscription.id}`);

    const editButton = page.getByRole("button", { name: "Editar", exact: true });
    await editButton.click();
    await page.getByRole("dialog").getByLabel("Nombre").fill("Detalle A");
    await saveWithoutConflict(page);
    await editButton.click();
    await page.getByRole("dialog").getByLabel("Nombre").fill("Detalle B");
    await saveWithoutConflict(page);

    await page.getByRole("button", { name: "Registrar pago", exact: true }).click();
    await registerPaymentInOpenDialog(page);
    const afterPayment = await stored(client, "Detalle B");

    await editButton.click();
    await page.getByRole("dialog").getByLabel("Nombre").fill("Detalle C");
    await saveWithoutConflict(page);
    expect(await stored(client, "Detalle C")).toMatchObject({ next_billing_date: afterPayment.next_billing_date });

    await page.getByRole("button", { name: "Pausar", exact: true }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Pausar", exact: true }).click();
    await expect(page.getByRole("alertdialog")).toBeHidden();
    await editButton.click();
    await page.getByRole("dialog").getByLabel("Nombre").fill("Detalle D");
    await saveWithoutConflict(page);
    expect((await stored(client, "Detalle D")).status).toBe("paused");
  });

  test("dos pestañas: la edición de la segunda tras guardar en la primera sí avisa (conflicto real)", async ({
    browser,
  }) => {
    const account = await createConfirmedAccount("t-iter2-tabs");
    const client = await signInClient(account);
    await addPastMonthly(client, "Pestañas");
    const context = await browser.newContext();
    const first = await context.newPage();
    await loginAs(first, account);
    const second = await context.newPage();
    await second.goto("/subscriptions");
    await first.goto("/subscriptions");

    await chooseSubscriptionAction(second, "Pestañas", "Editar");
    await chooseSubscriptionAction(first, "Pestañas", "Editar");
    await first.getByRole("dialog").getByLabel("Nombre").fill("Pestañas uno");
    await saveWithoutConflict(first);

    await second.getByRole("dialog").getByLabel("Nombre").fill("Pestañas dos");
    await second.getByRole("dialog").getByRole("button", { name: "Guardar cambios" }).click();
    await expect(second.getByRole("dialog").getByRole("alert").first()).toContainText(CONFLICT_TEXT);
    expect((await stored(client, "Pestañas uno")).name).toBe("Pestañas uno");
    expect(await findSubscription(client, "Pestañas dos")).toBeFalsy();
    await context.close();
  });
});

const PUBLIC_ROUTES = ["/login", "/register", "/forgot-password"];
const PRIVATE_ROUTES = ["/dashboard", "/subscriptions", "/payments", "/categories"];

/** Registra violaciones de CSP (evento del DOM) y errores de consola de la página. */
async function watchCsp(page: Page): Promise<{ violations: string[]; consoleErrors: string[] }> {
  const violations: string[] = [];
  const consoleErrors: string[] = [];
  await page.exposeFunction("__reportCspViolation", (text: string) => violations.push(text));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      (window as unknown as { __reportCspViolation: (text: string) => void }).__reportCspViolation(
        `${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}:${event.lineNumber}`,
      );
    });
  });
  page.on("console", (message: ConsoleMessage) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  return { violations, consoleErrors };
}

test.describe("QA-004/QA-005: CSP sin violaciones y anti-iframe efectivo", () => {
  // QA-014 (iteración 2): falla en el build de producción porque la comprobación de Zod 4
  // (`Function("")`, detección de JIT) dispara «script-src eval» en todas las pantallas.
  test("ninguna pantalla pública ni privada viola la CSP ni muestra errores de consola", async ({ page }) => {
    const watched = await watchCsp(page);
    for (const route of PUBLIC_ROUTES) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
    }

    const account = await createConfirmedAccount("t-iter2-csp");
    const client = await signInClient(account);
    const subscription = await addPastMonthly(client, "CSP");
    await addPayment(client, subscription);
    await loginAs(page, account);
    for (const route of [...PRIVATE_ROUTES, `/subscriptions/${subscription.id}`]) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
    }
    // Interacciones con scripts en cliente: menú, diálogo y cambio de tema.
    await page.goto("/subscriptions");
    await chooseSubscriptionAction(page, "CSP", "Editar");
    await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    expect(watched.violations).toEqual([]);
    expect(watched.consoleErrors).toEqual([]);
  });

  test("connect-src incluye el origen de Supabase y la CSP no usa comodines", async ({ request }) => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    test.skip(!supabaseUrl, "sin URL de Supabase en el entorno de pruebas");
    const response = await request.get("/login");
    const csp = response.headers()["content-security-policy"] ?? "";
    const connect = csp
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith("connect-src"));
    expect(connect).toContain(new URL(supabaseUrl ?? "").origin);
    expect(csp).not.toMatch(/(^|\s)\*(\s|;|$)/);
    expect(csp).not.toContain("'unsafe-eval'");
  });

  test("otra web no puede incrustar la app en un iframe", async ({ page, baseURL }) => {
    const target = `${baseURL}/login`;
    await page.route("http://otro-origen.test/", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><title>x</title><iframe id="victim" src="${target}" width="800" height="600"></iframe>`,
      }),
    );
    await page.goto("http://otro-origen.test/");
    // page.goto espera al evento load, que incluye el del iframe (cargado o bloqueado).
    const child = page.frames().find((f) => f !== page.mainFrame());
    expect(child).toBeDefined();
    // El documento de la app nunca llega a mostrarse dentro del iframe.
    expect(child?.url()).not.toBe(target);
    await expect(page.frameLocator("#victim").locator("form")).toHaveCount(0);

    // Control positivo: la misma URL, abierta directamente, sí muestra el formulario.
    await page.goto(target);
    await expect(page.locator("form")).toHaveCount(1);
  });
});
