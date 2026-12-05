/**
 * Punto de entrada único de Zod en tiempo de ejecución (etapa 9, QA-014). Todo esquema importa
 * `z` desde aquí, nunca desde "zod" directamente (`tests/unit/zod-entry.test.ts` lo comprueba).
 *
 * `jitless: true` desactiva la compilación JIT de los validadores de objetos. Sin ella, Zod 4
 * comprueba al construir el primer `z.object` si puede usar `new Function("")`; la CSP de
 * producción (sin `'unsafe-eval'`, ARCHITECTURE §14.1) lo bloquea y, aunque Zod captura la
 * excepción, el navegador registra una violación de CSP en cada carga de página. Con `jitless`
 * Zod no hace esa comprobación y valida igual (mismo resultado, sin la ruta compilada). Como los
 * módulos ES se evalúan antes que quien los importa, la configuración se aplica antes de crear
 * cualquier esquema, en el cliente y en el servidor.
 */
import { z } from "zod";

z.config({ jitless: true });

export { z };
