/**
 * Regresiones de Testing (etapa 4, categorías): campos extra inyectados en el cuerpo
 * de las Server Actions (`user_id`, `id`, `created_at`, `updated_at`) se ignoran, y
 * nombres accesibles y teclado del selector de color.
 */
import { expect, test, type Page } from "@playwright/test";

import { CATEGORY_COLORS } from "@/features/categories/colors";

import { createConfirmedAccount, loginAs, type E2EAccount } from "./helpers/auth";
import { categoryItem, chooseCategoryAction, findCategory, signInClient } from "./helpers/categories";

const FAKE_DATE = "2000-01-01T00:00:00+00:00";

async function openCategories(page: Page, account: E2EAccount): Promise<void> {
  await loginAs(page, account);
  await page.goto("/categories");
  await expect(page.getByRole("heading", { level: 1, name: "Categorías" })).toBeVisible();
  await expect(categoryItem(page, "Otros")).toBeVisible();
}

/** Inyecta campos extra en el primer objeto del cuerpo de la Server Action. */
async function injectIntoServerAction(page: Page, anchor: string, extra: Record<string, string>) {
  const injected = { count: 0 };
  const fields = Object.entries(extra)
    .map(([key, value]) => `"${key}":"${value}",`)
    .join("");
  await page.route("**/categories**", async (route) => {
    const request = route.request();
    const body = request.postData();
    if (request.method() === "POST" && request.headers()["next-action"] && body?.includes(`{"${anchor}"`)) {
      injected.count += 1;
      await route.continue({ postData: body.replace(`{"${anchor}"`, `{${fields}"${anchor}"`) });
      return;
    }
    await route.continue();
  });
  return injected;
}

test.describe("Testing etapa 4: campos extra en las Server Actions", () => {
  test("editar con user_id, created_at y updated_at inyectados solo cambia nombre y color", async ({ page }) => {
    const [owner, other] = await Promise.all([
      createConfirmedAccount("tst-cat-extra"),
      createConfirmedAccount("tst-cat-victim"),
    ]);
    const ownerClient = await signInClient(owner);
    const otherClient = await signInClient(other);
    const {
      data: { user: otherUser },
    } = await otherClient.auth.getUser();
    const { data: before } = await ownerClient.from("categories").select("*").eq("name", "Software").single();
    expect(before).not.toBeNull();

    await openCategories(page, owner);
    const injected = await injectIntoServerAction(page, "id", {
      user_id: otherUser?.id ?? "",
      created_at: FAKE_DATE,
      updated_at: FAKE_DATE,
    });

    await chooseCategoryAction(page, "Software", "Editar");
    await page.getByRole("dialog").getByLabel("Nombre").fill("Software editado");
    await page.getByRole("dialog").getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(categoryItem(page, "Software editado")).toBeVisible();
    expect(injected.count).toBeGreaterThan(0);

    const { data: after } = await ownerClient.from("categories").select("*").eq("id", before!.id).single();
    expect(after).toMatchObject({
      id: before!.id,
      user_id: before!.user_id,
      created_at: before!.created_at,
      name: "Software editado",
    });
    expect(after!.updated_at).not.toBe(FAKE_DATE);
    expect(new Date(after!.updated_at).getTime()).toBeGreaterThan(new Date(before!.updated_at).getTime());
    // Nada ha pasado a la otra cuenta.
    expect(await findCategory(otherClient, "Software editado")).toBeNull();
  });

  test("crear con user_id e id inyectados crea la categoría del usuario de la sesión", async ({ page }) => {
    const [owner, other] = await Promise.all([
      createConfirmedAccount("tst-cat-extra-new"),
      createConfirmedAccount("tst-cat-victim-new"),
    ]);
    const ownerClient = await signInClient(owner);
    const otherClient = await signInClient(other);
    const {
      data: { user: otherUser },
    } = await otherClient.auth.getUser();
    const forcedId = "11111111-1111-4111-8111-111111111111";

    await openCategories(page, owner);
    const injected = await injectIntoServerAction(page, "name", {
      user_id: otherUser?.id ?? "",
      id: forcedId,
      created_at: FAKE_DATE,
    });

    await page.getByRole("button", { name: "Nueva categoría" }).click();
    await page.getByRole("dialog").getByLabel("Nombre").fill("Inyectada");
    await page.getByRole("dialog").getByRole("button", { name: "Crear categoría" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(categoryItem(page, "Inyectada")).toBeVisible();
    expect(injected.count).toBeGreaterThan(0);

    const {
      data: { user: ownerUser },
    } = await ownerClient.auth.getUser();
    const created = await findCategory(ownerClient, "Inyectada");
    expect(created?.user_id).toBe(ownerUser?.id);
    expect(created?.id).not.toBe(forcedId);
    expect(await findCategory(otherClient, "Inyectada")).toBeNull();
  });
});

test.describe("Testing etapa 4: selector de color accesible", () => {
  test("cada color tiene nombre accesible y se elige con el teclado", async ({ page }) => {
    const account = await createConfirmedAccount("tst-cat-colors");
    await openCategories(page, account);

    await page.getByRole("button", { name: "Nueva categoría" }).click();
    const form = page.getByRole("dialog");
    await expect(form).toHaveAccessibleName("Nueva categoría");
    const group = form.getByRole("group", { name: "Color" });
    const radios = group.getByRole("radio");
    await expect(radios).toHaveCount(CATEGORY_COLORS.length + 1);
    for (const color of CATEGORY_COLORS) {
      await expect(group.getByRole("radio", { name: color.name, exact: true })).toHaveCount(1);
    }
    await expect(group.getByRole("radio", { name: "Personalizado" })).toHaveCount(1);

    // Teclado: foco en el color marcado y flecha derecha al siguiente.
    const checked = group.getByRole("radio", { checked: true });
    await checked.focus();
    const firstName = await checked.getAttribute("aria-label");
    await page.keyboard.press("ArrowRight");
    const nowChecked = group.getByRole("radio", { checked: true });
    await expect(nowChecked).toBeFocused();
    expect(await nowChecked.getAttribute("aria-label")).not.toBe(firstName);
    await expect(form.getByText(/^Vista previa: /)).toContainText(String(await nowChecked.getAttribute("aria-label")));

    // El foco no sale del diálogo con Tab.
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press("Tab");
      expect(await form.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
  });
});

test.describe("Testing etapa 4 (iter. 2): ciclo de Tab en los diálogos (src/lib/focus-wrap.ts)", () => {
  /** Identificador legible del elemento con el foco y si está dentro del contenedor. */
  async function focused(container: ReturnType<Page["getByRole"]>) {
    return container.evaluate((element) => {
      const active = document.activeElement as HTMLElement | null;
      const label = active?.getAttribute("aria-label") || active?.id || active?.textContent?.trim().slice(0, 30) || "?";
      return { inside: element.contains(active), label: `${active?.tagName}|${label}` };
    });
  }

  /** Recorre el diálogo con `key` hasta volver al inicio; falla si el foco sale. */
  async function tabCycle(page: Page, container: ReturnType<Page["getByRole"]>, key: string, max = 30) {
    const start = await focused(container);
    expect(start.inside).toBe(true);
    const visited = [start.label];
    for (let i = 0; i < max; i += 1) {
      await page.keyboard.press(key);
      const now = await focused(container);
      expect(now.inside, `${key} n.º ${i + 1} dejó el foco fuera del diálogo`).toBe(true);
      if (now.label === start.label) return visited;
      visited.push(now.label);
    }
    throw new Error(`${key} no volvió al elemento inicial en ${max} pulsaciones`);
  }

  test("Tab y Mayús+Tab recorren los mismos elementos en orden inverso, también en modo personalizado y en edición", async ({
    page,
  }) => {
    const account = await createConfirmedAccount("tst-cat-tabcycle");
    await openCategories(page, account);

    // Alta, con el color personalizado (añade el campo hexadecimal al recorrido).
    const newButton = page.getByRole("button", { name: "Nueva categoría" });
    await newButton.click();
    const form = page.getByRole("dialog");
    await expect(form.getByLabel("Nombre")).toBeFocused();
    await form.getByRole("radio", { name: "Personalizado" }).check();
    await expect(form.getByLabel("Código hexadecimal")).toBeVisible();
    await form.getByLabel("Nombre").focus();

    const forward = await tabCycle(page, form, "Tab");
    const backward = await tabCycle(page, form, "Shift+Tab");
    // Un único radio (el marcado) en el orden de tabulación, el campo hex incluido y el
    // botón Cerrar; el orden hacia atrás es exactamente el inverso.
    const paletteNames = new Set([...CATEGORY_COLORS.map((color) => color.name), "Personalizado"]);
    expect(forward.filter((label) => paletteNames.has(label.split("|")[1] ?? ""))).toEqual(["INPUT|Personalizado"]);
    expect(forward.some((label) => label.includes("hex"))).toBe(true);
    expect(forward.some((label) => label.includes("Cerrar"))).toBe(true);
    expect([forward[0], ...backward.slice(1).reverse()]).toEqual(forward);

    // Escape sigue cerrando y el foco vuelve al botón que abrió el diálogo.
    await page.keyboard.press("Escape");
    await expect(form).toBeHidden();
    await expect(newButton).toBeFocused();

    // Edición de una categoría existente: el mismo comportamiento.
    await chooseCategoryAction(page, "Otros", "Editar");
    const edit = page.getByRole("dialog");
    await expect(edit.getByLabel("Nombre")).toHaveValue("Otros");
    await edit.getByLabel("Nombre").focus();
    const editForward = await tabCycle(page, edit, "Tab");
    const editBackward = await tabCycle(page, edit, "Shift+Tab");
    expect([editForward[0], ...editBackward.slice(1).reverse()]).toEqual(editForward);
    await page.keyboard.press("Escape");
    await expect(edit).toBeHidden();
  });
});
