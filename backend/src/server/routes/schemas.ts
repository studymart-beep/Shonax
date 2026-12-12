import { z } from "zod";

export const uuidSchema = z.string().uuid("must be a valid UUID");

export const currencySchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{3}$/, "must be a three-letter ISO currency code")
  .transform((value) => value.toUpperCase());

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

export const accountSettingsSchema = z.object({
  payoutCurrency: currencySchema.optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  notificationsEnabled: z.boolean().optional(),
});

const paymentLinkFieldSchema = z.object({
  id: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1).max(80),
  type: z.enum(["text", "email", "tel"]),
  required: z.boolean(),
});

const imageUrlSchema = z
  .string()
  .trim()
  .max(2_048)
  .url("must be a valid absolute URL")
  .refine(
    (value) => /^https?:\/\//i.test(value),
    "must use http or https",
  )
  .nullable()
  .optional();

export const paymentLinkCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(500).nullable().optional(),
  imageUrl: imageUrlSchema,
  amountMinor: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  currency: currencySchema,
  status: z.enum(["active", "disabled"]).default("active"),
  customFields: z.array(paymentLinkFieldSchema).max(10).default([]),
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
    imageUrl: imageUrlSchema,
    amountMinor: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
    currency: currencySchema.optional(),
    status: z.enum(["active", "disabled"]).optional(),
    customFields: z.array(paymentLinkFieldSchema).max(10).optional(),
    collectName: z.boolean().optional(),
    collectEmail: z.boolean().optional(),
    collectPhone: z.boolean().optional(),
    expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
    confirmHistoricalImpact: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "at least one field is required");

export const checkoutSchema = z.object({
  name: z.string().trim().max(120).optional(),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(40).optional(),
  customFields: z
    .record(z.string().trim().min(1).max(40), z.string().max(500))
    .default({}),
  currency: currencySchema,
  fxQuoteId: uuidSchema,
});

export const fxQuoteSchema = z.object({
  linkCode: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[A-Za-z0-9_-]+$/),
  targetCurrency: currencySchema,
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
    defaultCurrency: currencySchema.optional(),
    payoutsEnabled: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "at least one field is required");

export const settlementQuerySchema = z.object({
  ownerId: uuidSchema,
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
  currency: currencySchema.optional(),
});
