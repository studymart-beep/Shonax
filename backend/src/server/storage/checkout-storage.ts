import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AppConfig } from "../config.js";
import type { Logger } from "../logger.js";

export type SignedCheckoutUpload = {
  bucket: string;
  path: string;
  token: string;
  uploadUrl: string;
};

export interface CheckoutStorage {
  readonly configured: boolean;
  readonly bucket: string;
  createSignedUpload(path: string): Promise<SignedCheckoutUpload>;
  download(path: string): Promise<Buffer>;
  remove(paths: string[]): Promise<void>;
  createSignedDownloadUrl(
    path: string,
    options?: { downloadName?: string; expiresInSeconds?: number },
  ): Promise<string>;
}

/**
 * Supabase Storage adapter used only by the backend service role.
 *
 * Signed upload URLs let guests upload directly without ever seeing the
 * service-role key. The backend still downloads and inspects the bytes before
 * marking an upload verified, and merchant downloads always use short-lived
 * signed URLs created after an ownership check.
 */
export class SupabaseCheckoutStorage implements CheckoutStorage {
  readonly configured = true;
  readonly bucket: string;
  private readonly client: SupabaseClient;
  private readonly supabaseUrl: string;

  constructor(
    config: AppConfig,
    private readonly logger: Logger,
  ) {
    if (!config.supabase.url || !config.supabase.serviceRoleKey) {
      throw new Error("SupabaseCheckoutStorage requires server credentials.");
    }

    this.bucket = config.uploads.bucket;
    this.supabaseUrl = config.supabase.url.replace(/\/+$/, "");
    this.client = createClient(
      config.supabase.url,
      config.supabase.serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
        global: {
          headers: { "X-Client-Info": "shonax-backend/0.1.0" },
        },
      },
    );
  }

  private absoluteSignedUrl(path: string): string {
    if (/^https?:\/\//i.test(path)) return path;
    return `${this.supabaseUrl}/storage/v1/${path.replace(/^\/+/, "")}`;
  }

  async createSignedUpload(path: string): Promise<SignedCheckoutUpload> {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUploadUrl(path);

    if (error || !data) {
      this.logger.error({ err: error }, "Signed upload URL creation failed");
      throw new Error("The secure upload could not be authorized.");
    }

    return {
      bucket: this.bucket,
      path: data.path,
      token: data.token,
      uploadUrl: this.absoluteSignedUrl(data.signedUrl),
    };
  }

  async download(path: string): Promise<Buffer> {
    const { data, error } = await this.client.storage.from(this.bucket).download(path);
    if (error || !data) {
      this.logger.error({ err: error }, "Uploaded file download failed");
      throw new Error("The uploaded file could not be verified.");
    }
    return Buffer.from(await data.arrayBuffer());
  }

  async remove(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    const { error } = await this.client.storage.from(this.bucket).remove(paths);
    if (error) {
      this.logger.error({ err: error }, "Uploaded file cleanup failed");
      throw new Error("The uploaded files could not be removed.");
    }
  }

  async createSignedDownloadUrl(
    path: string,
    options: { downloadName?: string; expiresInSeconds?: number } = {},
  ): Promise<string> {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUrl(path, options.expiresInSeconds ?? 300, {
        download: options.downloadName,
      });

    if (error || !data?.signedUrl) {
      this.logger.error({ err: error }, "Signed download URL creation failed");
      throw new Error("A secure file link could not be created.");
    }

    return this.absoluteSignedUrl(data.signedUrl);
  }
}
