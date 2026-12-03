/**
 * E2E de Testing (etapa 5, iteración 1): huecos y regresiones de la gestión de
 * suscripciones detectados en la revisión independiente. Cada test usa su propia cuenta
 * (registro + confirmación con Mailpit), que la limpieza de la suite borra.
 */
import { expect, test, type Page } from "@playwright/test";

import { getRenewalDate } from "@/lib/domain/billing";
import { addDays, todayInMadrid } from "@/lib/domain/dates";

import { createConfirmedAccount, loginAs, type E2EAccount } from "./helpers/auth";
import { signInClient, type UserClient } from "./helpers/categories";
import { addSubscription, chooseSubscriptionAction, findSubscription, subscriptionItem } from "./helpers/subscriptions";

async function newAccount(label: string): Promise<{ account: E2EAccount; client: UserClient }> {
  const account = await createConfirmedAccount(label);
  return { account, client: await signInClient(account) };
}

async function openSubscriptions(page: Page, account: E2EAccount): Promise<void> {
  await loginAs(page, account);
  await page.goto("/subscriptions");
  await expect(page.getByRole("heading", { level: 1, name: "Suscripciones" })).toBeVisible();
}

test.describe("Testing etapa 5: cambios de estado solo con confirmación", () => {
  // Regresión H2 etapa 5: RF-03.4 y ARCHITECTURE §11.5 exigen confirmar cada cambio de
  // estado (y, al reactivar con la renovación vencida, elegir la fecha). El formulario de
  // edición no puede cambiar el estado sin ese paso.
  test("editar una suscripción pausada y elegir «Activa» no la reactiva sin confirmación", async ({ page }) => {
    const { account, client } = await newAccount("t5-edit-status");
    const today = todayInMadrid();
    const start = addDays(today, -200);
    const stored = getRenewalDate(start, "monthly", 1);
    await addSubscription(client, {
      name: "Pausada vencida",
      status: "paused",
      startDate: start,
      nextBillingDate: stored,
    });
    await openSubscriptions(page, account);

    await chooseSubscriptionAction(page, "Pausada vencida", "Editar");
    const form = page.getByRole("dialog");
    const statusField = form.getByLabel("Estado", { exact: true });
    // Si el formulario de edición ya no ofrece el estado, el cambio solo es posible con
    // las acciones con confirmación: la regla se cumple.
    if ((await statusField.count()) === 0) return;

    await statusField.selectOption("active");
    await form.getByRole("button", { name: "Guardar cambios" }).click();

    // Esperado: un paso de confirmación (con la elección de la fecha vencida) antes de reactivar.
    await expect(page.getByRole("alertdialog")).toBeVisible();
    expect(await findSubscription(client, "Pausada vencida")).toMatchObject({ status: "paused" });
  });

  // Iteración 2 (H2 con la opción b): la confirmación anidada en el formulario.
  test("Escape en la confirmación anidada solo la cierra: el formulario sigue abierto con lo escrito", async ({
    page,
  }) => {
    const { account, client } = await newAccount("t5-edit-escape");
    await addSubscription(client, { name: "Escape" });
    await openSubscriptions(page, account);

    await chooseSubscriptionAction(page, "Escape", "Editar");
    const form = page.getByRole("dialog");
    await form.getByLabel("Importe (€)").fill("3,33");
    await form.getByLabel("Estado", { exact: true }).selectOption("cancelled");
    await form.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.getByRole("alertdialog")).toBeHidden();
    await expect(form).toBeVisible();
    await expect(form.getByLabel("Importe (€)")).toHaveValue("3,33");
    expect(await findSubscription(client, "Escape")).toMatchObject({ status: "active", amount: 9.99 });
  });

  test("cancelar desde el formulario de edición tras confirmar guarda cancelled_at y los demás cambios", async ({
    page,
  }) => {
    const { account, client } = await newAccount("t5-edit-cancel");
    await addSubscription(client, { name: "Cancelable", amountCents: 500 });
    await openSubscriptions(page, account);

    await chooseSubscriptionAction(page, "Cancelable", "Editar");
    const form = page.getByRole("dialog");
    await form.getByLabel("Importe (€)").fill("6,50");
    await form.getByLabel("Estado", { exact: true }).selectOption("cancelled");
    await form.getByRole("button", { name: "Guardar cambios" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancelar suscripción" }).click();
    await expect(form).toBeHidden();
    await expect(subscriptionItem(page, "Cancelable")).toContainText("Cancelada");

    const stored = await findSubscription(client, "Cancelable");
    expect(stored).toMatchObject({ status: "cancelled", amount: 6.5 });
    expect(stored?.cancelled_at).not.toBeNull();
  });

  test("editar sin cambiar el estado guarda sin pedir confirmación", async ({ page }) => {
    const { account, client } = await newAccount("t5-edit-nostatus");
    await addSubscription(client, { name: "Sin cambio de estado", status: "paused" });
    await openSubscriptions(page, account);

    await chooseSubscriptionAction(page, "Sin cambio de estado", "Editar");
    const form = page.getByRole("dialog");
    await form.getByLabel("Importe (€)").fill("7,00");
    await form.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(form).toBeHidden();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    expect(await findSubscription(client, "Sin cambio de estado")).toMatchObject({ status: "paused", amount: 7 });
  });
});

test.describe("Testing etapa 5: envíos duplicados", () => {
  test("pulsar dos veces «Crear suscripción» crea una sola suscripción", async ({ page }) => {
    const { account, client } = await newAccount("t5-double");
    await openSubscriptions(page, account);

    await page.getByRole("button", { name: "Nueva suscripción" }).click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Nombre").fill("Doble envío");
    await form.getByLabel("Importe (€)").fill("4,50");
    await form.getByLabel("Categoría").selectOption({ label: "Sin categoría" });
    await form.getByRole("button", { name: "Crear suscripción" }).dblclick();
    await expect(form).toBeHidden();
    await expect(subscriptionItem(page, "Doble envío")).toBeVisible();

    const { data, error } = await client.from("subscriptions").select("id").eq("name", "Doble envío");
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });
});

test.describe("Testing etapa 5: sin fuga de datos ajenos en el detalle", () => {
  test("el HTML y el payload RSC del detalle de una id ajena no contienen ningún dato de la otra cuenta", async ({
    page,
  }) => {
    const [owner, attacker] = await Promise.all([newAccount("t5-leak-owner"), newAccount("t5-leak-attacker")]);
    const secretName = `Secreto ${crypto.randomUUID()}`;
    const target = await addSubscription(owner.client, {
      name: secretName,
      amountCents: 77_777,
      description: "descripcion-privada-de-la-otra-cuenta",
      websiteUrl: "https://privado.example.test/ruta-secreta",
    });

    await loginAs(page, attacker.account);
    const response = await page.request.get(`/subscriptions/${target.id}`);
    const body = await response.text();
    expect(body).toContain("Suscripción no encontrada");
    expect(body).toContain('name="robots"');
    for (const leaked of [secretName, "777,77", "777.77", "descripcion-privada", "privado.example.test"]) {
      expect(body, `el detalle ajeno contiene «${leaked}»`).not.toContain(leaked);
    }

    // Navegación cliente (payload RSC) desde el listado al detalle ajeno.
    await page.goto("/subscriptions");
    const rsc = await page.request.get(`/subscriptions/${target.id}`, { headers: { RSC: "1" } });
    const rscBody = await rsc.text();
    for (const leaked of [secretName, "descripcion-privada", "privado.example.test"]) {
      expect(rscBody, `el payload RSC contiene «${leaked}»`).not.toContain(leaked);
    }
    expect(await findSubscription(owner.client, secretName)).toEqual(target);
  });
});
