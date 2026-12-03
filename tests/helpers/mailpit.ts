/**
 * Acceso a Mailpit, el servidor de correo de pruebas incluido en el Supabase LOCAL
 * (`npx supabase start`, http://127.0.0.1:54324). Supabase Auth entrega ahí los
 * correos reales de confirmación y de recuperación; los tests de integración y E2E
 * los leen para seguir el enlace, sin servicios externos de correo ni service_role.
 *
 * Solo se admite un Mailpit en una dirección de loopback (nunca un servicio remoto).
 * API usada: `GET /api/v1/search`, `GET /api/v1/message/{ID}`, `DELETE /api/v1/messages`.
 */
import type { EnvSource } from "./test-env";

export const DEFAULT_MAILPIT_URL = "http://127.0.0.1:54324";

const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Ruta del callback de los enlaces de Supabase Auth (plantillas de `supabase/templates`). */
const AUTH_LINK_PATH = "/auth/confirm";

export class MailpitConfigError extends Error {
  constructor(reason: string) {
    super(`Mailpit no disponible para las pruebas: ${reason}`);
    this.name = "MailpitConfigError";
  }
}

/**
 * URL de Mailpit: `MAILPIT_URL` (de `npx supabase status -o env`) o el puerto por
 * defecto del Supabase local. Rechaza cualquier destino que no sea loopback.
 */
export function resolveMailpitUrl(env: EnvSource): string {
  const raw = env.MAILPIT_URL?.trim() || DEFAULT_MAILPIT_URL;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new MailpitConfigError(`MAILPIT_URL no es una URL válida (${raw}).`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new MailpitConfigError(`MAILPIT_URL debe usar http o https (${raw}).`);
  }
  if (!LOOPBACK_HOSTNAMES.has(url.hostname)) {
    throw new MailpitConfigError(
      `MAILPIT_URL debe apuntar al Mailpit del Supabase local (localhost, 127.0.0.1 o [::1]), no a ${url.hostname}.`,
    );
  }
  return url.origin;
}

export interface MailpitMessage {
  id: string;
  subject: string;
  html: string;
}

export interface AuthEmailLink {
  /** URL completa del enlace (`http://localhost:3000/auth/confirm?token_hash=…`). */
  url: string;
  tokenHash: string;
  type: string;
}

const HTML_ENTITIES: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&#39;": "'", "&lt;": "<", "&gt;": ">" };

function decodeHtmlAttribute(value: string): string {
  return value.replace(/&(?:amp|quot|#39|lt|gt);/g, (entity) => HTML_ENTITIES[entity] ?? entity);
}

/**
 * El enlace del correo usa la Site URL de Supabase Auth (`auth.site_url` de
 * `supabase/config.jsonc`, `http://localhost:3000` en local), no la del servidor de la
 * suite. Cuando los E2E corren en otro puerto (`E2E_BASE_URL`, p. ej. 3201, para convivir
 * con un `npm run dev` en el 3000), abrirlo tal cual llevaría la confirmación a lo que
 * escuche en el 3000 (el servidor de desarrollo, con `.env.local`) o a ninguna parte. Esta
 * función conserva la ruta y la query del enlace (`/auth/confirm?token_hash=…`) y cambia
 * solo el origen por el del servidor de la suite. Si coinciden (CI), no cambia nada.
 */
export function rebaseAuthLink(link: string, baseURL: string): string {
  const source = new URL(link);
  if (source.pathname !== AUTH_LINK_PATH) {
    throw new Error("Solo se reubican enlaces de Supabase Auth a /auth/confirm.");
  }
  return new URL(`${source.pathname}${source.search}`, new URL(baseURL).origin).toString();
}

/** Extrae el enlace de Supabase Auth (`/auth/confirm?token_hash=…&type=…`) del HTML de un correo. */
export function extractAuthLink(html: string): AuthEmailLink {
  for (const match of html.matchAll(/href\s*=\s*"([^"]*)"/gi)) {
    const href = decodeHtmlAttribute(match[1] ?? "");
    let url: URL;
    try {
      url = new URL(href);
    } catch {
      continue;
    }
    const tokenHash = url.searchParams.get("token_hash");
    const type = url.searchParams.get("type");
    if (url.pathname === AUTH_LINK_PATH && tokenHash && type) return { url: url.toString(), tokenHash, type };
  }
  throw new Error("El correo no contiene un enlace de Supabase Auth a /auth/confirm con token_hash y type.");
}

interface SearchResponse {
  messages: { ID: string; Subject: string }[];
}

interface MessageResponse {
  ID: string;
  Subject: string;
  HTML: string;
}

function isSearchResponse(value: unknown): value is SearchResponse {
  return typeof value === "object" && value !== null && "messages" in value && Array.isArray(value.messages);
}

function isMessageResponse(value: unknown): value is MessageResponse {
  return (
    typeof value === "object" &&
    value !== null &&
    "ID" in value &&
    typeof value.ID === "string" &&
    "Subject" in value &&
    typeof value.Subject === "string" &&
    "HTML" in value &&
    typeof value.HTML === "string"
  );
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Mailpit respondió ${response.status} a ${new URL(url).pathname}`);
  return response.json();
}

export interface WaitForEmailOptions {
  /** Texto que debe contener el asunto (p. ej. "Confirma" o "Restablece"). */
  subjectIncludes: string;
  /** Tiempo máximo de espera (por defecto 20 s). */
  timeoutMs?: number;
  /** IDs de mensajes ya vistos que hay que ignorar (p. ej. un correo anterior del mismo tipo). */
  excludeIds?: readonly string[];
}

/**
 * Espera (sondeando Mailpit hasta un plazo máximo, sin esperas fijas) al correo más
 * reciente dirigido a `to` cuyo asunto contenga `subjectIncludes`.
 */
export async function waitForEmail(
  mailpitUrl: string,
  to: string,
  options: WaitForEmailOptions,
): Promise<MailpitMessage> {
  const deadline = Date.now() + (options.timeoutMs ?? 20_000);
  const query = new URLSearchParams({ query: `to:"${to}"`, limit: "20" });
  const excluded = new Set(options.excludeIds ?? []);

  while (Date.now() < deadline) {
    const result = await getJson(`${mailpitUrl}/api/v1/search?${query.toString()}`);
    if (!isSearchResponse(result)) throw new Error("Respuesta inesperada de la búsqueda de Mailpit.");
    // Mailpit devuelve los mensajes del más reciente al más antiguo.
    const found = result.messages.find(
      (message) => message.Subject.includes(options.subjectIncludes) && !excluded.has(message.ID),
    );
    if (found) {
      const message = await getJson(`${mailpitUrl}/api/v1/message/${encodeURIComponent(found.ID)}`);
      if (!isMessageResponse(message)) throw new Error("Respuesta inesperada al leer un mensaje de Mailpit.");
      return { id: message.ID, subject: message.Subject, html: message.HTML };
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`No ha llegado a Mailpit ningún correo "${options.subjectIncludes}" para ${to}.`);
}

/** Borra de Mailpit los mensajes indicados (limpieza de cada test). */
export async function deleteEmails(mailpitUrl: string, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const response = await fetch(`${mailpitUrl}/api/v1/messages`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ IDs: ids }),
  });
  if (!response.ok) throw new Error(`Mailpit respondió ${response.status} al borrar mensajes.`);
}
