export interface SmsSendResult {
  sent: boolean;
  skipped?: boolean;
  messageId?: string;
  error?: string;
}

const ARKESEL_ENDPOINT = "https://sms.arkesel.com/api/v2/sms/send";

/**
 * Normalizes a Ghana phone number to international format without leading '+'
 * (e.g. "0241234567" -> "233241234567", "+233241234567" -> "233241234567").
 */
export function normalizeArkeselRecipient(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return null;

  if (digits.startsWith("233") && digits.length === 12) {
    return digits;
  }
  if (digits.startsWith("0") && digits.length === 10) {
    return `233${digits.slice(1)}`;
  }
  if (digits.length === 9 && /^[235]/.test(digits)) {
    return `233${digits}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  return null;
}

export async function sendArkeselSms(params: {
  to: string | null | undefined;
  message: string;
}): Promise<SmsSendResult> {
  const apiKey = process.env.ARKESEL_API_KEY?.trim();
  if (!apiKey) {
    return { sent: false, skipped: true };
  }

  const recipient = normalizeArkeselRecipient(params.to);
  if (!recipient) {
    return { sent: false, skipped: true, error: "Invalid recipient phone number" };
  }

  const sender = (process.env.ARKESEL_SENDER_ID?.trim() || "TekVotes").slice(0, 11);
  const sandbox = process.env.ARKESEL_SANDBOX?.trim().toLowerCase() === "true";

  try {
    const res = await fetch(ARKESEL_ENDPOINT, {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender,
        message: params.message,
        recipients: [recipient],
        ...(sandbox ? { sandbox: true } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });

    const data = (await res.json().catch(() => null)) as {
      status?: string;
      message?: string;
      data?: Array<{ id?: string }> | { id?: string };
    } | null;

    if (!res.ok || data?.status === "error") {
      return {
        sent: false,
        error: data?.message || `Arkesel HTTP ${res.status}`,
      };
    }

    const msgId = Array.isArray(data?.data) ? data?.data[0]?.id : data?.data?.id;
    return { sent: true, messageId: msgId };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : "Arkesel SMS request failed",
    };
  }
}

export async function sendVoteReceiptSms(params: {
  phone: string | null | undefined;
  reference: string;
  contestantName: string;
  contestantCode: string;
  votes: number;
  eventName: string;
  totalFormatted: string;
  verifyUrl: string;
}): Promise<SmsSendResult> {
  const message =
    `TekVotes: ${params.votes} vote(s) credited for ${params.contestantName} (${params.contestantCode}) ` +
    `in ${params.eventName}. Paid ${params.totalFormatted}. Ref: ${params.reference}. Verify: ${params.verifyUrl}`;
  return sendArkeselSms({ to: params.phone, message });
}

export async function sendTicketPassSms(params: {
  phone: string | null | undefined;
  reference: string;
  eventName: string;
  tierName: string;
  quantity: number;
  passCodes: string[];
  verifyUrl: string;
}): Promise<SmsSendResult> {
  const shown = params.passCodes.slice(0, 3).join(", ");
  const extra = params.passCodes.length > 3 ? ` +${params.passCodes.length - 3} more` : "";
  const message =
    `TekVotes E-Ticket: ${params.quantity}x ${params.tierName} for ${params.eventName}. ` +
    `Pass: ${shown}${extra}. Ref: ${params.reference}. QR: ${params.verifyUrl}`;
  return sendArkeselSms({ to: params.phone, message });
}
