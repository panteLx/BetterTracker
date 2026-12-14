import { z } from "zod";

const number = z
  .string()
  .trim()
  .max(50)
  .nullish()
  .transform((value) => value || null);

export const doctorSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    phone: number,
    fax: number,
  })
  .strict();

export type DoctorInput = z.infer<typeof doctorSchema>;
