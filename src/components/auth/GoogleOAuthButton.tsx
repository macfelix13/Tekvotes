"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { resolvePortalScopeFromPath } from "@/lib/supabase/portal-scope";

export function GoogleOAuthButton({
  nextPath,
  label = "Continue with Google",
  onError,
}: {
  nextPath: string;
  label?: string;
  onError?: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  const handleGoogleSignIn = async () => {
    setBusy(true);
    try {
      const safeNext =
        nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/org";
      const supabase = createClient(resolvePortalScopeFromPath(safeNext));
      const secureFlag = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `tv_oauth_next=${encodeURIComponent(safeNext)}; Path=/; Max-Age=600; SameSite=Lax${secureFlag}`;

      const callbackUrl = `${window.location.origin}/auth/callback`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl,
          queryParams: {
            prompt: "select_account",
          },
        },
      });
      if (error) {
        onError?.(error.message || "Could not start Google sign-in.");
        setBusy(false);
      }
    } catch {
      onError?.("Could not connect to Google sign-in. Please try again.");
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void handleGoogleSignIn()}
      className="w-full py-2.5 px-4 rounded-xl bg-white border border-[#E2E0D8] hover:border-[#2E269E]/50 hover:bg-[#F7F6F2] text-[#11131C] font-semibold text-xs sm:text-sm transition-all inline-flex items-center justify-center gap-2.5 shadow-2xs disabled:opacity-50 cursor-pointer"
    >
      {busy ? (
        <Loader2 className="w-4 h-4 animate-spin text-[#2E269E]" />
      ) : (
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
      )}
      <span>{busy ? "Redirecting to Google..." : label}</span>
    </button>
  );
}
