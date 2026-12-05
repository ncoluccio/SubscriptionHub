/**
 * Smoke de producción (etapa 10): configuración (`tests/smoke/smoke-env.ts`), separación de
 * `test:e2e` y de la CI, y la configuración de Vercel que limita los despliegues a `main`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { findSecretLeaks, resolveSmokeBaseUrl, resolveSmokeDemoCredentials } from "../smoke/smoke-env";

function readRepoFile(...segments: string[]): string {
  return readFileSync(join(process.cwd(), ...segments), "utf8");
}

function fakeJwt(payload: Record<string, unknown>): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.firma`;
}

describe("resolveSmokeBaseUrl", () => {
  it("exige SMOKE_BASE_URL con un mensaje claro", () => {
    expect(() => resolveSmokeBaseUrl({})).toThrow(/Falta SMOKE_BASE_URL/);
    expect(() => resolveSmokeBaseUrl({ SMOKE_BASE_URL: "  " })).toThrow(/Falta SMOKE_BASE_URL/);
    expect(() => resolveSmokeBaseUrl({ SMOKE_BASE_URL: "no es una url" })).toThrow(/no es una URL válida/);
  });

  it("acepta https y devuelve el origen", () => {
    expect(resolveSmokeBaseUrl({ SMOKE_BASE_URL: "https://subscriptionhub.vercel.app/login" })).toBe(
      "https://subscriptionhub.vercel.app",
    );
  });

  it("solo admite http en localhost (prueba local de la suite)", () => {
    expect(resolveSmokeBaseUrl({ SMOKE_BASE_URL: "http://localhost:3202" })).toBe("http://localhost:3202");
    expect(resolveSmokeBaseUrl({ SMOKE_BASE_URL: "http://127.0.0.1:3202" })).toBe("http://127.0.0.1:3202");
    expect(() => resolveSmokeBaseUrl({ SMOKE_BASE_URL: "http://subscriptionhub.vercel.app" })).toThrow(
      /debe ser https/,
    );
    expect(() => resolveSmokeBaseUrl({ SMOKE_BASE_URL: "ftp://localhost" })).toThrow(/debe ser https/);
  });
});

describe("resolveSmokeDemoCredentials", () => {
  it("devuelve null sin cuenta demo", () => {
    expect(resolveSmokeDemoCredentials({})).toBeNull();
    expect(resolveSmokeDemoCredentials({ SMOKE_DEMO_EMAIL: " ", SMOKE_DEMO_PASSWORD: "" })).toBeNull();
  });

  it("exige las dos variables juntas", () => {
    expect(() => resolveSmokeDemoCredentials({ SMOKE_DEMO_EMAIL: "demo@example.test" })).toThrow(/juntas/);
    expect(() => resolveSmokeDemoCredentials({ SMOKE_DEMO_PASSWORD: "x" })).toThrow(/juntas/);
  });

  it("devuelve la cuenta demo con el email sin espacios y la contraseña tal cual", () => {
    expect(
      resolveSmokeDemoCredentials({ SMOKE_DEMO_EMAIL: " demo@example.test ", SMOKE_DEMO_PASSWORD: " p w " }),
    ).toEqual({ email: "demo@example.test", password: " p w " });
  });
});

describe("findSecretLeaks", () => {
  it("no informa de nada en un texto limpio ni con la clave anon o publicable", () => {
    expect(findSecretLeaks('self.__next_f.push([1,"hola"]) sb_publishable_abc')).toEqual([]);
    expect(findSecretLeaks(`const key = "${fakeJwt({ role: "anon" })}"`)).toEqual([]);
  });

  it("detecta service_role, claves secretas, nombres de variables secretas y JWT privilegiados sin devolver su valor", () => {
    expect(findSecretLeaks("role: 'service_role'")).toEqual(["service_role"]);
    expect(findSecretLeaks("sb_secret_AbC123")).toEqual(["clave secreta de Supabase (sb_secret_)"]);
    expect(findSecretLeaks("process.env.SUPABASE_SECRET_KEY")).toEqual(["nombre de variable secreta"]);
    const leaks = findSecretLeaks(`x=${fakeJwt({ role: "authenticated" })}`);
    expect(leaks).toEqual(["JWT con role authenticated"]);
    expect(leaks.join(" ")).not.toContain("eyJ");
  });
});

describe("separación de la smoke", () => {
  it("test:smoke usa su propia configuración y no entra en test:e2e ni en la CI", () => {
    const scripts: Record<string, string> = JSON.parse(readRepoFile("package.json")).scripts;
    expect(scripts["test:smoke"]).toBe("playwright test --config playwright.smoke.config.ts");
    expect(readRepoFile("playwright.config.ts")).toContain('testDir: "./tests/e2e"');
    expect(readRepoFile("playwright.dev.config.ts")).not.toContain("tests/smoke");
    expect(readRepoFile(".github", "workflows", "ci.yml")).not.toMatch(/test:smoke|tests\/smoke|SMOKE_/);
  });

  it("la configuración de la smoke no arranca servidor, no limpia cuentas ni genera trazas", async () => {
    vi.stubEnv("SMOKE_BASE_URL", "https://subscriptionhub.vercel.app");
    try {
      const { default: config } = await import("../../playwright.smoke.config");
      expect(config.testDir).toBe("./tests/smoke");
      expect(config.webServer).toBeUndefined();
      expect(config.globalSetup).toBeUndefined();
      expect(config.globalTeardown).toBeUndefined();
      expect(config.retries).toBe(0);
      expect(config.use?.baseURL).toBe("https://subscriptionhub.vercel.app");
      expect(config.use?.trace).toBe("off");
      expect(JSON.stringify(config.reporter)).toContain("redact-secrets-reporter");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("la suite no escribe datos: sin formularios de alta, edición ni pagos", () => {
    const spec = readRepoFile("tests", "smoke", "production.spec.ts");
    expect(spec).not.toMatch(
      /signUp|request\.(post|put|patch|delete)\(|Registrar pago|Nueva suscripción|Nueva categoría|Crear cuenta/,
    );
  });
});

describe("vercel.json", () => {
  it("solo despliega automáticamente la rama main", () => {
    expect(JSON.parse(readRepoFile("vercel.json"))).toEqual({
      $schema: "https://openapi.vercel.sh/vercel.json",
      git: { deploymentEnabled: { "**": false, main: true } },
    });
  });
});
