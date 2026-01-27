/**
 * Normalizes a phone number to a standard format
 * Removes country code prefix and non-numeric characters
 */
export function normalizePhoneNumber(phone: string): string {
  // Remove all non-numeric characters
  let normalized = phone.replace(/\D/g, '');

  // Remove WhatsApp suffix if present (e.g., @s.whatsapp.net)
  normalized = normalized.split('@')[0];

  // If starts with 55 (Brazil), keep it
  // Otherwise, assume it's a Brazilian number and add 55
  if (!normalized.startsWith('55') && normalized.length <= 11) {
    normalized = '55' + normalized;
  }

  return normalized;
}

/**
 * Formats phone number for display
 */
export function formatPhoneNumber(phone: string): string {
  const normalized = normalizePhoneNumber(phone);

  // Brazilian format: +55 (XX) XXXXX-XXXX
  if (normalized.length === 13 && normalized.startsWith('55')) {
    const ddd = normalized.slice(2, 4);
    const part1 = normalized.slice(4, 9);
    const part2 = normalized.slice(9);
    return `+55 (${ddd}) ${part1}-${part2}`;
  }

  return `+${normalized}`;
}

/**
 * Extracts the remote JID for WhatsApp
 */
export function extractRemoteJid(remoteJid: string): string {
  // Extract just the phone number part from remoteJid
  // Format: 5511999999999@s.whatsapp.net
  return remoteJid.split('@')[0];
}

/**
 * Creates a WhatsApp JID from phone number
 */
export function createWhatsAppJid(phone: string): string {
  const normalized = normalizePhoneNumber(phone);
  return `${normalized}@s.whatsapp.net`;
}
