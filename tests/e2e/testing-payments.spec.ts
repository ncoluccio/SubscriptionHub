/**
 * E2E añadidos por Testing (etapa 6, iteración 1), contra el build de producción:
 *
 * - Páginas «no encontrado» (pago y suscripción): en producción no registran errores en la
 *   consola del navegador (en `next dev` el aviso «Encountered a script tag…» se corrigió
 *   en la issue #23 y `test:dev` recorre estas páginas).
 * - Doble envío con la Server Action ralentizada: mientras se registra, los botones están
 *   deshabilitados, se muestra «Registrando…», Escape no cierra el diálogo y solo se
 *   registra un pago.
 * - Foco: al abrir el diálogo queda dentro; al cerrarlo vuelve al botón que lo abrió.
 * - Gasto real distinto del estimado: los indicadores usan el importe histórico pagado,
 *   no el precio actual.
 */
import { expect, test, type Page } from "@playwright/test";

import { getRenewalDate } from "@/lib/domain/billing";
import { addDays, todayInMadrid } from "@/lib/domain/dates";

import { createConfirmedAccount, loginAs } from "./helpers/auth";
import { signInClient } from "./helpers/categories";
import { addPayment, addSubscription, eur } from "./helpers/subscriptions";

const today = todayInMadrid();

function watchConsole(page: Page): string[] {
  const issues: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      issues.push(`console.${message.type()}: ${message.text().split("\n")[0]}`);
    }
  });
  page.on("pageerror", (error) => issues.push(`pageerror: ${error.message.split("\n")[0]}`));
  return issues;
}

test.describe("Testing etapa 6: páginas no encontradas en producción", () => {
  test("el detalle de un pago o una suscripción inexistentes no registra errores en la consola", async ({ page }) => {
    const account = await createConfirmedAccount("tpay-notfound");
    await loginAs(page, account);
    const issues = watchConsole(page);

    await page.goto("/payments/00000000-0000-4000-8000-000000000000");
    await expect(page.getByRole("heading", { name: "Pago no encontrado" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.goto("/subscriptions/00000000-0000-4000-8000-000000000000");
    await expect(page.getByRole("heading", { name: "Suscripción no encontrada" })).toBeVisible();
    await page.waitForLoadState("networkidle");

    expect(issues).toEqual([]);
  });
});

test.describe("Testing etapa 6: registro de pagos", () => {
  test("doble envío con el servidor lento: botones deshabilitados, «Registrando…», sin cierre y un solo pago", async ({
    page,
  }) => {
    const account = await createConfirmedAccount("tpay-slow");
    const client = await signInClient(account);
    const startDate = addDays(today, -40);
    const subscription = await addSubscription(client, {
      name: "Lenta",
      amountCents: 800,
      startDate,
      nextBillingDate: getRenewalDate(startDate, "monthly", 1),
    });
    await loginAs(page, account);
    await page.goto(`/subscriptions/${subscription.id}`);
    await expect(page.getByRole("heading", { level: 1, name: "Lenta" })).toBeVisible();

    // Las Server Actions son POST a la propia página: se retrasan 1,5 s.
    await page.route(
      (url) => url.pathname === `/subscriptions/${subscription.id}`,
      async (route) => {
        if (route.request().method() === "POST") await new Promise((resolve) => setTimeout(resolve, 1_500));
        await route.continue();
      },
    );

    const trigger = page.getByRole("main").getByRole("button", { name: "Registrar pago" });
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Continuar" }).click();
    const confirm = dialog.getByRole("button", { name: "Confirmar pago" });
    await confirm.click();

    const pending = dialog.getByRole("button", { name: "Registrando…" });
    await expect(pending).toBeVisible();
    await expect(pending).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "Volver" })).toBeDisabled();
    await pending.click({ force: true });
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    // Mientras el servidor no responde, no hay confirmación de éxito (etapa 8: solo toast).
    const success = page.getByRole("region", { name: /Notificaciones/ }).getByText("Pago de «Lenta» registrado.");
    await expect(success).toHaveCount(0);

    await expect(dialog).toBeHidden();
    // Un único toast de éxito, tras la respuesta real del servidor lento.
    await expect(success).toBeVisible();
    await expect(success).toHaveCount(1);
    const { data } = await client.from("payments").select("id").eq("subscription_id", subscription.id);
    expect(data).toHaveLength(1);
  });

  test("el foco entra en el diálogo y vuelve al botón «Registrar pago» al cancelar", async ({ page }) => {
    const account = await createConfirmedAccount("tpay-focus");
    const client = await signInClient(account);
    const subscription = await addSubscription(client, { name: "Foco", amountCents: 500 });
    await loginAs(page, account);
    await page.goto(`/subscriptions/${subscription.id}`);

    const trigger = page.getByRole("main").getByRole("button", { name: "Registrar pago" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Registrar pago" });
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("el gasto real usa el importe pagado (con descuento), no el precio actual de la suscripción", async ({
    page,
  }) => {
    const account = await createConfirmedAccount("tpay-real");
    const client = await signInClient(account);
    const startDate = addDays(today, -40);
    const subscription = await addSubscription(client, {
      name: "Descontada",
      amountCents: 2000,
      startDate,
      nextBillingDate: getRenewalDate(startDate, "monthly", 1),
    });
    await addPayment(client, subscription, { amount: 5, paymentDate: today });
    // Subida de precio posterior: no cambia el gasto real registrado.
    await client.from("subscriptions").update({ amount: 99 }).eq("id", subscription.id);

    await loginAs(page, account);
    await page.goto("/payments");
    const summary = page.getByRole("main").getByRole("region", { name: "Gasto real registrado" });
    for (const title of ["Pagado este mes", "Pagado este año", "Total histórico"]) {
      await expect(summary.getByRole("listitem", { name: `${title}: ${eur(500)}`, exact: true })).toBeVisible();
    }
    await expect(summary.getByRole("listitem", { name: "Pagos registrados: 1", exact: true })).toBeVisible();
  });
});
