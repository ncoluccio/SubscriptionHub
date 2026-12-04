/**
 * E2E de categorías (etapa 4, RF-02): listado, búsqueda, creación, edición, eliminación,
 * seguridad, responsive y foco en los diálogos. Cada test usa su propia cuenta
 * (registro + confirmación real con Mailpit), que el globalSetup/globalTeardown borra.
 * Los datos auxiliares (suscripciones vinculadas) se crean con el cliente del propio
 * usuario, sin service_role.
 */
import { expect, test, type Page } from "@playwright/test";

import { DEFAULT_CATEGORIES } from "@/features/categories/defaults";

import { createConfirmedAccount, hasHorizontalOverflow, loginAs, type E2EAccount } from "./helpers/auth";
import {
  addSubscriptionToCategory,
  categoryItem,
  categoryList,
  chooseCategoryAction,
  deleteAllCategories,
  expectCount,
  findCategory,
  signInClient,
  visibleCategoryNames,
} from "./helpers/categories";

const SORTED_DEFAULT_NAMES = DEFAULT_CATEGORIES.map((category) => category.name).sort((a, b) =>
  a.localeCompare(b, "es", { sensitivity: "base" }),
);

async function openCategories(page: Page, account: E2EAccount): Promise<void> {
  await loginAs(page, account);
  await page.goto("/categories");
  await expect(page.getByRole("heading", { level: 1, name: "Categorías" })).toBeVisible();
  await expect(categoryList(page).or(page.getByRole("main").getByText("Todavía no tienes categorías"))).toBeVisible();
}

function dialog(page: Page) {
  return page.getByRole("dialog");
}

function alertDialog(page: Page) {
  return page.getByRole("alertdialog");
}

function successMessage(page: Page, text: string) {
  // Éxito: solo en el toast de Sonner (región «Notificaciones», etapa 8).
  return page.getByRole("region", { name: /Notificaciones/ }).getByText(text);
}

test.describe("Categorías: listado y búsqueda", () => {
  // Cuenta compartida por los tests que solo leen (menos registros en paralelo).
  let readOnly: E2EAccount;

  test.beforeAll(async () => {
    readOnly = await createConfirmedAccount("cat-readonly");
  });

  test("muestra las 10 categorías predeterminadas propias, ordenadas, con contador y nº de suscripciones", async ({
    page,
  }) => {
    await openCategories(page, readOnly);

    await expectCount(page, "10 categorías");
    expect(await visibleCategoryNames(page)).toEqual(SORTED_DEFAULT_NAMES);
    await expect(categoryItem(page, "Música")).toContainText("Sin suscripciones");
    await expect(page.getByRole("button", { name: "Nueva categoría" })).toBeVisible();
    await expect(page.getByRole("searchbox", { name: "Buscar categorías por nombre" })).toBeVisible();
  });

  test("muestra el número real de suscripciones vinculadas", async ({ page }) => {
    const account = await createConfirmedAccount("cat-count");
    const client = await signInClient(account);
    const music = await findCategory(client, "Música");
    await addSubscriptionToCategory(client, music?.id ?? "", "Spotify");
    await addSubscriptionToCategory(client, music?.id ?? "", "Tidal");
    const software = await findCategory(client, "Software");
    await addSubscriptionToCategory(client, software?.id ?? "", "IDE");

    await openCategories(page, account);

    await expect(categoryItem(page, "Música")).toContainText("2 suscripciones");
    await expect(categoryItem(page, "Software")).toContainText("1 suscripción");
    await expect(categoryItem(page, "Gaming")).toContainText("Sin suscripciones");
  });

  test("muestra el estado vacío si el usuario no tiene categorías", async ({ page }) => {
    const account = await createConfirmedAccount("cat-empty");
    const client = await signInClient(account);
    const { data } = await client.auth.getUser();
    await deleteAllCategories(client, data.user?.id ?? "");

    await openCategories(page, account);

    await expect(page.getByRole("main").getByRole("heading", { name: "Todavía no tienes categorías" })).toBeVisible();
    await expectCount(page, "0 categorías");
    await expect(categoryList(page)).toHaveCount(0);
  });

  test("el buscador filtra por nombre, se refleja en la URL y se conserva al recargar", async ({ page }) => {
    await openCategories(page, readOnly);
    const search = page.getByRole("searchbox", { name: "Buscar categorías por nombre" });

    await search.fill("MUSICA");
    await expectCount(page, "1 de 10 categorías");
    expect(await visibleCategoryNames(page)).toEqual(["Música"]);
    await expect(page).toHaveURL(/\/categories\?q=MUSICA$/);

    await page.reload();
    await expect(page.getByRole("searchbox", { name: "Buscar categorías por nombre" })).toHaveValue("MUSICA");
    await expectCount(page, "1 de 10 categorías");
    expect(await visibleCategoryNames(page)).toEqual(["Música"]);

    await page.getByRole("searchbox", { name: "Buscar categorías por nombre" }).fill("");
    await expect(page).toHaveURL(/\/categories$/);
    await expectCount(page, "10 categorías");
  });

  test("sin coincidencias muestra «Sin resultados» y permite limpiar la búsqueda", async ({ page }) => {
    await openCategories(page, readOnly);
    const search = page.getByRole("searchbox", { name: "Buscar categorías por nombre" });

    await search.fill("zzz-inexistente");

    await expect(page.getByRole("main").getByRole("heading", { name: "Sin resultados" })).toBeVisible();
    await expectCount(page, "0 de 10 categorías");
    await page.getByRole("button", { name: "Limpiar búsqueda" }).click();
    await expect(search).toHaveValue("");
    await expect(search).toBeFocused();
    await expectCount(page, "10 categorías");
  });
});

test.describe("Categorías: creación", () => {
  test("crea una categoría con color de la paleta: aparece, se anuncia y persiste al recargar", async ({ page }) => {
    const account = await createConfirmedAccount("cat-create");
    await openCategories(page, account);

    await page.getByRole("button", { name: "Nueva categoría" }).click();
    const form = dialog(page);
    await expect(form.getByRole("heading", { name: "Nueva categoría" })).toBeVisible();

    // Obligatorios: sin nombre no se envía.
    await form.getByRole("button", { name: "Crear categoría" }).click();
    await expect(form.getByText("Introduce un nombre para la categoría.")).toBeVisible();
    await expect(form.getByLabel("Nombre")).toBeFocused();

    await form.getByLabel("Nombre").fill("  Viajes  ");
    await form.getByRole("radio", { name: "Violeta" }).check();
    await expect(form.getByText("Vista previa: Violeta", { exact: true })).toBeVisible();
    await form.getByRole("button", { name: "Crear categoría" }).click();

    await expect(dialog(page)).toBeHidden();
    await expect(successMessage(page, "Categoría «Viajes» creada.")).toBeVisible();
    await expect(categoryItem(page, "Viajes")).toBeVisible();
    await expectCount(page, "11 categorías");

    await page.reload();
    await expect(categoryItem(page, "Viajes")).toBeVisible();
    const stored = await findCategory(await signInClient(account), "Viajes");
    expect(stored?.color).toBe("#8b5cf6");
  });

  test("permite un color personalizado en hexadecimal y rechaza uno inválido", async ({ page }) => {
    const account = await createConfirmedAccount("cat-custom");
    await openCategories(page, account);

    await page.getByRole("button", { name: "Nueva categoría" }).click();
    const form = dialog(page);
    await form.getByLabel("Nombre").fill("Hogar");
    await form.getByRole("radio", { name: "Personalizado" }).check();
    const hex = form.getByLabel("Código hexadecimal");
    await hex.fill("#12");
    await form.getByRole("button", { name: "Crear categoría" }).click();
    await expect(form.getByText("Introduce un color hexadecimal válido de 6 dígitos")).toBeVisible();

    await hex.fill("#123ABC");
    await expect(form.getByText("Vista previa: Personalizado (#123abc)", { exact: true })).toBeVisible();
    await form.getByRole("button", { name: "Crear categoría" }).click();

    await expect(dialog(page)).toBeHidden();
    await expect(categoryItem(page, "Hogar")).toBeVisible();
    expect((await findCategory(await signInClient(account), "Hogar"))?.color).toBe("#123abc");
  });

  test("rechaza un nombre duplicado sin distinguir mayúsculas y conserva lo escrito", async ({ page }) => {
    const account = await createConfirmedAccount("cat-dup");
    await openCategories(page, account);

    await page.getByRole("button", { name: "Nueva categoría" }).click();
    const form = dialog(page);
    await form.getByLabel("Nombre").fill("mÚsica");
    await form.getByRole("button", { name: "Crear categoría" }).click();

    await expect(form.getByText("Ya tienes una categoría con ese nombre.")).toBeVisible();
    await expect(form.getByLabel("Nombre")).toHaveValue("mÚsica");
    await expect(dialog(page)).toBeVisible();
    await expectCount(page, "10 categorías");
  });

  test("si otra pestaña crea el mismo nombre antes, el servidor lo rechaza con un mensaje claro", async ({ page }) => {
    const account = await createConfirmedAccount("cat-race");
    await openCategories(page, account);
    // La categoría se crea fuera de esta página: el listado cargado no la conoce.
    const client = await signInClient(account);
    await client.from("categories").insert({ name: "Mascotas", color: "#22c55e" });

    await page.getByRole("button", { name: "Nueva categoría" }).click();
    const form = dialog(page);
    await form.getByLabel("Nombre").fill("MASCOTAS");
    await form.getByRole("button", { name: "Crear categoría" }).click();

    await expect(form.getByRole("alert").filter({ hasText: "Ya tienes una categoría con ese nombre." })).toBeVisible();
    await expect(form.getByLabel("Nombre")).toHaveValue("MASCOTAS");
    const { data } = await client.from("categories").select("id").ilike("name", "mascotas");
    expect(data).toHaveLength(1);
  });
});

test.describe("Categorías: edición", () => {
  test("muestra los valores actuales y guarda nombre y color", async ({ page }) => {
    const account = await createConfirmedAccount("cat-edit");
    await openCategories(page, account);

    await chooseCategoryAction(page, "Gaming", "Editar");
    const form = dialog(page);
    await expect(form.getByRole("heading", { name: "Editar categoría" })).toBeVisible();
    await expect(form.getByLabel("Nombre")).toHaveValue("Gaming");
    await expect(form.getByRole("radio", { name: "Naranja" })).toBeChecked();

    await form.getByLabel("Nombre").fill("Videojuegos");
    await form.getByRole("radio", { name: "Verde" }).check();
    await form.getByRole("button", { name: "Guardar cambios" }).click();

    await expect(dialog(page)).toBeHidden();
    await expect(successMessage(page, "Categoría «Videojuegos» actualizada.")).toBeVisible();
    await expect(categoryItem(page, "Videojuegos")).toBeVisible();
    await expect(categoryItem(page, "Gaming")).toHaveCount(0);

    await page.reload();
    await expect(categoryItem(page, "Videojuegos")).toBeVisible();
    expect((await findCategory(await signInClient(account), "Videojuegos"))?.color).toBe("#22c55e");
  });

  test("rechaza el nombre de otra categoría y permite cambiar solo las mayúsculas del propio", async ({ page }) => {
    const account = await createConfirmedAccount("cat-edit-dup");
    await openCategories(page, account);

    await chooseCategoryAction(page, "Software", "Editar");
    const form = dialog(page);
    await form.getByLabel("Nombre").fill("educación");
    await form.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(form.getByText("Ya tienes una categoría con ese nombre.")).toBeVisible();

    await form.getByLabel("Nombre").fill("SOFTWARE");
    await form.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(categoryItem(page, "SOFTWARE")).toBeVisible();
    await expect(categoryItem(page, "Educación")).toBeVisible();
  });

  test("conserva las suscripciones vinculadas al editar", async ({ page }) => {
    const account = await createConfirmedAccount("cat-edit-rel");
    const client = await signInClient(account);
    const music = await findCategory(client, "Música");
    await addSubscriptionToCategory(client, music?.id ?? "");
    await openCategories(page, account);

    await chooseCategoryAction(page, "Música", "Editar");
    await dialog(page).getByLabel("Nombre").fill("Música y podcasts");
    await dialog(page).getByRole("button", { name: "Guardar cambios" }).click();

    await expect(categoryItem(page, "Música y podcasts")).toContainText("1 suscripción");
    const { data } = await client.from("subscriptions").select("category_id");
    expect(data).toEqual([{ category_id: music?.id }]);
  });
});

test.describe("Categorías: eliminación", () => {
  test("cancelar conserva la categoría y confirmar la elimina", async ({ page }) => {
    const account = await createConfirmedAccount("cat-delete");
    await openCategories(page, account);

    await chooseCategoryAction(page, "Otros", "Eliminar");
    const confirm = alertDialog(page);
    await expect(confirm).toContainText("¿Seguro que quieres eliminar la categoría «Otros»?");
    await expect(confirm.getByRole("button", { name: "Cancelar" })).toBeFocused();
    await confirm.getByRole("button", { name: "Cancelar" }).click();
    await expect(alertDialog(page)).toBeHidden();
    await expect(categoryItem(page, "Otros")).toBeVisible();

    await chooseCategoryAction(page, "Otros", "Eliminar");
    await alertDialog(page).getByRole("button", { name: "Eliminar" }).click();

    await expect(alertDialog(page)).toBeHidden();
    await expect(successMessage(page, "Categoría «Otros» eliminada.")).toBeVisible();
    await expect(categoryItem(page, "Otros")).toHaveCount(0);
    await expectCount(page, "9 categorías");
    await expect(page.getByRole("button", { name: "Nueva categoría" })).toBeFocused();

    await page.reload();
    await expect(categoryItem(page, "Software")).toBeVisible();
    await expect(categoryItem(page, "Otros")).toHaveCount(0);
  });

  test("una categoría con suscripciones no se puede eliminar", async ({ page }) => {
    const account = await createConfirmedAccount("cat-inuse");
    const client = await signInClient(account);
    const music = await findCategory(client, "Música");
    await addSubscriptionToCategory(client, music?.id ?? "");
    await openCategories(page, account);

    await chooseCategoryAction(page, "Música", "Eliminar");
    const confirm = alertDialog(page);
    await expect(confirm).toContainText("No se puede eliminar la categoría «Música»");
    await expect(confirm).toContainText("Reasígnalas antes a otra categoría o a «Sin categoría»");
    await expect(confirm.getByRole("button", { name: "Eliminar" })).toHaveCount(0);
    await confirm.getByRole("button", { name: "Cerrar" }).click();

    await expect(categoryItem(page, "Música")).toBeVisible();
    expect(await findCategory(client, "Música")).not.toBeNull();
  });

  test("si se vincula una suscripción tras abrir la confirmación, la BD lo impide con el mismo mensaje", async ({
    page,
  }) => {
    const account = await createConfirmedAccount("cat-inuse-race");
    const client = await signInClient(account);
    await openCategories(page, account);

    await chooseCategoryAction(page, "Educación", "Eliminar");
    const education = await findCategory(client, "Educación");
    await addSubscriptionToCategory(client, education?.id ?? "");
    await alertDialog(page).getByRole("button", { name: "Eliminar" }).click();

    await expect(
      alertDialog(page).getByRole("alert").filter({ hasText: "tiene suscripciones vinculadas" }),
    ).toBeVisible();
    await expect(alertDialog(page).getByRole("button", { name: "Eliminar" })).toHaveCount(0);
    expect(await findCategory(client, "Educación")).not.toBeNull();
  });
});

test.describe("Categorías: seguridad", () => {
  test("un usuario anónimo no accede a /categories", async ({ page }) => {
    await page.goto("/categories");
    await expect(page).toHaveURL(/\/login\?next=%2Fcategories$/);
  });

  test("no se puede editar ni eliminar una categoría de otra cuenta manipulando el id", async ({ page }) => {
    const [owner, attacker] = await Promise.all([
      createConfirmedAccount("cat-owner"),
      createConfirmedAccount("cat-attacker"),
    ]);
    const ownerClient = await signInClient(owner);
    const target = await findCategory(ownerClient, "Salud y bienestar");
    const attackerClient = await signInClient(attacker);
    const own = await findCategory(attackerClient, "Salud y bienestar");
    expect(target?.id).toBeTruthy();
    expect(own?.id).toBeTruthy();

    await openCategories(page, attacker);
    // Sustituye el id propio por el de la otra cuenta en la petición de la Server Action.
    await page.route("**/categories**", async (route) => {
      const request = route.request();
      const body = request.postData();
      if (request.method() === "POST" && request.headers()["next-action"] && body && own && target) {
        await route.continue({ postData: body.replaceAll(own.id, target.id) });
        return;
      }
      await route.continue();
    });

    await chooseCategoryAction(page, "Salud y bienestar", "Editar");
    await dialog(page).getByLabel("Nombre").fill("Hackeada");
    await dialog(page).getByRole("button", { name: "Guardar cambios" }).click();
    await expect(dialog(page).getByRole("alert").filter({ hasText: "no existe o no tienes acceso" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();

    await chooseCategoryAction(page, "Salud y bienestar", "Eliminar");
    await alertDialog(page).getByRole("button", { name: "Eliminar" }).click();
    await expect(
      alertDialog(page).getByRole("alert").filter({ hasText: "no existe o no tienes acceso" }),
    ).toBeVisible();

    // La categoría de la otra cuenta sigue intacta y la propia tampoco ha cambiado.
    expect(await findCategory(ownerClient, "Salud y bienestar")).toEqual(target);
    expect(await findCategory(attackerClient, "Salud y bienestar")).toEqual(own);
    expect(await findCategory(attackerClient, "Hackeada")).toBeNull();
  });

  test("el listado no muestra categorías creadas por otra cuenta", async ({ page }) => {
    const [owner, other] = await Promise.all([createConfirmedAccount("cat-own"), createConfirmedAccount("cat-other")]);
    const otherClient = await signInClient(other);
    await otherClient.from("categories").insert({ name: "Secreta de otra cuenta", color: "#ef4444" });

    await openCategories(page, owner);

    await expectCount(page, "10 categorías");
    await expect(page.getByText("Secreta de otra cuenta")).toHaveCount(0);
  });
});

test.describe("Categorías: accesibilidad y responsive", () => {
  test("el foco entra en el diálogo, Escape lo cierra y vuelve al botón", async ({ page }) => {
    const account = await createConfirmedAccount("cat-focus");
    await openCategories(page, account);

    const newButton = page.getByRole("button", { name: "Nueva categoría" });
    await newButton.focus();
    await page.keyboard.press("Enter");
    await expect(dialog(page).getByLabel("Nombre")).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect(newButton).toBeFocused();

    // Crear solo con el teclado.
    await page.keyboard.press("Enter");
    await expect(dialog(page).getByLabel("Nombre")).toBeFocused();
    await page.keyboard.type("Teclado");
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toBeHidden();
    await expect(categoryItem(page, "Teclado")).toBeVisible();
  });

  // El salto entre extremos se hace en el propio keydown (src/lib/focus-wrap.ts): justo
  // después de cada pulsación, sin esperar, el foco ya está dentro del diálogo.
  test("Tab y Mayús+Tab ciclan dentro de los diálogos sin que el foco salga de ellos", async ({ page }) => {
    const account = await createConfirmedAccount("cat-focus-wrap");
    await openCategories(page, account);
    const focusIsInside = (locator: ReturnType<typeof dialog>) =>
      locator.evaluate((element) => element.contains(document.activeElement));

    await page.getByRole("button", { name: "Nueva categoría" }).click();
    const form = dialog(page);
    await expect(form.getByLabel("Nombre")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    expect(await focusIsInside(form)).toBe(true);
    await expect(form.getByRole("button", { name: "Cerrar" })).toBeFocused();
    await page.keyboard.press("Tab");
    expect(await focusIsInside(form)).toBe(true);
    await expect(form.getByLabel("Nombre")).toBeFocused();
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press("Tab");
      expect(await focusIsInside(form)).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(form).toBeHidden();

    await chooseCategoryAction(page, "Otros", "Eliminar");
    const confirm = alertDialog(page);
    await expect(confirm.getByRole("button", { name: "Cancelar" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    expect(await focusIsInside(confirm)).toBe(true);
    await expect(confirm.getByRole("button", { name: "Eliminar" })).toBeFocused();
    await page.keyboard.press("Tab");
    expect(await focusIsInside(confirm)).toBe(true);
    await expect(confirm.getByRole("button", { name: "Cancelar" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    await expect(categoryItem(page, "Otros")).toBeVisible();
  });

  test.describe("móvil (375 px)", () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test("el listado y el diálogo se usan sin desbordamiento horizontal", async ({ page }) => {
      const account = await createConfirmedAccount("cat-mobile");
      await openCategories(page, account);

      expect(await hasHorizontalOverflow(page)).toBe(false);
      await expect(page.getByRole("searchbox", { name: "Buscar categorías por nombre" })).toBeInViewport();

      await page.getByRole("button", { name: "Nueva categoría" }).click();
      const form = dialog(page);
      await expect(form.getByLabel("Nombre")).toBeInViewport();
      await form.getByLabel("Nombre").fill("Móvil");
      await form.getByRole("radio", { name: "Rosa" }).check();
      await expect(form.getByRole("button", { name: "Crear categoría" })).toBeInViewport();
      expect(await hasHorizontalOverflow(page)).toBe(false);
      await form.getByRole("button", { name: "Crear categoría" }).click();

      await expect(categoryItem(page, "Móvil")).toBeVisible();
      await chooseCategoryAction(page, "Móvil", "Eliminar");
      await expect(alertDialog(page).getByRole("button", { name: "Eliminar" })).toBeInViewport();
      expect(await hasHorizontalOverflow(page)).toBe(false);
    });
  });
});
