import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { doctors } from "@/lib/db/schema";
import { NotFoundError } from "@/lib/errors";
import type { DoctorInput } from "@/lib/validators/doctor";

export type Doctor = { id: string; name: string; phone: string | null; fax: string | null; email: string | null };

const columns = { id: doctors.id, name: doctors.name, phone: doctors.phone, fax: doctors.fax, email: doctors.email };

export async function listDoctors(): Promise<Doctor[]> {
  // SQLite collations only fold ASCII, which would put Ö after Z.
  return db.select(columns).from(doctors).all().sort((a, b) => a.name.localeCompare(b.name, "de"));
}

export async function createDoctor(input: DoctorInput): Promise<Doctor> {
  return db.insert(doctors).values(input).returning(columns).all()[0];
}

export async function updateDoctor(id: string, input: DoctorInput): Promise<Doctor> {
  const row = db.update(doctors).set(input).where(eq(doctors.id, id)).returning(columns).all()[0];
  if (!row) throw new NotFoundError("Entry not found");
  return row;
}

export async function deleteDoctor(id: string): Promise<void> {
  const rows = db.delete(doctors).where(eq(doctors.id, id)).returning({ id: doctors.id }).all();
  if (rows.length === 0) throw new NotFoundError("Entry not found");
}
