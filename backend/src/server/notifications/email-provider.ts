import type { AppConfig } from "../config.js";

/**
 * Minimal transport contract for transactional email.
 *
 * Only the backend may construct a configured provider. API keys and recipient
 * bodies are never returned through the HTTP API or written to logs.
 */
export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export interface EmailProvider {
  readonly name: "none" | "resend";
  readonly configured: boolean;
  send(message: EmailMessage): Promise<{ providerMessageId: string }>;
}

/** Fails closed: no configured account means no claim of delivery. */
export class NoopEmailProvider implements EmailProvider {
  readonly name = "none" as const;
  readonly configured = false;

  async send(): Promise<{ providerMessageId: string }> {
    throw new Error("email_provider_not_configured");
  }
}

export class EmailDeliveryError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "EmailDeliveryError";
  }
}

/**
 * Resend over HTTPS. Deliberately dependency-free so deployments only need the
 * documented environment variables, not an additional SDK update path.
 */
export class ResendEmailProvider implements EmailProvider {
  readonly name = "resend" as const;
  readonly configured = true;

  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly replyTo: string | null,
    private readonly endpoint = "https://api.resend.com/emails",
  ) {}

  async send(message: EmailMessage): Promise<{ providerMessageId: string }> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);

    try {
      const response = await fetch(this.endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: this.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          html: message.html,
          ...(this.replyTo ? { reply_to: this.replyTo } : {}),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        // Do not include the response body: providers can echo submitted data.
        throw new EmailDeliveryError(
          `resend_http_${response.status}`,
          "The email provider rejected the message.",
        );
      }

      const payload = (await response.json()) as { id?: unknown };
      if (typeof payload.id !== "string" || !payload.id) {
        throw new EmailDeliveryError(
          "resend_missing_message_id",
          "The email provider did not confirm delivery with a message id.",
        );
      }

      return { providerMessageId: payload.id };
    } catch (error) {
      if (error instanceof EmailDeliveryError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new EmailDeliveryError("resend_timeout", "The email provider timed out.");
      }
      throw new EmailDeliveryError("resend_transport", "The email provider could not be reached.");
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function createEmailProvider(config: AppConfig): EmailProvider {
  if (!config.notifications.configured) return new NoopEmailProvider();
  return new ResendEmailProvider(
    config.notifications.resendApiKey!,
    config.notifications.from!,
    config.notifications.replyTo,
  );
}
