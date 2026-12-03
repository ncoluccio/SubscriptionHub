/**
 * Comprobación del modo dev (issue #9): ninguna ruta debe producir errores ni insights de
 * Next.js en `next dev` (p. ej. «Instant»: datos sin caché fuera de `<Suspense>` en una
 * ruta no marcada como bloqueante), con y sin sesión, en navegación directa y en
 * navegación cliente desde la barra lateral.
 *
 * Aquí se vigila la consola del navegador (cada test falla si recibe un `console.error`, un
 * error no capturado o un insight); el log del servidor lo revisa el teardown
 * (tests/dev/global-teardown.ts). No repite los E2E funcionales: solo recorre las rutas.
 */
import { expect, test as base, type Page } from "@playwright/test";

import { createConfirmedAccount, loginAs } from "../e2e/helpers/auth";
import { signInClient } from "../e2e/helpers/categories";
import { addSubscription } from "../e2e/helpers/subscriptions";

import { isBrowserConsoleIssue } from "./helpers/dev-log";

const PRIVATE_PAGES = [
  { path: "/dashboard", heading: "Dashboard", link: "Dashboard" },
  { path: "/subscriptions", heading: "Suscripciones", link: "Suscripciones" },
  { path: "/categories", heading: "Categorías", link: "Categorías" },
  { path: "/payments", heading: "Historial de pagos", link: "Historial de pagos" },
] as const;

/** Primera línea de un mensaje (sin la pila), para que el informe sea legible. */
function firstLine(text: string): string {
  return text.split(/\r?\n/, 1)[0] ?? "";
}

/** Silencio exigido (sin mensajes de consola ni peticiones) para dar una ruta por asentada. */
const QUIET_MS = 1_500;

interface ConsoleWatch {
  issues: string[];
  /** Espera a que la página quede en silencio (sondeo con plazo máximo, sin esperas fijas). */
  settle: () => Promise<void>;
}

const test = base.extend<{ consoleWatch: ConsoleWatch }>({
  // `provide` es el `use` de los fixtures de Playwright (otro nombre para que la regla de
  // hooks de React no lo confunda con `use()`).
  consoleWatch: async ({ page }, provide) => {
    const issues: string[] = [];
    let lastActivity = Date.now();
    const touch = () => {
      lastActivity = Date.now();
    };
    page.on("console", (message) => {
      touch();
      if (isBrowserConsoleIssue(message.type(), message.text())) {
        issues.push(`[${page.url()}] console.${message.type()}: ${firstLine(message.text())}`);
      }
    });
    page.on("pageerror", (error) => {
      touch();
      issues.push(`[${page.url()}] error no capturado: ${firstLine(error.message)}`);
    });
    page.on("request", touch);
    page.on("requestfinished", touch);

    const settle = async () => {
      touch();
      await expect
        .poll(() => Date.now() - lastActivity, { timeout: 30_000, intervals: [250] })
        .toBeGreaterThanOrEqual(QUIET_MS);
    };

    await provide({ issues, settle });

    // Tras el test, ningún problema en la consola del navegador.
    await settle();
    expect(issues, "la consola del navegador no debe registrar errores ni insights de Next.js").toEqual([]);
  },
});

async function expectHeading(page: Page, name: string): Promise<void> {
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test.describe("Modo dev: rutas sin errores ni insights de Next.js", () => {
  test("sin sesión: rutas públicas y redirección de las privadas a /login", async ({ page, consoleWatch }) => {
    const publicPages = [
      { path: "/login", heading: "Iniciar sesión" },
      { path: "/register", heading: "Crear cuenta" },
      { path: "/forgot-password", heading: "Recuperar contraseña" },
      { path: "/reset-password", heading: "Elige una nueva contraseña" },
    ];
    for (const { path, heading } of publicPages) {
      await page.goto(path);
      await expectHeading(page, heading);
      await consoleWatch.settle();
    }

    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
    await consoleWatch.settle();

    for (const { path } of PRIVATE_PAGES) {
      await page.goto(path);
      // `next` se conserva salvo para el destino por defecto (/dashboard).
      const next = path === "/dashboard" ? null : path;
      await expect(page).toHaveURL((url) => url.pathname === "/login" && url.searchParams.get("next") === next);
      await consoleWatch.settle();
    }

    // Navegación cliente entre pantallas públicas.
    await page.goto("/login");
    await page.getByRole("link", { name: "Regístrate" }).click();
    await expect(page).toHaveURL(/\/register$/);
    await expectHeading(page, "Crear cuenta");
    await consoleWatch.settle();
  });

  test("con sesión: navegación directa y cliente entre las rutas privadas", async ({ page, consoleWatch }) => {
    const account = await createConfirmedAccount("dev-routes");

    // Login (Server Action + redirección a /dashboard).
    await loginAs(page, account);
    await consoleWatch.settle();

    // Navegación cliente desde la barra lateral, en ambos sentidos.
    const sidebar = page.getByRole("navigation", { name: "Navegación principal" });
    for (const { path, heading, link } of [...PRIVATE_PAGES.slice(1), ...PRIVATE_PAGES.slice(0, -1).reverse()]) {
      await sidebar.getByRole("link", { name: link }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expectHeading(page, heading);
      await consoleWatch.settle();
    }

    // Navegación directa (carga completa) a cada ruta privada.
    for (const { path, heading } of PRIVATE_PAGES) {
      await page.goto(path);
      await expectHeading(page, heading);
      await consoleWatch.settle();
    }

    // Rutas que dependen de la sesión: `/` y las de invitado redirigen al dashboard;
    // /reset-password con sesión muestra el formulario.
    for (const path of ["/", "/login", "/register"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/dashboard$/);
      await expectHeading(page, "Dashboard");
      await consoleWatch.settle();
    }
    await page.goto("/reset-password");
    await expect(page.getByLabel("Nueva contraseña", { exact: true }).filter({ visible: true })).toBeVisible();
    await consoleWatch.settle();

    // Cierre de sesión (Route Handler + redirección a /login).
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Cerrar sesión" }).first().click();
    await expect(page).toHaveURL(/\/login\?notice=signed-out$/);
    await consoleWatch.settle();
  });

  test("con sesión: categorías con búsqueda en la URL, diálogos y Server Actions (etapa 4)", async ({
    page,
    consoleWatch,
  }) => {
    const account = await createConfirmedAccount("dev-categories");
    await loginAs(page, account);

    // Carga directa con `?q=` (searchParams en una ruta bloqueante) y búsqueda en el cliente.
    await page.goto("/categories?q=soft");
    await expectHeading(page, "Categorías");
    const search = page.getByRole("searchbox", { name: "Buscar categorías por nombre" });
    await expect(search).toHaveValue("soft");
    await search.fill("");
    await expect(page).toHaveURL(/\/categories$/);
    await consoleWatch.settle();

    // Crear (diálogo + Server Action + revalidación de la ruta).
    await page.getByRole("button", { name: "Nueva categoría" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nombre").fill("Dev check");
    await dialog.getByRole("radio", { name: "Personalizado" }).check();
    await dialog.getByLabel("Código hexadecimal").fill("#0f766e");
    await dialog.getByRole("button", { name: "Crear categoría" }).click();
    await expect(dialog).toBeHidden();
    const list = page.getByRole("main").getByRole("list", { name: "Categorías" });
    await expect(list.getByText("Dev check", { exact: true })).toBeVisible();
    await consoleWatch.settle();

    // Editar desde el menú de acciones.
    await page.getByRole("button", { name: "Acciones de Dev check" }).click();
    await page.getByRole("menuitem", { name: "Editar" }).click();
    await page.getByRole("dialog").getByLabel("Nombre").fill("Dev check 2");
    await page.getByRole("dialog").getByRole("button", { name: "Guardar cambios" }).click();
    await expect(list.getByText("Dev check 2", { exact: true })).toBeVisible();
    await consoleWatch.settle();

    // Eliminar con confirmación.
    await page.getByRole("button", { name: "Acciones de Dev check 2" }).click();
    await page.getByRole("menuitem", { name: "Eliminar" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Eliminar" }).click();
    await expect(list.getByText("Dev check 2", { exact: true })).toHaveCount(0);
    await consoleWatch.settle();
  });

  test("con sesión: suscripciones con filtros en la URL, diálogos, Server Actions y detalle (etapa 5)", async ({
    page,
    consoleWatch,
  }) => {
    const account = await createConfirmedAccount("dev-subscriptions");
    await loginAs(page, account);

    // Carga directa con orden y un estado no válido (se ignora) en la URL (searchParams en una ruta bloqueante).
    await page.goto("/subscriptions?status=all&sort=name-asc");
    await expectHeading(page, "Suscripciones");
    await consoleWatch.settle();

    // Crear (diálogo + Server Action + revalidación de la ruta).
    await page.getByRole("button", { name: "Nueva suscripción" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nombre").fill("Dev sub");
    await dialog.getByLabel("Importe (€)").fill("4,99");
    await dialog.getByLabel("Periodicidad").selectOption({ label: "Trimestral" });
    await dialog.getByLabel("Categoría").selectOption({ label: "Sin categoría" });
    await dialog.getByRole("button", { name: "Crear suscripción" }).click();
    await expect(dialog).toBeHidden();
    const list = page.getByRole("main").getByRole("list", { name: "Suscripciones" });
    await expect(list.getByRole("heading", { name: "Dev sub" })).toBeVisible();
    await consoleWatch.settle();

    // Búsqueda y filtros en el cliente (URL sincronizada).
    await page.getByRole("searchbox", { name: "Buscar suscripciones por nombre" }).fill("dev");
    await page.getByRole("main").getByLabel("Periodicidad").selectOption({ label: "Trimestral" });
    await expect(page).toHaveURL(/q=dev/);
    await consoleWatch.settle();

    // Editar y pausar desde el menú de acciones.
    await page.getByRole("button", { name: "Acciones de Dev sub" }).click();
    await page.getByRole("menuitem", { name: "Editar" }).click();
    await page.getByRole("dialog").getByLabel("Importe (€)").fill("5,99");
    await page.getByRole("dialog").getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.getByRole("button", { name: "Acciones de Dev sub" }).click();
    await page.getByRole("menuitem", { name: "Pausar" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Pausar" }).click();
    await expect(page.getByRole("alertdialog")).toBeHidden();
    await consoleWatch.settle();

    // Detalle (navegación cliente y carga directa), reactivar y volver al listado.
    await list.getByRole("link", { name: "Dev sub" }).click();
    await expectHeading(page, "Dev sub");
    await consoleWatch.settle();
    await page.reload();
    await expectHeading(page, "Dev sub");
    await page.getByRole("main").getByRole("button", { name: "Reactivar" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Reactivar" }).click();
    await expect(page.getByRole("alertdialog")).toBeHidden();
    await consoleWatch.settle();
    await page.getByRole("link", { name: "Volver a suscripciones" }).click();
    await expectHeading(page, "Suscripciones");
    await consoleWatch.settle();

    // Eliminar con confirmación.
    await page.getByRole("button", { name: "Acciones de Dev sub" }).click();
    await page.getByRole("menuitem", { name: "Eliminar" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Eliminar" }).click();
    await expect(page.getByRole("main").getByRole("heading", { name: "Dev sub" })).toHaveCount(0);
    await consoleWatch.settle();
  });

  test("con sesión: historial de pagos con filtros en la URL, registro y detalle del pago (etapa 6)", async ({
    page,
    consoleWatch,
  }) => {
    const account = await createConfirmedAccount("dev-payments");
    const client = await signInClient(account);
    await addSubscription(client, { name: "Dev pago", amountCents: 799 });
    await loginAs(page, account);

    // Carga directa con filtros y orden en la URL (searchParams en una ruta bloqueante;
    // `month=13` no es válido y se ignora).
    await page.goto("/payments?q=dev&category=none&sort=amount-asc&month=13");
    await expectHeading(page, "Historial de pagos");
    await consoleWatch.settle();

    // Registrar (diálogo de dos pasos + Server Action + revalidación de la ruta).
    await page.getByRole("main").getByRole("button", { name: "Registrar pago" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Continuar" }).click();
    await dialog.getByRole("button", { name: "Confirmar pago" }).click();
    await expect(dialog).toBeHidden();
    const list = page.getByRole("main").getByRole("list", { name: "Pagos", exact: true });
    await expect(list.getByRole("heading", { name: "Dev pago" })).toBeVisible();
    await consoleWatch.settle();

    // Orden en el cliente (URL sincronizada).
    await page.getByRole("main").getByLabel("Ordenar por").selectOption({ label: "Suscripción (A-Z)" });
    await expect(page).toHaveURL(/sort=name-asc/);
    await consoleWatch.settle();

    // Detalle del pago (navegación cliente y carga directa) y vuelta al historial.
    await list.getByRole("link", { name: /^Ver detalle del pago de Dev pago/ }).click();
    await expectHeading(page, "Pago de Dev pago");
    await consoleWatch.settle();
    await page.reload();
    await expectHeading(page, "Pago de Dev pago");
    await consoleWatch.settle();
    await page.getByRole("link", { name: "Volver al historial de pagos" }).click();
    await expectHeading(page, "Historial de pagos");
    await consoleWatch.settle();

    // Historial de la suscripción desde su menú («Ver historial») y registro desde el detalle.
    await page.goto("/subscriptions");
    await page.getByRole("button", { name: "Acciones de Dev pago" }).click();
    await page.getByRole("menuitem", { name: "Ver historial" }).click();
    await expectHeading(page, "Dev pago");
    const history = page.getByRole("main").getByRole("list", { name: "Pagos de Dev pago" });
    await expect(history).toBeVisible();
    await consoleWatch.settle();
    await page.getByRole("main").getByRole("button", { name: "Registrar pago" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Continuar" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Confirmar pago" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(history.getByRole("listitem")).toHaveCount(2);
    await consoleWatch.settle();
  });
});
