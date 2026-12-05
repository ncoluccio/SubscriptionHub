/**
 * Testing, etapa 10 (iteración 1): regresión del falso conflicto al editar justo después de
 * otra operación en el detalle de una suscripción (diagnóstico del fallo intermitente de
 * `testing-iter2-edit-and-csp.spec.ts:86`, QA-001; hallazgo H1 de
 * docs/test-reports/etapa-10-deployment-iter-1.md).
 *
 * Causa observada: el diálogo (editar, registrar pago o cambiar estado) se cierra en cuanto la
 * Server Action devuelve su resultado, pero la página revalidada (que el servidor sigue
 * generando) se aplica después: entre ~5 y ~500 ms con 2 workers. Durante ese intervalo
 * «Editar» abre el formulario con la suscripción anterior (su `updated_at` ya no es el actual)
 * y, al guardar, la app muestra el aviso de conflicto aunque nadie ha editado en otra pestaña.
 *
 * Para que el intervalo no dependa de la carga del resto de la suite, el test carga el
 * servidor con unas pocas peticiones de páginas privadas en paralelo mientras se guarda (como
 * otro usuario a la vez) y pulsa «Editar» nada más cerrarse el diálogo, como haría un usuario
 * rápido, en varias rondas. Con el defecto falla a menudo; corregido, no puede fallar
 * (no hay ninguna espera fija). Cada test usa su propia cuenta.
 */
import { expect, test, type Page } from "@playwright/test";

import { getRenewalDate } from "@/lib/domain/billing";
import { addDays, todayInMadrid } from "@/lib/domain/dates";

import { createConfirmedAccount, loginAs } from "./helpers/auth";
import { signInClient } from "./helpers/categories";
import { addSubscription, findSubscription } from "./helpers/subscriptions";

const today = todayInMadrid();
const CONFLICT_TEXT = "La suscripción ha cambiado mientras la editabas";
// Iteración 2: 1 ronda (3 GET por guardado). Con 10 rondas (30 GET por guardado, 60 con 2
// workers) el servidor local de E2E se saturaba y las acciones seguían «Guardando…» a los 10 s,
// también las de otras specs en paralelo; con 1 ronda la línea base (sin la corrección de H1)
// sigue fallando por el falso conflicto (6 de 10 junto con testing-iter2-edit-and-csp:86).
const LOAD_ROUNDS = 1;
const LOADED_PATHS = ["/dashboard", "/subscriptions", "/payments"] as const;
const EDIT_ROUNDS = 5;
const PAYMENT_ROUNDS = 2;

/** Peticiones de páginas privadas en paralelo (mismas cookies) para cargar el servidor. */
function loadServer(page: Page): Promise<unknown> {
  const requests: Promise<unknown>[] = [];
  for (let round = 0; round < LOAD_ROUNDS; round += 1) {
    for (const path of LOADED_PATHS) requests.push(page.request.get(path).catch(() => null));
  }
  return Promise.all(requests);
}

/** Abre «Editar», cambia el nombre y guarda: debe cerrarse sin aviso de conflicto. */
async function editRightAway(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Nombre").fill(name);
  await form.getByRole("button", { name: "Guardar cambios" }).click();
  // Con el falso conflicto el formulario se queda abierto mostrando CONFLICT_TEXT.
  await expect(form, `falso conflicto: «${CONFLICT_TEXT}»`).toBeHidden();
  await expect(page.getByText(CONFLICT_TEXT)).toHaveCount(0);
}

/**
 * Envía el diálogo abierto con el servidor cargado y, sin esperar a nada más que a que se
 * cierre, edita la suscripción; después espera a que la página muestre el nombre guardado.
 */
async function submitThenEdit(page: Page, button: string, name: string): Promise<void> {
  const dialog = page.getByRole("dialog");
  const load = loadServer(page);
  await dialog.getByRole("button", { name: button }).click();
  await expect(dialog).toBeHidden();
  await editRightAway(page, name);
  await load;
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test.describe("Regresión QA-001 (etapa 10): editar justo después de otra operación no da un falso conflicto", () => {
  test.setTimeout(180_000);

  test("detalle: editar nada más guardar otra edición o registrar un pago", async ({ page }) => {
    const account = await createConfirmedAccount("t-s10-stale");
    const client = await signInClient(account);
    const startDate = addDays(today, -20);
    const subscription = await addSubscription(client, {
      name: "Rápida",
      amountCents: 1000,
      startDate,
      nextBillingDate: getRenewalDate(startDate, "monthly", 1),
    });
    await loginAs(page, account);
    await page.goto(`/subscriptions/${subscription.id}`);
    await expect(page.getByRole("heading", { level: 1, name: "Rápida" })).toBeVisible();

    // Editar y, en cuanto se cierra, volver a editar.
    for (let round = 1; round <= EDIT_ROUNDS; round += 1) {
      await page.getByRole("button", { name: "Editar", exact: true }).click();
      await page.getByRole("dialog").getByLabel("Nombre").fill(`Previa ${round}`);
      await submitThenEdit(page, "Guardar cambios", `Edición ${round}`);
    }

    // Registrar un pago (anticipado: el periodo pendiente aún no ha vencido) y, en cuanto se
    // cierra, editar.
    for (let round = 1; round <= PAYMENT_ROUNDS; round += 1) {
      await page.getByRole("button", { name: "Registrar pago", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Continuar" }).click();
      await submitThenEdit(page, "Confirmar pago", `Tras pago ${round}`);
    }

    const stored = await findSubscription(client, `Tras pago ${PAYMENT_ROUNDS}`);
    expect(stored?.next_billing_date).toBe(getRenewalDate(startDate, "monthly", PAYMENT_ROUNDS + 1));
  });

  // Iteración 2: la versión recordada tras guardar (corrección de H1) no debe ocultar un
  // conflicto real: si otra pestaña guarda después, la siguiente edición de la primera avisa.
  test("dos pestañas: la versión recordada no oculta un cambio posterior de otra pestaña", async ({ browser }) => {
    const account = await createConfirmedAccount("t-s10-tabs");
    const client = await signInClient(account);
    const startDate = addDays(today, -20);
    const subscription = await addSubscription(client, {
      name: "Compartida",
      amountCents: 1000,
      startDate,
      nextBillingDate: getRenewalDate(startDate, "monthly", 1),
    });
    const context = await browser.newContext();
    const first = await context.newPage();
    await loginAs(first, account);
    const second = await context.newPage();
    const detail = `/subscriptions/${subscription.id}`;
    await first.goto(detail);
    await second.goto(detail);
    await expect(second.getByRole("heading", { level: 1, name: "Compartida" })).toBeVisible();

    // 1. La primera pestaña guarda (recuerda su versión) y la página se actualiza.
    await editRightAway(first, "Compartida A");
    await expect(first.getByRole("heading", { level: 1, name: "Compartida A" })).toBeVisible();

    // 2. La segunda pestaña (abierta antes) edita: conflicto real con la versión de la primera.
    await second.getByRole("button", { name: "Editar", exact: true }).click();
    await second.getByRole("dialog").getByLabel("Nombre").fill("Compartida B");
    await second.getByRole("dialog").getByRole("button", { name: "Guardar cambios" }).click();
    await expect(second.getByRole("dialog").getByRole("alert").first()).toContainText(CONFLICT_TEXT);
    await second.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();

    // 3. Tras recargar, la segunda pestaña guarda un cambio posterior a la versión recordada
    //    por la primera.
    await second.reload();
    await editRightAway(second, "Compartida B");

    // 4. La primera pestaña (sin recargar: muestra y recuerda «Compartida A») vuelve a editar:
    //    debe avisar del conflicto y no guardar nada.
    await first.getByRole("button", { name: "Editar", exact: true }).click();
    await first.getByRole("dialog").getByLabel("Nombre").fill("Compartida obsoleta");
    await first.getByRole("dialog").getByRole("button", { name: "Guardar cambios" }).click();
    await expect(first.getByRole("dialog").getByRole("alert").first()).toContainText(CONFLICT_TEXT);
    expect(await findSubscription(client, "Compartida obsoleta")).toBeFalsy();
    expect((await findSubscription(client, "Compartida B"))?.id).toBe(subscription.id);
    await context.close();
  });
});
