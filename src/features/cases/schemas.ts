import { z } from "zod";

import { ClientDataSchema } from "@/features/clients/schemas";
import { CaseStatus } from "@/generated/prisma/browser";
import {
  optionalText,
  requiredEnum,
  requiredText,
  uniqueUuidArray,
} from "@/lib/validation/form-utils";
import { enumFilterParamSchema, PageQuerySchema } from "@/lib/validation/schemas";

export const CaseListQuerySchema = PageQuerySchema.extend({
  filters: z
    .object({
      status: z.array(z.enum(CaseStatus)).max(10).optional(),
    })
    .optional(),
});

// `?status=` deep-link into a pre-filtered case list. Unknown values are dropped
// so a hand-crafted URL never breaks the page.
export const CaseStatusFilterParamSchema = enumFilterParamSchema(Object.values(CaseStatus));

export const CaseOverviewIdSchema = z.object({
  caseId: z.uuid(),
});

export const CaseCreatePayloadSchema = z.object({
  client_id: z.uuid(),
  case_title: requiredText(255, "Case title"),
  case_type: requiredText(255, "Case type"),
  status: requiredEnum(CaseStatus, "Status"),
  parties_involved: optionalText(2000, "Parties involved"),
  source_consultation_id: z.uuid().optional(),
  assignee_ids: uniqueUuidArray("Assignee").optional(),
});

export const CaseUpdatePayloadSchema = CaseCreatePayloadSchema.omit({ status: true }).extend({
  caseId: z.uuid(),
});

export const CaseStatusChangePayloadSchema = z.object({
  caseId: z.uuid(),
  status: requiredEnum(CaseStatus, "Status"),
  reason: optionalText(2000, "Reason"),
});

export const CaseDeletePayloadSchema = z.object({
  caseId: z.uuid(),
});

const CaseCreateDataSchema = z.object({
  case_title: requiredText(255, "Case title"),
  case_type: requiredText(255, "Case type"),
  status: requiredEnum(CaseStatus, "Status"),
  parties_involved: optionalText(2000, "Parties involved"),
  assignee_ids: uniqueUuidArray("Assignee").optional(),
});

const CaseUpdateDataSchema = z.object({
  case_title: requiredText(255, "Case title"),
  case_type: requiredText(255, "Case type"),
  parties_involved: optionalText(2000, "Parties involved"),
  assignee_ids: uniqueUuidArray("Assignee").optional(),
});

export const CaseWithClientCreatePayloadSchema = z.object({
  client: ClientDataSchema,
  case: CaseCreateDataSchema,
});

export const CaseWithClientUpdatePayloadSchema = z.object({
  case_id: z.uuid(),
  client_id: z.uuid(),
  client: ClientDataSchema,
  case: CaseUpdateDataSchema,
});

export type CaseListQuery = z.infer<typeof CaseListQuerySchema>;
export type CaseListQueryInput = z.input<typeof CaseListQuerySchema>;

export type CaseStatusFilterParam = z.infer<typeof CaseStatusFilterParamSchema>;
export type CaseStatusFilterParamInput = z.input<typeof CaseStatusFilterParamSchema>;

export type CaseOverviewId = z.infer<typeof CaseOverviewIdSchema>;
export type CaseOverviewIdInput = z.input<typeof CaseOverviewIdSchema>;

export type CaseCreatePayload = z.infer<typeof CaseCreatePayloadSchema>;
export type CaseCreatePayloadInput = z.input<typeof CaseCreatePayloadSchema>;

export type CaseUpdatePayload = z.infer<typeof CaseUpdatePayloadSchema>;
export type CaseUpdatePayloadInput = z.input<typeof CaseUpdatePayloadSchema>;

export type CaseStatusChangePayload = z.infer<typeof CaseStatusChangePayloadSchema>;
export type CaseStatusChangePayloadInput = z.input<typeof CaseStatusChangePayloadSchema>;

export type CaseDeletePayload = z.infer<typeof CaseDeletePayloadSchema>;
export type CaseDeletePayloadInput = z.input<typeof CaseDeletePayloadSchema>;

export type CaseWithClientCreatePayload = z.infer<typeof CaseWithClientCreatePayloadSchema>;
export type CaseWithClientCreatePayloadInput = z.input<typeof CaseWithClientCreatePayloadSchema>;

export type CaseWithClientUpdatePayload = z.infer<typeof CaseWithClientUpdatePayloadSchema>;
export type CaseWithClientUpdatePayloadInput = z.input<typeof CaseWithClientUpdatePayloadSchema>;
