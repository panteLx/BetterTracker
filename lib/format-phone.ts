import { parsePhoneNumberFromString } from "libphonenumber-js";

/** Display only: the stored value stays what was typed, and is what gets copied. */
export function formatPhone(value: string) {
  // Separators or notes mean someone already chose a layout (e.g. "-99" for an extension).
  if (!/^(\+|0)\d+$/.test(value)) return value;
  const number = parsePhoneNumberFromString(value.replace(/^00/, "+"), "DE");
  if (!number?.isValid()) return value;

  const international = /^(\+|00)/.test(value);
  // The library groups German mobiles as "1515 …"; the usual reading is the 3-digit prefix.
  const mobile = /^\+49(1[567]\d)(\d+)$/.exec(number.number);
  if (mobile) return `${international ? "+49 " : "0"}${mobile[1]} ${mobile[2]}`;
  return international ? number.formatInternational() : number.formatNational();
}
