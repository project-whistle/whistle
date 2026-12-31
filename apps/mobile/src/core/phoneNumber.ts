/**
 * The number with its country code (E.164), or null. The country code has to be typed: a guess
 * could reach a stranger.
 */
export function phoneFrom(text: string): string | null {
  const plain = text.replace(/[\s().-]/g, '').replace(/^00/, '+');
  return /^\+(1\d{10}|[2-9]\d{7,14})$/.test(plain) ? plain : null;
}

/** Numbers reserved for fiction, 555-0100 to 555-0199. The prototype takes no others. */
export const isTestNumber = (phone: string) => /^\+1\d{3}55501\d\d$/.test(phone);

/** In groups, so that a wrong digit is easier to see. */
export const readable = (phone: string) => phone.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '+1 $1 $2 $3');
