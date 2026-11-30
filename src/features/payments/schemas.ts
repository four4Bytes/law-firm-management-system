import { z } from "zod";

import { PaymentStatus } from "@/generated/prisma/browser";
import { optionalText, positiveNumber, requiredEnum } from "@/lib/validation/form-utils";
import { exactlyOneOf, SortQuerySchema } from "@/lib/validation/schemas";

export const PaymentListQuerySchema = z.object({
  caseId: z.uuid().optional(),
  consultationId: z.uuid().optional(),
  search: z.string().trim().max(500).optional().default(""),
  cursor: z.uuid().optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
  sort: SortQuerySchema.optional(),
  filters: z
    .object({
      status: z.array(z.enum(PaymentStatus)).max(10).optional(),
    })
    .optional(),
});

export const PaymentIdSchema = z.object({
  paymentId: z.uuid(),
});

export const PaymentCreatePayloadSchema = z
  .object({
    amount: positiveNumber(9999999999.99, "Amount"),
    payment_date: z.coerce.date(),
    status: requiredEnum(PaymentStatus, "Status"),
    payment_method: optionalText(100, "Payment method", true),
    receipt_number: optionalText(100, "Receipt number", true),
    case_id: z.uuid().nullable().optional(),
    consultation_id: z.uuid().nullable().optional(),
  })
  .refine((data) => exactlyOneOf(data, ["case_id", "consultation_id"]), {
    message: "Provide exactly one of case_id or consultation_id",
  });

export const PaymentUpdatePayloadSchema = z.object({
  paymentId: z.uuid(),
  amount: positiveNumber(9999999999.99, "Amount"),
  payment_date: z.coerce.date(),
  status: requiredEnum(PaymentStatus, "Status"),
  payment_method: optionalText(100, "Payment method", true),
  receipt_number: optionalText(100, "Receipt number", true),
});

export type PaymentListQuery = z.infer<typeof PaymentListQuerySchema>;
export type PaymentListQueryInput = z.input<typeof PaymentListQuerySchema>;

export type PaymentId = z.infer<typeof PaymentIdSchema>;
export type PaymentIdInput = z.input<typeof PaymentIdSchema>;

export type PaymentCreatePayload = z.infer<typeof PaymentCreatePayloadSchema>;
export type PaymentCreatePayloadInput = z.input<typeof PaymentCreatePayloadSchema>;

export type PaymentUpdatePayload = z.infer<typeof PaymentUpdatePayloadSchema>;
export type PaymentUpdatePayloadInput = z.input<typeof PaymentUpdatePayloadSchema>;
