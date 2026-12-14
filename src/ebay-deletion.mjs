export const DEFAULT_EBAY_DELETION_ENDPOINT = 'https://diskprices.app/api/ebay-deletion';

/**
 * Computes eBay Marketplace Account Deletion/Closure handshake challengeResponse:
 * lowercase hex SHA-256(challengeCode + verificationToken + endpoint).
 */
export async function computeEbayChallengeResponse(
  challengeCode,
  verificationToken,
  endpoint = DEFAULT_EBAY_DELETION_ENDPOINT
) {
  const code = String(challengeCode || '').trim();
  const token = String(verificationToken || '').trim();
  const url = String(endpoint || '').trim();
  if (!code || !token || !url) {
    throw new Error('Missing challengeCode, verificationToken, or endpoint');
  }
  const bytes = new TextEncoder().encode(code + token + url);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
