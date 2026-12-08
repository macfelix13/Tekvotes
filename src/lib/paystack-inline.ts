declare global {
  interface Window {
    PaystackPop?: new () => {
      resumeTransaction: (
        accessCode: string,
        callbacks?: {
          onSuccess?: (transaction?: { reference?: string }) => void;
          onCancel?: () => void;
          onError?: (error?: { message?: string }) => void;
        },
      ) => void;
    };
  }
}

let inlineScriptPromise: Promise<void> | null = null;

function loadPaystackInlineScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Window unavailable"));
  }
  if (window.PaystackPop) {
    return Promise.resolve();
  }
  if (inlineScriptPromise) {
    return inlineScriptPromise;
  }

  inlineScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://js.paystack.co/v2/inline.js"]',
    );
    if (existing) {
      if (existing.dataset.loaded === "true" && window.PaystackPop) {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Failed to load Paystack script")), {
        once: true,
      });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://js.paystack.co/v2/inline.js";
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = "true";
      resolve();
    };
    script.onerror = () => {
      inlineScriptPromise = null;
      reject(new Error("Failed to load Paystack inline checkout"));
    };
    document.head.appendChild(script);
  });

  return inlineScriptPromise;
}

export async function openPaystackInlineCheckout(params: {
  accessCode?: string | null;
  authorizationUrl?: string | null;
  reference: string;
  onSuccess: (verifiedRef: string) => void;
  onCancel?: () => void;
  onError?: (message: string) => void;
}): Promise<boolean> {
  const accessCode = params.accessCode?.trim();
  if (accessCode) {
    try {
      await loadPaystackInlineScript();
      if (window.PaystackPop) {
        const popup = new window.PaystackPop();
        popup.resumeTransaction(accessCode, {
          onSuccess: (tx) => {
            params.onSuccess(tx?.reference || params.reference);
          },
          onCancel: () => {
            params.onCancel?.();
          },
          onError: (err) => {
            params.onError?.(err?.message || "Payment could not be completed.");
          },
        });
        return true;
      }
    } catch {
      // Fall through to authorizationUrl fallback if inline script is blocked
    }
  }

  if (params.authorizationUrl) {
    window.location.assign(params.authorizationUrl);
    return false;
  }

  params.onError?.("Unable to open card checkout.");
  return false;
}
