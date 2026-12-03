/**
 * Ejecución de los pasos de un `globalTeardown` de Playwright sin perder errores (H10,
 * issue #7). Con `try { a() } finally { b() }`, si fallan `a` y `b`, el error de `b`
 * sustituye al de `a` y la causa original (p. ej. la limpieza de cuentas) desaparece.
 *
 * `runTeardownSteps` ejecuta todos los pasos en orden aunque alguno falle y, al final:
 * - si no falla ninguno, termina sin error;
 * - si falla uno, relanza ese mismo error (sin cambios);
 * - si fallan varios, lanza un `AggregateError` con todos ellos en `errors` y un mensaje
 *   que incluye el nombre y el mensaje de cada paso (Playwright solo muestra el mensaje
 *   y la pila del error, no los errores agregados).
 *
 * Módulo puro (sin dependencias): lo usan los teardowns de `tests/e2e/` y `tests/dev/`
 * y sus tests unitarios.
 */

export interface TeardownStep {
  /** Nombre del paso para el mensaje combinado (p. ej. «limpieza de cuentas»). */
  name: string;
  run: () => void | Promise<void>;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function runTeardownSteps(steps: readonly TeardownStep[]): Promise<void> {
  const failures: { name: string; error: unknown }[] = [];
  for (const step of steps) {
    try {
      await step.run();
    } catch (error) {
      failures.push({ name: step.name, error });
    }
  }

  if (failures.length === 1) throw failures[0]?.error;
  if (failures.length > 1) {
    const detail = failures.map(({ name, error }) => `- ${name}: ${describeError(error)}`).join("\n");
    throw new AggregateError(
      failures.map(({ error }) => error),
      `[teardown] fallaron ${failures.length} pasos:\n${detail}`,
    );
  }
}
