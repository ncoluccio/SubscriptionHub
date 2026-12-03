import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { TestError, TestResult, TestStep } from "@playwright/test/reporter";
import { afterEach, describe, expect, it } from "vitest";

import RedactSecretsReporter from "../e2e/helpers/redact-secrets-reporter";
import { REDACTED, redactTestSecrets } from "../e2e/helpers/secret-redaction";

const PASSWORD = "pw-3f2b8c1e-9a4d-4e7b-8c2f-1a2b3c4d5e6f";

// Regresión H2 etapa 4: contraseñas de prueba en error-context.md y en el informe HTML.
describe("redactTestSecrets", () => {
  it("oculta el valor de los campos de contraseña de la instantánea ARIA", () => {
    const snapshot = [
      '- textbox "Correo electrónico" [ref=e10]: shub-it-e2e-login+1-abc@example.test',
      `- textbox "Contraseña" [active] [ref=e12]: ${PASSWORD}`,
      '- textbox "Confirmar contraseña" [ref=e13]: cualquier-valor',
      '- textbox "Nueva contraseña" [ref=e14]: otra clave con espacios',
      '- textbox "Password" [ref=e15]: secreto',
      '- button "Mostrar contraseña" [ref=e16]',
    ].join("\n");

    const redacted = redactTestSecrets(snapshot);

    expect(redacted).not.toContain(PASSWORD);
    expect(redacted).not.toContain("cualquier-valor");
    expect(redacted).not.toContain("otra clave");
    expect(redacted).not.toContain("secreto");
    expect(redacted).toContain(`- textbox "Contraseña" [active] [ref=e12]: ${REDACTED}`);
    expect(redacted).toContain(`- textbox "Confirmar contraseña" [ref=e13]: ${REDACTED}`);
    // El resto de la instantánea se conserva para depurar.
    expect(redacted).toContain('- textbox "Correo electrónico" [ref=e10]: shub-it-e2e-login+1-abc@example.test');
    expect(redacted).toContain('- button "Mostrar contraseña" [ref=e16]');
  });

  it("oculta las contraseñas de e2ePassword() en cualquier texto, también con sufijos", () => {
    const text = `Expected: "${PASSWORD}-mal"\nReceived: ${PASSWORD.toUpperCase()}\nvalor=${PASSWORD}`;

    const redacted = redactTestSecrets(text);

    expect(redacted.toLowerCase()).not.toContain(PASSWORD);
    expect(redacted).not.toContain("-mal");
    expect(redacted).toBe(`Expected: "${REDACTED}"\nReceived: ${REDACTED}\nvalor=${REDACTED}`);
  });

  it("no cambia un campo de contraseña vacío ni los textos sin contraseñas", () => {
    const text =
      '- textbox "Contraseña" [ref=e12]\n- heading "Iniciar sesión" [level=1]\n- link "¿Olvidaste tu contraseña?":\n  - /url: /forgot-password';

    expect(redactTestSecrets(text)).toBe(text);
  });
});

function step(title: string, steps: TestStep[] = [], error?: TestError): TestStep {
  return {
    titlePath: () => [title],
    annotations: [],
    attachments: [{ name: "nota del paso", contentType: "text/plain", body: Buffer.from(PASSWORD) }],
    category: "expect",
    duration: 0,
    error,
    startTime: new Date(0),
    steps,
    title,
  };
}

describe("RedactSecretsReporter", () => {
  let dir: string | null = null;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = null;
  });

  it("limpia los adjuntos de texto, los errores y la salida antes de que los publique el informe", () => {
    dir = mkdtempSync(path.join(tmpdir(), "shub-redact-"));
    const errorContext = path.join(dir, "error-context.md");
    writeFileSync(errorContext, `# Page snapshot\n- textbox "Contraseña" [ref=e1]: ${PASSWORD}\n`, "utf8");
    const image = path.join(dir, "screenshot.png");
    writeFileSync(image, PASSWORD, "utf8");

    const result: TestResult = {
      annotations: [],
      duration: 0,
      parallelIndex: 0,
      retry: 0,
      startTime: new Date(0),
      status: "failed",
      steps: [step("Before Hooks", [step(`mensaje con ${PASSWORD}`, [], { message: `Error: ${PASSWORD}` })])],
      workerIndex: 0,
      attachments: [
        { name: "error-context", contentType: "text/markdown", path: errorContext },
        { name: "nota", contentType: "text/plain", body: Buffer.from(`clave ${PASSWORD}`) },
        { name: "captura", contentType: "image/png", path: image },
        { name: "ausente", contentType: "text/markdown", path: path.join(dir, "no-existe.md") },
      ],
      errors: [{ message: `Expected ${PASSWORD}`, stack: `at ${PASSWORD}`, cause: { message: PASSWORD } }],
      error: { message: `Expected ${PASSWORD}`, value: PASSWORD, snippet: PASSWORD },
      stdout: [`log ${PASSWORD}`, Buffer.from(PASSWORD)],
      stderr: [PASSWORD],
    };

    new RedactSecretsReporter().onTestEnd(null, result);

    expect(readFileSync(errorContext, "utf8")).toBe(`# Page snapshot\n- textbox "Contraseña" [ref=e1]: ${REDACTED}\n`);
    expect(result.attachments[1]?.body?.toString("utf8")).toBe(`clave ${REDACTED}`);
    // Los adjuntos binarios no se tocan (no son texto).
    expect(readFileSync(image, "utf8")).toBe(PASSWORD);
    expect(JSON.stringify(result.errors)).not.toContain(PASSWORD);
    expect(JSON.stringify(result.error)).not.toContain(PASSWORD);
    expect(result.stdout).toEqual([`log ${REDACTED}`, REDACTED]);
    expect(result.stderr).toEqual([REDACTED]);
    const inner = result.steps[0]?.steps[0];
    expect(inner?.title).toBe(`mensaje con ${REDACTED}`);
    expect(inner?.error?.message).toBe(`Error: ${REDACTED}`);
    expect(inner?.attachments[0]?.body?.toString("utf8")).toBe(REDACTED);
    expect(new RedactSecretsReporter().printsToStdio()).toBe(false);
  });
});
