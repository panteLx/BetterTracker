import { z } from "zod";

const number = z
  .string()
  .trim()
  .max(50)
  .nullish()
  .transform((value) => value || null);

const email = z
  .string()
  .trim()
  .max(200)
  .nullish()
  .transform((value) => value || null)
  .pipe(z.email().nullable());

export const doctorSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    phone: number,
    fax: number,
    email,
  })
  .strict();

export type DoctorInput = z.infer<typeof doctorSchema>;
