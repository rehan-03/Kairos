export function normalizeWhatsAppPhone(phone?: string | null): string | null {
  const cleaned = phone?.replace(/[\s()-]/g, '') ?? '';
  const indianMobile = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(cleaned);
  if (indianMobile) return `91${indianMobile[1]}`;
  if (cleaned.startsWith('+91')) return null;
  return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned.slice(1) : null;
}

export function buildWhatsAppLink(text: string, phone?: string | null): string {
  const recipient = normalizeWhatsAppPhone(phone) ?? '';
  return `https://wa.me/${recipient}?text=${encodeURIComponent(text)}`;
}
