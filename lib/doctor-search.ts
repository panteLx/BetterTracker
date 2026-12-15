// Also folds the German country code (+49, 0049, optionally with "(0)") into the leading 0.
const digits = (value: string) =>
  value.replace(/[\s\-/().]/g, "").replace(/^(\+|00)490?/, "0");

export function matchesDoctor(
  doctor: { name: string; phone: string | null; fax: string | null; email?: string | null },
  query: string
) {
  const text = query.trim().toLocaleLowerCase();
  if (!text) return true;
  if (doctor.name.toLocaleLowerCase().includes(text)) return true;
  if (doctor.email?.toLocaleLowerCase().includes(text)) return true;
  const number = digits(text);
  // A query of only separators would otherwise match every number.
  return number !== "" && [doctor.phone, doctor.fax].some((value) => value && digits(value).includes(number));
}
