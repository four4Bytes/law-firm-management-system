import { z } from "zod";

import { requiredText } from "@/lib/validation/form-utils";
import { exactlyOneOf } from "@/lib/validation/schemas";

export const NoteCreatePayloadSchema = z
  .object({
    content: requiredText(10000, "Content"),
    case_id: z.uuid().nullable().optional(),
    consultation_id: z.uuid().nullable().optional(),
    task_id: z.uuid().nullable().optional(),
  })
  .refine((data) => exactlyOneOf(data, ["case_id", "consultation_id", "task_id"]), {
    message: "Provide exactly one of case_id, consultation_id, or task_id",
  });

export const NoteUpdatePayloadSchema = z.object({
  noteId: z.uuid(),
  content: requiredText(10000, "Content"),
});

export const NoteIdSchema = z.object({
  noteId: z.uuid(),
});

export const TaskNotesListQuerySchema = z.object({
  taskId: z.uuid(),
  search: z.string().trim().max(500).optional().default(""),
  cursor: z.uuid().optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const CaseNotesListQuerySchema = z.object({
  caseId: z.uuid(),
  search: z.string().trim().max(500).optional().default(""),
  cursor: z.uuid().optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const ConsultationNotesListQuerySchema = z.object({
  consultationId: z.uuid(),
  search: z.string().trim().max(500).optional().default(""),
  cursor: z.uuid().optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export type NoteCreatePayload = z.infer<typeof NoteCreatePayloadSchema>;
export type NoteCreatePayloadInput = z.input<typeof NoteCreatePayloadSchema>;

export type NoteUpdatePayload = z.infer<typeof NoteUpdatePayloadSchema>;
export type NoteUpdatePayloadInput = z.input<typeof NoteUpdatePayloadSchema>;

export type NoteId = z.infer<typeof NoteIdSchema>;
export type NoteIdInput = z.input<typeof NoteIdSchema>;

export type TaskNotesListQuery = z.infer<typeof TaskNotesListQuerySchema>;
export type TaskNotesListQueryInput = z.input<typeof TaskNotesListQuerySchema>;

export type CaseNotesListQuery = z.infer<typeof CaseNotesListQuerySchema>;
export type CaseNotesListQueryInput = z.input<typeof CaseNotesListQuerySchema>;

export type ConsultationNotesListQuery = z.infer<typeof ConsultationNotesListQuerySchema>;
export type ConsultationNotesListQueryInput = z.input<typeof ConsultationNotesListQuerySchema>;
