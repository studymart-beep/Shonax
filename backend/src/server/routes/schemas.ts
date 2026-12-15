import { z } from "zod";
import {
  CHECKOUT_UPLOAD_MIME_TYPES,
  CURRENCY_DISPLAY_PREFERENCES,
  DATE_FORMATS,
  PAYMENT_LINK_FIELD_TYPES,
  PAYMENT_REPORT_FORMATS,
  PAYMENT_STATUSES,
  SUPPORTED_LANGUAGES,
  THEME_PREFERENCES,
} from "../../contracts/index.js";

export const uuidSchema = z.string().uuid("must be a valid UUID");

export const currencySchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{3}$/, "must be a three-letter ISO currency code")
  .transform((value) => value.toUpperCase());

/** SHONAX operates in Naira only; anything else is rejected safely. */
export const platformCurrencySchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .refine((value) => value === "NGN", {
    message: "SHONAX only accepts Nigerian Naira (NGN).",
  });

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  search: z.string().trim().min(1).max(100).optional(),
  status: z.string().trim().min(1).max(40).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

export const revenueRangeSchema = z.enum(["daily", "weekly", "monthly"]);

export const dashboardQuerySchema = z.object({
  range: revenueRangeSchema.default("daily"),
  currency: currencySchema.optional(),
});

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(1).max(40),
  businessName: z.string().trim().max(120).nullable().optional(),
});

export const notificationPreferencesSchema = z.object({
  successfulPayments: z.boolean().optional(),
  failedPayments: z.boolean().optional(),
  pendingPayments: z.boolean().optional(),
  paymentLinkActivity: z.boolean().optional(),
  accountUpdates: z.boolean().optional(),
  securityAlerts: z.boolean().optional(),
  payoutAccount: z.boolean().optional(),
  email: z.boolean().optional(),
  inApp: z.boolean().optional(),
});

const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(
    (value) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: value });
        return true;
      } catch {
        return false;
      }
    },
    { message: "must be a valid IANA timezone" },
  );

export const accountSettingsSchema = z.object({
  payoutCurrency: platformCurrencySchema.optional(),
  timezone: timezoneSchema.optional(),
  theme: z.enum(THEME_PREFERENCES).optional(),
  language: z.enum(SUPPORTED_LANGUAGES).optional(),
  country: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/, "must be a two-letter ISO country code")
    .transform((value) => value.toUpperCase())
    .optional(),
  dateFormat: z.enum(DATE_FORMATS).optional(),
  currencyDisplay: z.enum(CURRENCY_DISPLAY_PREFERENCES).optional(),
  notificationsEnabled: z.boolean().optional(),
  notificationPreferences: notificationPreferencesSchema.optional(),
});

const paymentLinkFieldTypeSchema = z.enum(PAYMENT_LINK_FIELD_TYPES);
const uploadMimeSchema = z.enum(CHECKOUT_UPLOAD_MIME_TYPES);

const optionListSchema = z
  .array(z.string().trim().min(1).max(100))
  .max(50)
  .transform((options) => [...new Set(options)]);

const paymentLinkFieldSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .regex(/^[A-Za-z0-9_-]+$/, "field ids may contain letters, numbers, _ and -"),
    label: z.string().trim().min(1).max(120),
    type: paymentLinkFieldTypeSchema,
    required: z.boolean(),
    description: z.string().trim().max(400).optional(),
    placeholder: z.string().trim().max(120).optional(),
    options: optionListSchema.optional(),
    allowedFileTypes: z.array(uploadMimeSchema).min(1).max(4).optional(),
    maxFileSizeMb: z.number().int().min(1).max(10).optional(),
    minLength: z.number().int().min(0).max(4_000).optional(),
    maxLength: z.number().int().min(1).max(4_000).optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
  })
  .superRefine((field, context) => {
    const optionType =
      field.type === "select" || field.type === "radio" || field.type === "checkbox";

    if (optionType && (!field.options || field.options.length === 0)) {
      context.addIssue({
        code: "custom",
        path: ["options"],
        message: "Add at least one option for dropdown, multiple-choice and checkbox fields.",
      });
    }

    if (!optionType && field.options && field.options.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["options"],
        message: "Options are only valid for dropdown, multiple-choice and checkbox fields.",
      });
    }

    if (field.type !== "file") {
      if (field.allowedFileTypes || field.maxFileSizeMb !== undefined) {
        context.addIssue({
          code: "custom",
          path: ["allowedFileTypes"],
          message: "File settings are only valid for upload fields.",
        });
      }
    }

    if (
      field.minLength !== undefined &&
      field.maxLength !== undefined &&
      field.minLength > field.maxLength
    ) {
      context.addIssue({
        code: "custom",
        path: ["minLength"],
        message: "The minimum length cannot exceed the maximum length.",
      });
    }

    if (field.min !== undefined && field.max !== undefined && field.min > field.max) {
      context.addIssue({
        code: "custom",
        path: ["min"],
        message: "The minimum value cannot exceed the maximum value.",
      });
    }
  });

export const paymentLinkFieldsSchema = z
  .array(paymentLinkFieldSchema)
  .max(40)
  .superRefine((fields, context) => {
    const ids = new Set<string>();
    for (const [index, field] of fields.entries()) {
      if (ids.has(field.id)) {
        context.addIssue({
          code: "custom",
          path: [index, "id"],
          message: "Field IDs must be unique.",
        });
      }
      ids.add(field.id);
    }
  });


export const paymentLinkCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(500).nullable().optional(),
  amountMinor: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  currency: platformCurrencySchema,
  status: z.enum(["active", "disabled"]).default("active"),
  customFields: paymentLinkFieldsSchema.default([]),
  collectName: z.boolean().default(true),
  collectEmail: z.boolean().default(true),
  collectPhone: z.boolean().default(false),
  expiresAt: z
    .string()
    .datetime({ offset: true })
    .nullable()
    .optional()
    .refine(
      (value) => !value || new Date(value).getTime() > Date.now(),
      "expiresAt must be in the future",
    ),
});

export const paymentLinkUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    amountMinor: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
    currency: currencySchema.optional(),
    status: z.enum(["active", "disabled"]).optional(),
    customFields: paymentLinkFieldsSchema.optional(),
    collectName: z.boolean().optional(),
    collectEmail: z.boolean().optional(),
    collectPhone: z.boolean().optional(),
    expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
    confirmHistoricalImpact: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "at least one field is required");

export const registrationAttemptSchema = z.object({
  email: z.string().trim().email().max(254),
});

export const checkoutSchema = z.object({
  name: z.string().trim().max(120).optional(),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(40).optional(),
  customFields: z
    .record(
      z.string().trim().min(1).max(60),
      z.union([z.string().max(4_000), z.array(z.string().max(200)).max(50)]),
    )
    .default({}),
  uploads: z
    .record(z.string().trim().min(1).max(60), uuidSchema)
    .default({}),
  currency: platformCurrencySchema,
  fxQuoteId: uuidSchema,
});

export const uploadAuthorizationSchema = z.object({
  fieldId: z.string().trim().min(1).max(60),
  fileName: z.string().trim().min(1).max(180),
  contentType: z.string().trim().min(1).max(120).transform((value) => value.toLowerCase()),
  sizeBytes: z.number().int().min(1).max(25 * 1024 * 1024),
});

export const uploadCompleteParamsSchema = z.object({
  code: z.string().trim().min(3).max(80).regex(/^[A-Za-z0-9_-]+$/),
  uploadId: uuidSchema,
});

export const fxQuoteSchema = z.object({
  linkCode: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[A-Za-z0-9_-]+$/),
  targetCurrency: platformCurrencySchema,
});

export const paymentReferenceParamsSchema = z.object({
  reference: z
    .string()
    .trim()
    .min(8)
    .max(80)
    .regex(/^[A-Za-z0-9._:-]+$/),
});

export const reportQuerySchema = z.object({
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
  currency: currencySchema.optional(),
});

export const adminUserUpdateSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120).optional(),
    businessName: z.string().trim().max(120).nullable().optional(),
    accountType: z.enum(["individual", "business"]).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "at least one field is required");

export const disputeUpdateSchema = z.object({
  status: z.enum(["open", "under_review", "won", "lost", "closed"]),
});

export const refundCreateSchema = z.object({
  reference: z.string().trim().min(1).max(80),
  amountMinor: z.number().int().min(1),
  reason: z.string().trim().max(200).nullable().optional(),
});

export const platformSettingsSchema = z
  .object({
    commissionRateBps: z.number().int().min(0).max(10_000).optional(),
    defaultCurrency: platformCurrencySchema.optional(),
    payoutsEnabled: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "at least one field is required");

export const settlementQuerySchema = z.object({
  ownerId: uuidSchema,
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
  currency: platformCurrencySchema.optional(),
});

export const adminPaymentLinkQuerySchema = paginationSchema.extend({
  ownerId: uuidSchema.optional(),
});

export const adminAuditQuerySchema = paginationSchema.extend({
  action: z.string().trim().min(1).max(120).optional(),
  actorId: uuidSchema.optional(),
  actorRole: z.string().trim().min(1).max(40).optional(),
  resourceType: z.string().trim().min(1).max(60).optional(),
});

export const paymentReportExportSchema = z.object({
  format: z.enum(PAYMENT_REPORT_FORMATS),
  statuses: z
    .array(z.enum(PAYMENT_STATUSES))
    .min(1, "Select at least one payment status.")
    .max(PAYMENT_STATUSES.length),
  customerFields: z
    .array(z.string().trim().min(1).max(120))
    .max(100)
    .default([]),
  transactionColumns: z
    .array(z.string().trim().min(1).max(60))
    .max(20)
    .default([]),
});
