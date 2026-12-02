/**
 * Regresión del issue #9 (Testing): toda página o layout del grupo `(app)` que verifica la
 * sesión en su nivel superior (`await requireUser(...)`) se declara bloqueante con
 * `export const instant = false` (TESTING_GUIDELINES §4 regla 14, ARCHITECTURE §4.5).
 *
 * Es una red rápida y sin servidor: `npm run test:dev` detecta el aviso «Instant» en
 * `next dev`, pero solo en las rutas que recorre; este test cubre también las páginas
 * privadas nuevas que aún no se hayan añadido a `tests/dev/dev-validation.spec.ts`.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const APP_GROUP_DIR = path.resolve(process.cwd(), "src", "app", "(app)");

function findRouteFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) return findRouteFiles(fullPath);
    return /^(page|layout)\.tsx$/.test(entry.name) ? [fullPath] : [];
  });
}

const sessionGatedFiles = findRouteFiles(APP_GROUP_DIR).filter((file) =>
  /await requireUser\(/.test(readFileSync(file, "utf8")),
);

describe("páginas privadas bloqueantes (issue #9)", () => {
  it("encuentra el layout y las cuatro páginas privadas que verifican la sesión", () => {
    const relative = sessionGatedFiles.map((file) => path.relative(APP_GROUP_DIR, file).split(path.sep).join("/"));
    expect(relative).toEqual(
      expect.arrayContaining([
        "layout.tsx",
        "dashboard/page.tsx",
        "subscriptions/page.tsx",
        "categories/page.tsx",
        "payments/page.tsx",
      ]),
    );
  });

  it.each(sessionGatedFiles.map((file) => [path.relative(APP_GROUP_DIR, file), file]))(
    "%s declara export const instant = false",
    (_name, file) => {
      expect(readFileSync(file, "utf8")).toMatch(/^export const instant = false;$/m);
    },
  );
});
