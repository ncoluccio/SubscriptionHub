/**
 * Reporter de Playwright que oculta las contraseñas de prueba de los resultados antes de
 * que los demás reporters los publiquen (H2, etapa 4). Debe ir el PRIMERO en la lista de
 * `reporter` de la configuración: Playwright entrega el mismo resultado a todos los
 * reporters en orden, y el reporter HTML copia los adjuntos y serializa los errores al
 * final de la ejecución (`onEnd`), después de este `onTestEnd`.
 *
 * Reescribe los adjuntos de texto (p. ej. `error-context.md`, con la instantánea ARIA de
 * la página) y limpia los mensajes de error, los pasos (títulos y errores) y la salida
 * estándar guardada del test con `redactTestSecrets`. La salida que un reporter de consola
 * imprime en vivo (`console.log` del test) no se puede limpiar: los tests nunca imprimen
 * contraseñas. Las trazas no se pueden limpiar (zip con el DOM, los argumentos de
 * `evaluate` y los cuerpos de las peticiones): por eso los E2E no generan trazas por
 * defecto (playwright.config.ts).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

import type { Reporter, TestError, TestResult, TestStep } from "@playwright/test/reporter";

import { redactTestSecrets } from "./secret-redaction";

function redactFile(path: string): void {
  if (!existsSync(path)) return;
  const original = readFileSync(path, "utf8");
  const redacted = redactTestSecrets(original);
  if (redacted !== original) writeFileSync(path, redacted, "utf8");
}

function redactError(error: TestError): void {
  if (error.message) error.message = redactTestSecrets(error.message);
  if (error.stack) error.stack = redactTestSecrets(error.stack);
  if (error.value) error.value = redactTestSecrets(error.value);
  if (error.snippet) error.snippet = redactTestSecrets(error.snippet);
  if (error.cause) redactError(error.cause);
}

type Attachments = TestResult["attachments"];

function redactAttachments(attachments: Attachments): void {
  for (const attachment of attachments) {
    if (!attachment.contentType.startsWith("text/")) continue;
    if (attachment.path) redactFile(attachment.path);
    if (attachment.body) attachment.body = Buffer.from(redactTestSecrets(attachment.body.toString("utf8")), "utf8");
  }
}

/** Pasos (títulos de `expect` con mensaje propio, errores y adjuntos), recursivamente. */
function redactStep(step: TestStep): void {
  step.title = redactTestSecrets(step.title);
  if (step.error) redactError(step.error);
  redactAttachments(step.attachments);
  step.steps.forEach(redactStep);
}

function redactOutput(chunks: Array<string | Buffer>): void {
  chunks.forEach((chunk, index) => {
    chunks[index] = redactTestSecrets(typeof chunk === "string" ? chunk : chunk.toString("utf8"));
  });
}

export default class RedactSecretsReporter implements Reporter {
  printsToStdio(): boolean {
    return false;
  }

  // El test no se usa: solo se limpia su resultado.
  onTestEnd(_test: unknown, result: TestResult): void {
    redactAttachments(result.attachments);
    result.errors.forEach(redactError);
    result.steps.forEach(redactStep);
    if (result.error) redactError(result.error);
    redactOutput(result.stdout);
    redactOutput(result.stderr);
  }
}
