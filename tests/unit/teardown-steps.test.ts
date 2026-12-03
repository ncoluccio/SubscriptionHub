/**
 * Regresión H10 (issue #7): los `globalTeardown` de Playwright (E2E y modo dev) no
 * pierden ningún error cuando fallan a la vez la limpieza de cuentas y la revisión del log.
 */
import { describe, expect, it, vi } from "vitest";

import { runTeardownSteps } from "../helpers/teardown-steps";

const fail = (message: string) => () => {
  throw new Error(message);
};

/** Error con el que se rechaza el teardown, comprobando que es un `AggregateError`. */
async function aggregateOf(result: Promise<void>): Promise<AggregateError> {
  const error: unknown = await result.then(
    () => undefined,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(AggregateError);
  if (!(error instanceof AggregateError)) throw new Error("se esperaba un AggregateError");
  return error;
}

describe("runTeardownSteps", () => {
  it("ejecuta todos los pasos en orden y termina sin error si ninguno falla", async () => {
    const calls: string[] = [];

    await expect(
      runTeardownSteps([
        { name: "a", run: () => void calls.push("a") },
        { name: "b", run: async () => void calls.push("b") },
      ]),
    ).resolves.toBeUndefined();

    expect(calls).toEqual(["a", "b"]);
  });

  it("si falla la limpieza, la revisión del log se ejecuta igualmente y se relanza el error original", async () => {
    const original = new Error("limpieza rota");
    const checkLog = vi.fn();

    const result = runTeardownSteps([
      {
        name: "limpieza",
        run: () => {
          throw original;
        },
      },
      { name: "revisión del log", run: checkLog },
    ]);

    await expect(result).rejects.toBe(original);
    expect(checkLog).toHaveBeenCalledTimes(1);
  });

  it("si solo falla la revisión del log, se relanza su error sin cambios", async () => {
    await expect(
      runTeardownSteps([
        { name: "limpieza", run: () => undefined },
        { name: "revisión del log", run: fail("el servidor registró 1 error(es)") },
      ]),
    ).rejects.toThrow(/^el servidor registró 1 error\(es\)$/);
  });

  it("si fallan la limpieza y la revisión del log, el error final incluye los dos", async () => {
    const cleanup = new Error("no se pudieron borrar las cuentas");
    const log = new Error("el servidor registró 2 error(es)");

    const aggregate = await aggregateOf(
      runTeardownSteps([
        {
          name: "limpieza de las cuentas de prueba",
          run: () => {
            throw cleanup;
          },
        },
        {
          name: "revisión del log del servidor E2E",
          run: async () => {
            await Promise.resolve();
            throw log;
          },
        },
      ]),
    );

    expect(aggregate.errors).toEqual([cleanup, log]);
    expect(aggregate.message).toContain("fallaron 2 pasos");
    expect(aggregate.message).toContain("- limpieza de las cuentas de prueba: no se pudieron borrar las cuentas");
    expect(aggregate.message).toContain("- revisión del log del servidor E2E: el servidor registró 2 error(es)");
  });

  it("con tres pasos (teardown del modo dev) ejecuta el último aunque fallen los anteriores", async () => {
    const restore = vi.fn();

    const aggregate = await aggregateOf(
      runTeardownSteps([
        { name: "limpieza", run: fail("uno") },
        { name: "revisión del log", run: fail("dos") },
        { name: "restauración de next-env.d.ts", run: restore },
      ]),
    );

    expect(restore).toHaveBeenCalledTimes(1);
    expect(aggregate.errors).toHaveLength(2);
  });

  it("incluye en el mensaje los valores lanzados que no son Error", async () => {
    const aggregate = await aggregateOf(
      runTeardownSteps([
        {
          name: "a",
          run: () => {
            throw "texto lanzado";
          },
        },
        { name: "b", run: fail("dos") },
      ]),
    );

    expect(aggregate.message).toContain("- a: texto lanzado");
  });
});
