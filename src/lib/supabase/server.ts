import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import {
  AUTH_SCOPE_HEADER,
  getCookieOptionsForScope,
  type AuthPortalScope,
} from "@/lib/supabase/portal-scope";

export async function createClient(explicitScope?: AuthPortalScope) {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const headerScope = headerStore.get(AUTH_SCOPE_HEADER);
  const scope: AuthPortalScope =
    explicitScope ??
    (headerScope === "admin" || headerScope === "judge" ? headerScope : "default");
  const cookieOptions = getCookieOptionsForScope(scope);

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions,
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, {
                ...options,
                secure: process.env.NODE_ENV === "production",
                sameSite: options?.sameSite ?? "lax",
                path: options?.path ?? "/",
              })
            );
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have middleware refreshing user sessions.
          }
        },
      },
    }
  );
}

/**
 * Service Role Client for trusted backend operations (never expose to client)
 */
export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  if (!serviceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for admin operations");
  }

  // Uses createServerClient with dummy storage because service_role bypasses user cookies
  return createServerClient(supabaseUrl, serviceKey, {
    cookies: {
      getAll: () => [],
      setAll: () => {},
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
