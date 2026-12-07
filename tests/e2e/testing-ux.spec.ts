/**
 * Regresiones y casos límite de Testing para la etapa 8 (experiencia de usuario), que
 * complementan `ux.spec.ts` de Develop:
 * - Tema sin parpadeo: la clase `dark` ya está en `<html>` cuando el navegador analiza el
 *   contenido (antes de pintar y de hidratar), con la preferencia guardada.
 * - Notificaciones y gráficos siguen el tema (fondo del toast y color de las barras de
 *   Recharts resueltos desde los tokens).
 * - axe-core (WCAG 2.x A/AA) en pantallas que `ux.spec.ts` no recorre: detalle de
 *   suscripción y de pago, dashboard con vencidas y próximas (insignias y chips), 404,
 *   cambio de contraseña, confirmación de eliminar, error de conflicto y toast visible.
 * - Errores en el diálogo con `role="alert"` y sin toast (conflicto de pago).
 * - Objetivos táctiles ≥ 24 × 24 px (WCAG 2.5.8) a 375 px y menú móvil con el foco atrapado.
 * - Metadata sin datos personales ni financieros en páginas privadas.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { todayInMadrid } from "@/lib/domain/dates";

import { createConfirmedAccount, loginAs, type E2EAccount } from "./helpers/auth";
import { findCategory, signInClient } from "./helpers/categories";
import { addSubscriptionDue } from "./helpers/dashboard";
import { addPayment, addSubscription } from "./helpers/subscriptions";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoAxeViolations(page: Page, where: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = results.violations.map(
    (violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`,
  );
  expect(summary, where).toEqual([]);
}

function notifications(page: Page) {
  return page.getByRole("region", { name: /Notificaciones/ });
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Guarda la preferencia de tema antes de cargar cualquier página (como haría el selector). */
async function storeTheme(page: Page, theme: "light" | "dark"): Promise<void> {
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
}

test.describe("Testing etapa 8: tema sin parpadeo y elementos que siguen al tema", () => {
  let account: E2EAccount;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("tux-theme");
    const client = await signInClient(account);
    const subscription = await addSubscription(client, { name: "Barra", amountCents: 1500 });
    await addPayment(client, subscription); // pago de hoy: barra del mes en curso
  });

  test("con Oscuro guardado, `<html>` ya tiene la clase cuando se analiza `<main>` (antes de hidratar)", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await storeTheme(page, "dark");
    // Registra la clase de <html> en el instante en que el analizador inserta el primer <main>.
    await page.addInitScript(() => {
      const record = window as unknown as { __classAtMain?: string };
      const observer = new MutationObserver(() => {
        if (record.__classAtMain === undefined && document.querySelector("main")) {
          record.__classAtMain = document.documentElement.className;
          observer.disconnect();
        }
      });
      observer.observe(document, { childList: true, subtree: true });
    });

    for (const path of ["/login", "/dashboard"]) {
      if (path === "/dashboard") await loginAs(page, account);
      else await page.goto(path);
      const classAtMain = await page.evaluate(
        () => (window as unknown as { __classAtMain?: string }).__classAtMain ?? "",
      );
      expect(classAtMain.split(/\s+/), path).toContain("dark");
    }
  });

  test("el toast y las barras de la evolución usan los colores del tema activo", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));

    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await loginAs(page, account);

    const currentBar = page.locator(".recharts-bar-rectangle path").first();
    const barFill = () => currentBar.evaluate((element) => getComputedStyle(element).fill);
    await expect(currentBar).toBeAttached();
    // Claro: --chart-highlight #312e81.
    await expect.poll(barFill).toBe("rgb(49, 46, 129)");

    await page.getByRole("button", { name: "Cambiar tema" }).click();
    await page.getByRole("menuitemradio", { name: "Oscuro" }).click();
    // Oscuro: --chart-highlight #c7d2fe.
    await expect.poll(barFill).toBe("rgb(199, 210, 254)");

    // Toast de éxito tras una operación real, con la superficie del tema oscuro (--popover #1a2438).
    await page.goto("/categories");
    await page.getByRole("button", { name: "Nueva categoría" }).click();
    await page.getByRole("dialog").getByLabel("Nombre").fill("Tema oscuro");
    await page.getByRole("dialog").getByRole("button", { name: "Crear categoría" }).click();
    const toast = notifications(page).locator("[data-sonner-toast]").filter({ hasText: "Tema oscuro" });
    await expect(toast).toBeVisible();
    await expect
      .poll(() => toast.evaluate((element) => getComputedStyle(element).backgroundColor))
      .toBe("rgb(26, 36, 56)");
    await expectNoAxeViolations(page, "toast en tema oscuro");

    expect(errors).toEqual([]);
  });
});

test.describe("Testing etapa 8: accesibilidad de pantallas y estados no cubiertos", () => {
  let account: E2EAccount;
  let subscriptionId: string;
  let paymentId: string;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("tux-axe");
    const client = await signInClient(account);
    const today = todayInMadrid();
    const music = await findCategory(client, "Música");
    const paid = await addSubscription(client, { name: "Spotify Premium", amountCents: 1199, categoryId: music?.id });
    subscriptionId = paid.id;
    ({ paymentId } = await addPayment(client, paid, { notes: "Observación de prueba" }));
    // Vencida (insignia «Vencida», botón «Registrar pago»), hoy y próxima (insignias de renovación).
    await addSubscriptionDue(client, { name: "Vencida", amountCents: 500, nextBillingDate: addDays(today, -10) });
    await addSubscriptionDue(client, { name: "Hoy", amountCents: 600, nextBillingDate: today });
    await addSubscriptionDue(client, { name: "Pronto", amountCents: 700, nextBillingDate: addDays(today, 3) });
    await addSubscription(client, { name: "Pausada", status: "paused" });
    await addSubscription(client, { name: "Cancelada", status: "cancelled" });
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`detalle, dashboard con datos, 404 y diálogos sin infracciones (${colorScheme === "light" ? "claro" : "oscuro"})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });

      await page.goto("/reset-password");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoAxeViolations(page, "/reset-password");

      const notFound = await page.goto("/no-existe-testing");
      expect(notFound?.status()).toBe(404);
      await expectNoAxeViolations(page, "404 sin sesión");

      await loginAs(page, account);
      await expect(page.getByRole("heading", { name: "Renovaciones vencidas" })).toBeVisible();
      await expectNoAxeViolations(page, "/dashboard con vencidas y próximas");

      await page.goto("/subscriptions");
      await expect(page.getByText("Vencida", { exact: true }).first()).toBeVisible();
      await expectNoAxeViolations(page, "/subscriptions con insignias de estado y renovación");

      await page.goto(`/subscriptions/${subscriptionId}`);
      await expect(page.getByRole("heading", { level: 1, name: "Spotify Premium" })).toBeVisible();
      await expectNoAxeViolations(page, "detalle de suscripción");

      // Confirmación destructiva (alertdialog) abierta.
      await page.getByRole("main").getByRole("button", { name: "Eliminar" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await expectNoAxeViolations(page, "confirmación de eliminar");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("alertdialog")).toBeHidden();

      await page.goto(`/payments/${paymentId}`);
      await expect(page.getByRole("heading", { level: 1, name: "Pago de Spotify Premium" })).toBeVisible();
      await expectNoAxeViolations(page, "detalle de pago");

      await page.goto("/no-existe-testing");
      await expect(page.getByRole("heading", { level: 1, name: /404/ })).toBeVisible();
      await expectNoAxeViolations(page, "404 con sesión");
    });
  }

  test("metadata de las páginas privadas sin email ni importes", async ({ page }) => {
    await loginAs(page, account);
    for (const path of ["/dashboard", `/subscriptions/${subscriptionId}`, `/payments/${paymentId}`]) {
      await page.goto(path);
      const head = await page.evaluate(() =>
        [
          document.title,
          ...Array.from(document.head.querySelectorAll("meta")).map((meta) => meta.getAttribute("content") ?? ""),
        ].join("\n"),
      );
      expect(head, path).not.toContain(account.email);
      expect(head, path).not.toMatch(/\d+,\d{2}\s?€/);
    }
  });
});

test.describe("Testing etapa 8: errores, objetivos táctiles y menú móvil", () => {
  let account: E2EAccount;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("tux-errors");
    const client = await signInClient(account);
    await addSubscriptionDue(client, {
      name: "Carrera",
      amountCents: 700,
      nextBillingDate: addDays(todayInMadrid(), -5),
    });
    await addSubscription(client, { name: "Netflix", amountCents: 1399 });
  });

  test("conflicto de pago: error en el diálogo con role=alert, sin toast y sin pago duplicado", async ({ page }) => {
    const client = await signInClient(account);
    await loginAs(page, account);
    await page.goto("/subscriptions");
    await page.getByRole("button", { name: "Acciones de Carrera", exact: true }).click();
    await page.getByRole("menuitem", { name: "Registrar pago" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Continuar" }).click();

    const { data: subscription } = await client.from("subscriptions").select().eq("name", "Carrera").single();
    expect(subscription).not.toBeNull();
    if (subscription) await addPayment(client, subscription);
    await dialog.getByRole("button", { name: "Confirmar pago" }).click();

    await expect(dialog.getByRole("alert")).toContainText("ya se registró");
    await expect(notifications(page).locator("[data-sonner-toast]")).toHaveCount(0);
    await expectNoAxeViolations(page, "diálogo con error de conflicto");
  });

  test("375 px: botones de la cabecera y del contenido con objetivo táctil ≥ 24 × 24 px", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await loginAs(page, account);
    for (const path of ["/dashboard", "/subscriptions", "/categories", "/payments"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const small = await page.evaluate(() =>
        Array.from(document.querySelectorAll("header button, main button, main select, main input"))
          .filter((element) => {
            const box = element.getBoundingClientRect();
            return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== "hidden";
          })
          .filter((element) => !element.closest(".sr-only"))
          .map((element) => {
            const box = element.getBoundingClientRect();
            return { label: element.getAttribute("aria-label") ?? element.textContent?.trim(), box };
          })
          .filter(({ box }) => box.width < 24 || box.height < 24)
          .map(({ label, box }) => `${label} (${Math.round(box.width)}×${Math.round(box.height)})`),
      );
      expect(small, path).toEqual([]);
    }
  });

  test("320 px: el menú móvil cabe en la pantalla y Tab no saca el foco del panel", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await loginAs(page, account);
    await page.getByRole("button", { name: "Abrir menú de navegación" }).click();
    const panel = page.getByRole("dialog");
    await expect(panel).toBeVisible();
    // Al terminar la animación de entrada, el panel queda entero dentro de la pantalla.
    await expect
      .poll(async () => {
        const box = await panel.boundingBox();
        return box !== null && Math.round(box.x) === 0 && box.x + box.width <= 320;
      })
      .toBe(true);

    // Regresión H4 etapa 8: el foco no sale del panel ni un instante (sin pasar por los
    // guardias de foco de Base UI): se comprueba justo después de cada tecla, sin esperas.
    const focusInPanel = () => panel.evaluate((element) => element.contains(document.activeElement));
    for (let index = 0; index < 12; index += 1) {
      await page.keyboard.press("Tab");
      expect(await focusInPanel(), `Tab n.º ${index + 1}`).toBe(true);
    }
    for (let index = 0; index < 12; index += 1) {
      await page.keyboard.press("Shift+Tab");
      expect(await focusInPanel(), `Mayús+Tab n.º ${index + 1}`).toBe(true);
    }
  });
});

// Regresión H1 etapa 8: un fallo de red (o una respuesta 500) al llamar a la Server Action de
// un diálogo no debe sustituir la página por el error global ni perder lo escrito; se espera
// el mensaje genérico en línea (`role="alert"`), el diálogo abierto, ningún toast de éxito y
// que el reintento funcione al volver la red (REQUIREMENTS etapa 8 §14–§15).
const GENERIC_ERROR = "No se pudo completar la operación. Inténtalo nuevamente.";

type Failure = "network" | "server-500";

/** Hace fallar las llamadas a Server Actions (POST con cabecera `next-action`); devuelve cómo deshacerlo. */
async function breakServerActions(page: Page, failure: Failure = "network"): Promise<() => Promise<void>> {
  const pattern = "**/*";
  await page.route(pattern, async (route) => {
    const request = route.request();
    if (request.method() !== "POST" || !request.headers()["next-action"]) return route.continue();
    if (failure === "network") return route.abort("internetdisconnected");
    return route.fulfill({ status: 500, contentType: "text/plain", body: "Internal Server Error" });
  });
  return () => page.unroute(pattern);
}

/** Tras el fallo: mensaje genérico en el propio diálogo, diálogo abierto, sin error global ni toasts. */
async function expectRecoverableError(page: Page, dialogRole: "dialog" | "alertdialog"): Promise<void> {
  const dialog = page.getByRole(dialogRole);
  await expect(dialog.getByRole("alert").filter({ hasText: GENERIC_ERROR })).toBeVisible();
  await expect(dialog).toBeVisible();
  await expect(page.getByRole("heading", { name: "Algo no ha ido bien", includeHidden: true })).toHaveCount(0);
  await expect(notifications(page).locator("[data-sonner-toast]")).toHaveCount(0);
}

test.describe("Testing etapa 8: error recuperable en las Server Actions de los diálogos", () => {
  let account: E2EAccount;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("tux-network");
    const client = await signInClient(account);
    await addSubscriptionDue(client, {
      name: "Pagable",
      amountCents: 900,
      nextBillingDate: addDays(todayInMadrid(), -3),
    });
    await addSubscription(client, { name: "Pausable", amountCents: 500 });
    await addSubscription(client, { name: "Borrable", amountCents: 400 });
    await addSubscription(client, { name: "Editable", amountCents: 300 });
  });

  test("crear una categoría sin red: lo escrito se conserva, la página no cambia y el reintento funciona", async ({
    page,
  }) => {
    await loginAs(page, account);
    await page.goto("/categories");
    await page.getByRole("button", { name: "Nueva categoría" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nombre").fill("Sin red");

    const restore = await breakServerActions(page);
    await dialog.getByRole("button", { name: "Crear categoría" }).click();
    await expectRecoverableError(page, "dialog");
    await expect(dialog.getByLabel("Nombre")).toHaveValue("Sin red");
    // La página sigue siendo «Categorías»: con el diálogo modal abierto, Base UI oculta el resto
    // a la accesibilidad (`aria-hidden`), así que el h1 se busca incluyendo lo oculto y se
    // comprueba que el motivo es ese y no que haya desaparecido.
    const heading = page.getByRole("heading", { level: 1, name: "Categorías", includeHidden: true });
    await expect(heading).toBeVisible();
    expect(await heading.evaluate((element) => element.closest('[aria-hidden="true"], [inert]') !== null)).toBe(true);

    await restore();
    await dialog.getByRole("button", { name: "Crear categoría" }).click();
    await expect(notifications(page).getByText("Categoría «Sin red» creada.")).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { level: 1, name: "Categorías" })).toBeVisible();
  });

  test("eliminar una categoría sin red: error en la confirmación y reintento", async ({ page }) => {
    const client = await signInClient(account);
    await client.from("categories").insert({ name: "Borrar sin red", color: "#3b82f6" });
    await loginAs(page, account);
    await page.goto("/categories");
    await page.getByRole("button", { name: "Acciones de Borrar sin red" }).click();
    await page.getByRole("menuitem", { name: "Eliminar" }).click();

    const restore = await breakServerActions(page);
    await page.getByRole("alertdialog").getByRole("button", { name: "Eliminar" }).click();
    await expectRecoverableError(page, "alertdialog");
    expect(await findCategory(client, "Borrar sin red")).not.toBeNull();

    await restore();
    await page.getByRole("alertdialog").getByRole("button", { name: "Eliminar" }).click();
    await expect(notifications(page).getByText("Categoría «Borrar sin red» eliminada.")).toBeVisible();
    expect(await findCategory(client, "Borrar sin red")).toBeNull();
  });

  test("editar una suscripción sin red: valores conservados y reintento", async ({ page }) => {
    await loginAs(page, account);
    await page.goto("/subscriptions");
    await page.getByRole("button", { name: "Acciones de Editable", exact: true }).click();
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nombre", { exact: true }).fill("Editada sin red");

    const restore = await breakServerActions(page);
    await dialog.getByRole("button", { name: "Guardar cambios" }).click();
    await expectRecoverableError(page, "dialog");
    await expect(dialog.getByLabel("Nombre", { exact: true })).toHaveValue("Editada sin red");

    await restore();
    await dialog.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(notifications(page).getByText("Suscripción «Editada sin red» actualizada.")).toBeVisible();
  });

  test("pausar sin red y con un 500 del servidor: error en el diálogo, estado intacto y reintento", async ({
    page,
  }) => {
    const client = await signInClient(account);
    await loginAs(page, account);
    await page.goto("/subscriptions");
    await page.getByRole("button", { name: "Acciones de Pausable", exact: true }).click();
    await page.getByRole("menuitem", { name: "Pausar", exact: true }).click();
    const dialog = page.getByRole("alertdialog");

    for (const failure of ["network", "server-500"] as const) {
      const restore = await breakServerActions(page, failure);
      await dialog.getByRole("button", { name: "Pausar" }).click();
      await expectRecoverableError(page, "alertdialog");
      await restore();
    }
    const { data: before } = await client.from("subscriptions").select("status").eq("name", "Pausable").single();
    expect(before?.status).toBe("active");

    await dialog.getByRole("button", { name: "Pausar" }).click();
    await expect(dialog).toBeHidden();
    const { data: after } = await client.from("subscriptions").select("status").eq("name", "Pausable").single();
    expect(after?.status).toBe("paused");
  });

  test("eliminar una suscripción sin red: sigue existiendo y el reintento la elimina", async ({ page }) => {
    const client = await signInClient(account);
    await loginAs(page, account);
    await page.goto("/subscriptions");
    await page.getByRole("button", { name: "Acciones de Borrable", exact: true }).click();
    await page.getByRole("menuitem", { name: "Eliminar", exact: true }).click();

    const restore = await breakServerActions(page);
    await page.getByRole("alertdialog").getByRole("button", { name: "Eliminar" }).click();
    await expectRecoverableError(page, "alertdialog");
    const { data: still } = await client.from("subscriptions").select("id").eq("name", "Borrable");
    expect(still).toHaveLength(1);

    await restore();
    await page.getByRole("alertdialog").getByRole("button", { name: "Eliminar" }).click();
    await expect(notifications(page).getByText("Suscripción «Borrable» eliminada.")).toBeVisible();
    const { data: gone } = await client.from("subscriptions").select("id").eq("name", "Borrable");
    expect(gone).toHaveLength(0);
  });

  test("registrar un pago sin red: ningún pago, error en el diálogo y reintento con un solo pago", async ({ page }) => {
    const client = await signInClient(account);
    const { data: subscription } = await client.from("subscriptions").select("id").eq("name", "Pagable").single();
    await loginAs(page, account);
    await page.goto("/subscriptions");
    await page.getByRole("button", { name: "Acciones de Pagable", exact: true }).click();
    await page.getByRole("menuitem", { name: "Registrar pago", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Continuar" }).click();

    const restore = await breakServerActions(page);
    await dialog.getByRole("button", { name: "Confirmar pago" }).click();
    await expectRecoverableError(page, "dialog");
    const { data: none } = await client
      .from("payments")
      .select("id")
      .eq("subscription_id", subscription?.id ?? "");
    expect(none).toHaveLength(0);

    await restore();
    await dialog.getByRole("button", { name: "Confirmar pago" }).click();
    await expect(notifications(page).getByText(/Pago de «Pagable» registrado/)).toBeVisible();
    const { data: one } = await client
      .from("payments")
      .select("id")
      .eq("subscription_id", subscription?.id ?? "");
    expect(one).toHaveLength(1);
  });
});
