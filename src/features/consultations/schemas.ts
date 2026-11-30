import { z } from "zod";

import { ClientDataSchema } from "@/features/clients/schemas";
import { CaseStatus, ConsultationStatus } from "@/generated/prisma/browser";
import {
  optionalText,
  requiredEnum,
  requiredText,
  uniqueUuidArray,
} from "@/lib/validation/form-utils";
import { enumFilterParamSchema, PageQuerySchema } from "@/lib/validation/schemas";

export const ConsultationListQuerySchema = PageQuerySchema.extend({
  filters: z
    .object({
      status: z.array(z.enum(ConsultationStatus)).max(10).optional(),
    })
    .optional(),
});

// `?status=` deep-link into a pre-filtered consultation list. Unknown values are
// dropped so a hand-crafted URL never breaks the page.
export const ConsultationStatusFilterParamSchema = enumFilterParamSchema(
  Object.values(ConsultationStatus),
);

export const ConsultationOverviewIdSchema = z.object({
  consultationId: z.uuid(),
});

const ConsultationCreateStatusSchema = z.enum([
  ConsultationStatus.Scheduled,
  ConsultationStatus.Completed,
]);

export const ConsultationCreatePayloadSchema = z.object({
  client_id: z.uuid(),
  concern: requiredText(500, "Concern"),
  booking_datetime: z.coerce.date(),
  status: ConsultationCreateStatusSchema,
  assignee_ids: uniqueUuidArray("Assignee").optional(),
});

export const ConsultationUpdatePayloadSchema = z.object({
  consultationId: z.uuid(),
  client_id: z.uuid(),
  concern: requiredText(500, "Concern"),
  booking_datetime: z.coerce.date(),
  assignee_ids: uniqueUuidArray("Assignee").optional(),
});

export const ConsultationDeletePayloadSchema = z.object({
  consultationId: z.uuid(),
});

const ConsultationCreateDataSchema = z.object({
  concern: requiredText(500, "Concern"),
  booking_datetime: z.coerce.date(),
  status: ConsultationCreateStatusSchema,
  assignee_ids: uniqueUuidArray("Assignee").optional(),
});

const ConsultationUpdateDataSchema = z.object({
  concern: requiredText(500, "Concern"),
  booking_datetime: z.coerce.date(),
  assignee_ids: uniqueUuidArray("Assignee").optional(),
});

export const ConsultationStatusChangePayloadSchema = z.object({
  consultationId: z.uuid(),
  status: requiredEnum(ConsultationStatus, "Status"),
  reason: optionalText(2000, "Reason"),
});

export const AcceptConsultationWithCasePayloadSchema = z.object({
  consultationId: z.uuid(),
  case_title: requiredText(255, "Case title"),
  case_type: requiredText(255, "Case type"),
  status: requiredEnum(CaseStatus, "Status"),
  parties_involved: optionalText(2000, "Parties involved"),
  assignee_ids: uniqueUuidArray("Assignee").optional(),
});

export const ConsultationWithClientCreatePayloadSchema = z.object({
  client: ClientDataSchema,
  consultation: ConsultationCreateDataSchema,
});

export const ConsultationWithClientUpdatePayloadSchema = z.object({
  consultation_id: z.uuid(),
  client_id: z.uuid(),
  client: ClientDataSchema,
  consultation: ConsultationUpdateDataSchema,
});

export type ConsultationListQuery = z.infer<typeof ConsultationListQuerySchema>;
export type ConsultationListQueryInput = z.input<typeof ConsultationListQuerySchema>;

export type ConsultationStatusFilterParam = z.infer<typeof ConsultationStatusFilterParamSchema>;
export type ConsultationStatusFilterParamInput = z.input<
  typeof ConsultationStatusFilterParamSchema
>;

export type ConsultationOverviewId = z.infer<typeof ConsultationOverviewIdSchema>;
export type ConsultationOverviewIdInput = z.input<typeof ConsultationOverviewIdSchema>;

export type ConsultationCreatePayload = z.infer<typeof ConsultationCreatePayloadSchema>;
export type ConsultationCreatePayloadInput = z.input<typeof ConsultationCreatePayloadSchema>;

export type ConsultationUpdatePayload = z.infer<typeof ConsultationUpdatePayloadSchema>;
export type ConsultationUpdatePayloadInput = z.input<typeof ConsultationUpdatePayloadSchema>;

export type ConsultationDeletePayload = z.infer<typeof ConsultationDeletePayloadSchema>;
export type ConsultationDeletePayloadInput = z.input<typeof ConsultationDeletePayloadSchema>;

export type ConsultationStatusChangePayload = z.infer<typeof ConsultationStatusChangePayloadSchema>;
export type ConsultationStatusChangePayloadInput = z.input<
  typeof ConsultationStatusChangePayloadSchema
>;

export type AcceptConsultationWithCasePayload = z.infer<
  typeof AcceptConsultationWithCasePayloadSchema
>;
export type AcceptConsultationWithCasePayloadInput = z.input<
  typeof AcceptConsultationWithCasePayloadSchema
>;

export type ConsultationWithClientCreatePayload = z.infer<
  typeof ConsultationWithClientCreatePayloadSchema
>;
export type ConsultationWithClientCreatePayloadInput = z.input<
  typeof ConsultationWithClientCreatePayloadSchema
>;

export type ConsultationWithClientUpdatePayload = z.infer<
  typeof ConsultationWithClientUpdatePayloadSchema
>;
export type ConsultationWithClientUpdatePayloadInput = z.input<
  typeof ConsultationWithClientUpdatePayloadSchema
>;
