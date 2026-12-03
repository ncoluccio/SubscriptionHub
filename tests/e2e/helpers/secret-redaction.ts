/**
 * Ocultación de contraseñas de prueba en los artefactos de Playwright (H2, etapa 4).
 *
 * Cuando un test falla, Playwright escribe `error-context.md` con una instantánea ARIA
 * de la página que incluye el valor de los campos de texto, también los de tipo
 * contraseña (`textbox "Contraseña": <valor>`), y lo adjunta al informe HTML que la CI
 * publica como artefacto. `redactTestSecrets` elimina de un texto:
 *
 * - Las contraseñas generadas por `e2ePassword()` (`pw-<uuid>`), con cualquier sufijo
 *   que les añada un test (p. ej. `-mal`), aparezcan donde aparezcan.
 * - El valor de cualquier campo de la instantánea ARIA cuyo nombre accesible mencione
 *   una contraseña (`Contraseña`, `Confirmar contraseña`, `Nueva contraseña`, `password`),
 *   sea cual sea su valor.
 *
 * Módulo puro (sin dependencias): lo usan el reporter y sus tests unitarios.
 */

export const REDACTED = "[contraseña oculta]";

/** Contraseñas de `e2ePassword()` (`pw-` + UUID) y lo que un test les concatene. */
const E2E_PASSWORD = /pw-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[^\s"'`]*/gi;

/**
 * Línea de la instantánea ARIA (YAML) de un campo con nombre de contraseña y valor:
 * `- textbox "Nueva contraseña" [ref=e12]: valor`. Se conserva todo salvo el valor.
 */
const PASSWORD_FIELD_LINE = /^(\s*- [a-z]+ "[^"\n]*(?:contraseña|password)[^"\n]*"(?: \[[^\]\n]*\])*:)[ \t]*\S.*$/gim;

/** Devuelve el texto sin contraseñas de prueba. */
export function redactTestSecrets(text: string): string {
  return text.replace(PASSWORD_FIELD_LINE, `$1 ${REDACTED}`).replace(E2E_PASSWORD, REDACTED);
}
