/**
 * Configuración pública de Supabase (URL y clave publicable, protegidas por RLS).
 *
 * Las variables `NEXT_PUBLIC_*` se leen con acceso literal (`process.env.NEXT_PUBLIC_…`)
 * para que Next.js las incruste en el bundle del navegador. Nunca se usa `service_role`.
 */
export interface SupabasePublicEnv {
  url: string;
  publishableKey: string;
}

export interface SupabasePublicEnvSource {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
}

export class MissingSupabaseEnvError extends Error {
  constructor(missing: string[]) {
    super(
      `Falta la configuración de Supabase: ${missing.join(", ")}. Copia .env.example a .env.local y complétalo (README.md, «Puesta en marcha local»).`,
    );
    this.name = "MissingSupabaseEnvError";
  }
}

/** Valida y devuelve la configuración pública de Supabase; lanza si falta algún valor. */
export function getSupabasePublicEnv(
  source: SupabasePublicEnvSource = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  },
): SupabasePublicEnv {
  const url = source.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const publishableKey = source.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";
  const missing = [
    ...(url ? [] : ["NEXT_PUBLIC_SUPABASE_URL"]),
    ...(publishableKey ? [] : ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]),
  ];
  if (missing.length > 0) throw new MissingSupabaseEnvError(missing);
  return { url, publishableKey };
}
