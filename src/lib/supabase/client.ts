import { createBrowserClient } from "@supabase/ssr";
import {
  getCookieOptionsForScope,
  resolvePortalScopeFromPath,
  type AuthPortalScope,
} from "@/lib/supabase/portal-scope";

export function createClient(explicitScope?: AuthPortalScope) {
  const scope =
    explicitScope ??
    (typeof window !== "undefined"
      ? resolvePortalScopeFromPath(window.location.pathname)
      : "default");
  const cookieOptions = getCookieOptionsForScope(scope);

  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions,
      isSingleton: false,
    }
  );
}
