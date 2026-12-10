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

import { getRenewalDate } from "@/lib/domain/billing";
import { addDays, todayInMadrid } from "@/lib/domain/dates";

import { createConfirmedAccount, loginAs } from "../e2e/helpers/auth";
import { signInClient } from "../e2e/helpers/categories";
import { addPayment, addSubscription } from "../e2e/helpers/subscriptions";

import {
  EXPECTED_BROWSER_CONSOLE_ERRORS,
  isBrowserConsoleIssue,
  notFoundDocumentError,
  type ExpectedConsoleError,
} from "./helpers/dev-log";

/** Router público de Next (`window.next.router`), para provocar una navegación cliente a una ruta sin enlace. */
declare global {
  interface Window {
    next?: { router?: { push: (href: string) => void } };
  }
}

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
  /**
   * Admite, solo en este test y solo para esa URL exacta, el 404 del documento de una página
   * «no encontrado» que se visita a propósito (issue #23; `notFoundDocumentError`). Fuera de
   * eso, ningún 404 se excusa.
   */
  expectNotFoundDocument: (path: string) => void;
}

const test = base.extend<{ consoleWatch: ConsoleWatch }>({
  // `provide` es el `use` de los fixtures de Playwright (otro nombre para que la regla de
  // hooks de React no lo confunda con `use()`).
  consoleWatch: async ({ page, baseURL }, provide) => {
    const issues: string[] = [];
    const expected: ExpectedConsoleError[] = [...EXPECTED_BROWSER_CONSOLE_ERRORS];
    let lastActivity = Date.now();
    const touch = () => {
      lastActivity = Date.now();
    };
    page.on("console", (message) => {
      touch();
      // La URL de origen del mensaje acota las excepciones de la lista cerrada (issue #23).
      if (isBrowserConsoleIssue(message.type(), message.text(), message.location().url, expected)) {
        issues.push(
          `[${page.url()}] console.${message.type()}: ${firstLine(message.text())} <${message.location().url}>`,
        );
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

    const expectNotFoundDocument = (path: string) => {
      if (!baseURL) throw new Error("baseURL no configurada");
      expected.push(notFoundDocumentError(new URL(path, baseURL).href));
    };

    await provide({ issues, settle, expectNotFoundDocument });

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

  // Testing etapa 12 (iteración 1): la sesión demo (anónima) pasa por la Server Action
  // `startDemo` con redirección, el layout privado con el aviso de modo demo y el cierre de
  // sesión con `next=register`; nada de eso lo recorría el modo dev.
  test("sesión demo: «Probar demo», rutas privadas con el aviso y «Crear una cuenta» (etapa 12)", async ({
    page,
    consoleWatch,
  }) => {
    await page.goto("/login");
    await expectHeading(page, "Iniciar sesión");
    await consoleWatch.settle();

    await page.getByRole("button", { name: "Probar demo" }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 60_000 });
    await expectHeading(page, "Dashboard");
    await expect(page.getByRole("region", { name: "Modo demo" })).toBeVisible();
    await consoleWatch.settle();

    const sidebar = page.getByRole("navigation", { name: "Navegación principal" });
    for (const { path, heading, link } of [...PRIVATE_PAGES.slice(1), ...PRIVATE_PAGES.slice(0, -1).reverse()]) {
      await sidebar.getByRole("link", { name: link }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expectHeading(page, heading);
      await expect(page.getByRole("region", { name: "Modo demo" })).toBeVisible();
      await consoleWatch.settle();
    }

    // Una sesión demo no es una sesión de recuperación.
    await page.goto("/reset-password");
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    await consoleWatch.settle();

    await page.goto("/dashboard");
    await page.getByRole("region", { name: "Modo demo" }).getByRole("button", { name: "Crear una cuenta" }).click();
    await expect(page).toHaveURL(/\/register$/);
    await expectHeading(page, "Crear cuenta");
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

  // Etapa 7: el dashboard con datos y gráficos de Recharts (dona y barras) no debe producir
  // errores de hidratación, avisos de tamaño 0 ni insights, en carga directa, en navegación
  // cliente (también volviendo a él desde otra página, con la anterior oculta por Activity) y
  // tras las Server Actions de sus diálogos.
  test("con sesión: dashboard con datos, gráficos, selector y diálogos (etapa 7)", async ({ page, consoleWatch }) => {
    const account = await createConfirmedAccount("dev-dashboard");
    // Los avisos (console.warn) no hacen fallar el recorrido general; aquí se exige que Recharts
    // no avise de un contenedor de tamaño 0 («The width(0) and height(0) of chart…»).
    const chartWarnings: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "warning" && /width\(|height\(|recharts/i.test(message.text())) {
        chartWarnings.push(firstLine(message.text()));
      }
    });
    const client = await signInClient(account);
    const today = todayInMadrid();
    const overdue = await addSubscription(client, {
      name: "Dev vencida",
      amountCents: 450,
      startDate: addDays(today, -40),
      nextBillingDate: getRenewalDate(addDays(today, -40), "monthly", 1),
    });
    await addPayment(client, overdue, { paymentDate: addDays(today, -10) });
    await addSubscription(client, { name: "Dev próxima", amountCents: 1299 });
    await loginAs(page, account);
    const main = page.getByRole("main");
    await expect(main.getByRole("table", { name: "Gasto mensual estimado por categoría" })).toBeVisible();
    await consoleWatch.settle();

    // Carga directa y selector de la evolución (estado de cliente).
    await page.goto("/dashboard");
    await expectHeading(page, "Dashboard");
    await main.getByRole("button", { name: "12 meses" }).click();
    await expect(main.getByRole("button", { name: "12 meses" })).toHaveAttribute("aria-pressed", "true");
    await consoleWatch.settle();

    // Diálogo «Nueva suscripción» (Server Action + revalidación de /dashboard).
    await main.getByRole("button", { name: "Añadir suscripción" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nombre").fill("Dev nueva");
    await dialog.getByLabel("Importe (€)").fill("3,00");
    await dialog.getByLabel("Categoría").selectOption({ label: "Sin categoría" });
    await dialog.getByRole("button", { name: "Crear suscripción" }).click();
    await expect(dialog).toBeHidden();
    await consoleWatch.settle();

    // Navegación cliente a otra página y vuelta al dashboard (barra lateral).
    const sidebar = page.getByRole("navigation", { name: "Navegación principal" });
    await sidebar.getByRole("link", { name: "Historial de pagos" }).click();
    await expectHeading(page, "Historial de pagos");
    await consoleWatch.settle();
    await sidebar.getByRole("link", { name: "Dashboard" }).click();
    await expectHeading(page, "Dashboard");
    await consoleWatch.settle();
    expect(chartWarnings, "Recharts no debe avisar del tamaño del gráfico").toEqual([]);
  });

  // Issue #23: las páginas «no encontrado» de los detalles (`notFound()`). En `next dev` la
  // carga directa responde con el documento de recuperación de Next (HTTP 404) y el cliente
  // lo pinta sin hidratar: ni el aviso de React por el `<script>` del tema ni ningún otro
  // error. El único mensaje admitido es el 404 del propio documento, solo para cada URL
  // visitada a propósito (`consoleWatch.expectNotFoundDocument`).
  test("con sesión: detalles inexistentes, ajenos y mal formados muestran «no encontrado» (issue #23)", async ({
    page,
    consoleWatch,
  }) => {
    const other = await createConfirmedAccount("dev-notfound-other");
    const otherClient = await signInClient(other);
    const foreignSubscription = await addSubscription(otherClient, { name: "Dev ajena secreta" });
    const { paymentId: foreignPaymentId } = await addPayment(otherClient, foreignSubscription);

    const account = await createConfirmedAccount("dev-notfound");
    await loginAs(page, account);

    const missingId = "00000000-0000-4000-8000-000000000000";
    const cases = [
      { path: `/subscriptions/${missingId}`, heading: "Suscripción no encontrada" },
      { path: `/subscriptions/${foreignSubscription.id}`, heading: "Suscripción no encontrada" },
      { path: "/subscriptions/no-es-un-uuid", heading: "Suscripción no encontrada" },
      { path: `/payments/${missingId}`, heading: "Pago no encontrado" },
      { path: `/payments/${foreignPaymentId}`, heading: "Pago no encontrado" },
      { path: "/payments/no-es-un-uuid", heading: "Pago no encontrado" },
    ];

    // Carga directa: «no encontrado» con `noindex` y sin datos de la otra cuenta.
    for (const { path, heading } of cases) {
      consoleWatch.expectNotFoundDocument(path);
      await page.goto(path);
      await expectHeading(page, heading);
      await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(1);
      await expect(page.getByText("Dev ajena secreta")).toHaveCount(0);
      await consoleWatch.settle();
    }

    // Desde «no encontrado» (pintado en el cliente), el enlace de vuelta funciona.
    await page.getByRole("main").getByRole("link", { name: "Volver al historial de pagos" }).click();
    await expectHeading(page, "Historial de pagos");
    await consoleWatch.settle();

    // Navegación cliente (sin recargar el documento) a los detalles inexistente y ajeno.
    for (const { path, heading } of cases.filter(({ path }) => !path.endsWith("no-es-un-uuid"))) {
      await page.evaluate((href) => {
        if (!window.next?.router) throw new Error("window.next.router no disponible");
        window.next.router.push(href);
      }, path);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expectHeading(page, heading);
      await expect(page.getByText("Dev ajena secreta")).toHaveCount(0);
      await consoleWatch.settle();
    }
  });

  // H1 (issues #23 y #24, iteración 1): el 404 global de una ruta inexistente (`not-found` por
  // defecto de Next bajo el layout raíz), con y sin sesión, en carga directa. Mismo tratamiento
  // que los detalles: solo se admite el 404 de ese documento. Sin navegación cliente: ningún
  // enlace de la app lleva a una ruta inexistente, y Next pediría su carga RSC
  // (`/ruta-que-no-existe?_rsc=…`), que responde 404 —correcto— y Chrome lo registraría como
  // otro recurso, que no se excusa.
  test("404 global: una ruta inexistente muestra «no encontrado» sin errores (issue #23)", async ({
    page,
    consoleWatch,
  }) => {
    const publicMissing = "/ruta-que-no-existe";
    // Bajo un segmento privado (sin `not-found` propio): también el 404 global.
    const privateMissing = "/subscriptions/x/y";

    const expectGlobalNotFound = async (path: string) => {
      consoleWatch.expectNotFoundDocument(path);
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1, name: "404" })).toBeVisible();
      await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(1);
      await consoleWatch.settle();
    };

    // Sin sesión.
    await expectGlobalNotFound(publicMissing);

    // Con sesión (también bajo un segmento privado).
    const account = await createConfirmedAccount("dev-global-404");
    await loginAs(page, account);
    await expectGlobalNotFound(publicMissing);
    await expectGlobalNotFound(privateMissing);
  });

  // H2 (issues #23 y #24, iteración 1): fuera de los tests que visitan a propósito una página
  // «no encontrado», el 404 de un documento no se excusa (p. ej. el de un detalle válido).
  // No usa `consoleWatch`: comprueba que, sin `expectNotFoundDocument`, ese mensaje cuenta.
  test("sin la excepción del test, el 404 de un documento de detalle es un fallo (issue #23)", async ({ page }) => {
    const account = await createConfirmedAccount("dev-404-strict");
    await loginAs(page, account);
    const messages: { type: string; text: string; url: string }[] = [];
    page.on("console", (message) =>
      messages.push({ type: message.type(), text: message.text(), url: message.location().url }),
    );

    await page.goto("/subscriptions/00000000-0000-4000-8000-000000000000");
    await expectHeading(page, "Suscripción no encontrada");

    const document404 = () => messages.filter(({ text }) => text.startsWith("Failed to load resource"));
    await expect.poll(() => document404().length).toBeGreaterThan(0);
    for (const { type, text, url } of document404()) expect(isBrowserConsoleIssue(type, text, url)).toBe(true);
  });
});
