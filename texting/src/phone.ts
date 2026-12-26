// ITU calling codes are one digit (1, 7), two digits (listed here) or three digits (everything else).
const TWO_DIGIT_CODES = new Set("20 27 30 31 32 33 34 36 39 40 41 43 44 45 46 47 48 49 51 52 53 54 55 56 57 58 60 61 62 63 64 65 66 81 82 84 86 90 91 92 93 94 95 98".split(" "));
// Countries where the leading 0 is part of the number itself, so it stays after the calling code: Côte d'Ivoire, Benin, Congo, Italy.
const KEEPS_ZERO = new Set(["225", "229", "242", "39"]);

/** Calling code of a full international number. */
export function getCallingCode(internationalNumber: string): string {
  const digits = internationalNumber.replace(/\D/g, "");
  if (/^[17]/.test(digits)) return digits[0];
  return TWO_DIGIT_CODES.has(digits.slice(0, 2)) ? digits.slice(0, 2) : digits.slice(0, 3);
}

/** E.164 for a number as a church typed it. A local number takes the calling code of the number it is sent from. */
export function toInternationalNumber(phone: string, senderCallingCode: string): string {
  const digits = phone.replace(/\D/g, "");
  if (phone.trim().startsWith("+")) return "+" + digits;
  if (digits.startsWith("00")) return "+" + digits.slice(2);
  if (digits.startsWith("0")) return "+" + senderCallingCode + (KEEPS_ZERO.has(senderCallingCode) ? digits : digits.slice(1));
  // National numbers have at most 10 digits, except with a calling code already on the front.
  if (digits.length > 10 || (senderCallingCode.length === 3 && digits.length === 10 && digits.startsWith(senderCallingCode))) return "+" + digits;
  return "+" + senderCallingCode + digits;
}

/** How an international number may be written locally ("+234 803..." is "0803..." or "803..."), as digits. */
export function getLocalForms(internationalNumber: string): string[] {
  const digits = internationalNumber.replace(/\D/g, "");
  const national = digits.slice(getCallingCode(digits).length);
  return national.startsWith("0") ? [national] : [national, "0" + national];
}
