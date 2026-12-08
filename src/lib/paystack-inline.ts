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

export function preloadPaystackInlineScript(): Promise<void> {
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
      existing.addEventListener(
        "load",
        () => {
          existing.dataset.loaded = "true";
          resolve();
        },
        { once: true },
      );
      existing.addEventListener(
        "error",
        () => {
          inlineScriptPromise = null;
          reject(new Error("Failed to load Paystack script"));
        },
        { once: true },
      );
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
  reference: string;
  onSuccess: (verifiedRef: string) => void;
  onCancel?: () => void;
  onError?: (message: string) => void;
}): Promise<boolean> {
  const accessCode = params.accessCode?.trim();
  if (!accessCode) {
    params.onError?.("Missing payment access code. Please try again.");
    return false;
  }

  try {
    await preloadPaystackInlineScript();
    if (!window.PaystackPop) {
      params.onError?.(
        "Card payment modal could not load (js.paystack.co may be blocked by an adblocker). Please allow it or use Mobile Money.",
      );
      return false;
    }

    const popup = new window.PaystackPop();
    popup.resumeTransaction(accessCode, {
      onSuccess: (tx) => {
        params.onSuccess(tx?.reference || params.reference);
      },
      onCancel: () => {
        params.onCancel?.();
      },
      onError: (err) => {
        params.onError?.(err?.message || "Card payment could not be completed.");
      },
    });
    return true;
  } catch (err) {
    params.onError?.(
      err instanceof Error
        ? err.message
        : "Card payment modal could not open. Please disable adblockers or use Mobile Money.",
    );
    return false;
  }
}
