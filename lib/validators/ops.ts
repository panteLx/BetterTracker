import { z } from "zod";

export const opsSearchQuerySchema = z.object({
  q: z.string().trim().max(100).default(""),
  hideHybrid: z.enum(["1", "0"]).default("0"),
  hideNo115b: z.enum(["1", "0"]).default("0"),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

const opsYear = z.coerce.number().int().min(2000).max(2100);

export const opsHistoryQuerySchema = z.object({ code: z.string().trim().min(1).max(20) });
export const opsChangesQuerySchema = z.object({ year: opsYear });
export const opsUploadModeSchema = z.enum(["preview", "apply"]);

const code = z.string().trim().regex(/^\d{1,10}$/);

export const opsFixedCodesSchema = z
  .object({
    letterPost: code,
    letterFax: code,
    flatUnder60: code,
    flatFrom60: code,
  })
  .strict();

export const opsFavoriteSchema = z
  .object({
    opsCode: z.string().trim().min(1).max(20),
    description: z.string().trim().min(1).max(200),
    isHybrid: z.boolean(),
  })
  .strict();

export type OpsFavoriteInput = z.infer<typeof opsFavoriteSchema>;
