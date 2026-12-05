/**
 * Auditoría de la etapa 9 (Testing), §7 de los requisitos de la etapa: cabeceras de seguridad
 * del build de producción. Reproduce QA-004 (sin CSP, anti-iframe, nosniff, Referrer-Policy ni
 * Permissions-Policy) y QA-005 (`X-Powered-By` expuesto) de docs/QA_REPORT.md; debe seguir
 * fallando hasta que se corrijan. Recomendación compatible con Next 16, Supabase y Vercel en
 * docs/SECURITY_REVIEW.md §8.
 */
import { expect, test, type APIResponse } from "@playwright/test";

import { createConfirmedAccount, loginAs } from "./helpers/auth";

function expectSecurityHeaders(response: APIResponse, path: string): void {
  const headers = response.headers();
  const csp = headers["content-security-policy"] ?? "";
  const antiFrame =
    /frame-ancestors\s+('none'|'self')/.test(csp) || /^(deny|sameorigin)$/i.test(headers["x-frame-options"] ?? "");

  expect.soft(csp, `${path}: Content-Security-Policy`).not.toBe("");
  expect.soft(antiFrame, `${path}: frame-ancestors o X-Frame-Options`).toBe(true);
  expect.soft(headers["x-content-type-options"], `${path}: X-Content-Type-Options`).toBe("nosniff");
  expect
    .soft(headers["referrer-policy"] ?? "", `${path}: Referrer-Policy`)
    .toMatch(/^(strict-origin-when-cross-origin|strict-origin|same-origin|no-referrer)$/);
  expect.soft(headers["permissions-policy"] ?? "", `${path}: Permissions-Policy`).not.toBe("");
  expect.soft(headers["x-powered-by"], `${path}: X-Powered-By`).toBeUndefined();
}

test.describe("Auditoría: cabeceras de seguridad (QA-004, QA-005)", () => {
  test("las pantallas públicas envían las cabeceras de seguridad", async ({ request }) => {
    for (const path of ["/login", "/register", "/forgot-password"]) {
      const response = await request.get(path);
      expect(response.status()).toBe(200);
      expectSecurityHeaders(response, path);
    }
  });

  test("las pantallas privadas (con sesión) envían las cabeceras de seguridad", async ({ page }) => {
    const account = await createConfirmedAccount("audit-headers");
    await loginAs(page, account);
    for (const path of ["/dashboard", "/subscriptions", "/payments", "/categories"]) {
      const response = await page.request.get(path);
      expect(response.status()).toBe(200);
      expectSecurityHeaders(response, path);
    }
  });
});
