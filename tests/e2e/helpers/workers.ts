/**
 * Número de workers de Playwright en local (H1, etapa 4). La CI usa siempre 1.
 *
 * Medición en esta máquina (8 CPU, Windows, Supabase en Docker, `next start` único):
 * con 4 workers el login (Server Action + render de `/dashboard`) tardaba p50 2,6 s y
 * hasta 6–7 s, con retrasos del bucle de eventos del servidor de hasta 1 s, y la suite
 * entera ~2 min; con 2 workers, p50 0,35 s, máximo < 1 s y la suite ~1,2 min (más rápida).
 * Supabase Auth respondía en ~0,2 s en ambos casos: el cuello de botella es la contención
 * de la máquina, no la aplicación. Por eso el valor por defecto local es 2.
 *
 * Se puede cambiar con `E2E_WORKERS` (entero positivo) en el entorno o en `.env.test.local`.
 */
export const DEFAULT_LOCAL_E2E_WORKERS = 2;

/** Variable de entorno que fija el número de workers locales de los E2E. */
export const E2E_WORKERS_ENV = "E2E_WORKERS";

/** Workers locales: `E2E_WORKERS` si es un entero positivo; vacío = valor por defecto. */
export function resolveLocalE2EWorkers(value: string | undefined): number {
  const raw = value?.trim() ?? "";
  if (raw === "") return DEFAULT_LOCAL_E2E_WORKERS;
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new Error(`${E2E_WORKERS_ENV} debe ser un entero positivo (recibido: "${raw}").`);
  }
  return Number(raw);
}
