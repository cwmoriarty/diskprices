import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { computeEbayChallengeResponse, DEFAULT_EBAY_DELETION_ENDPOINT } from '../src/ebay-deletion.mjs';

test('computeEbayChallengeResponse hashes challengeCode + verificationToken + endpoint in strict order', async () => {
  const challenge = 'sample-challenge-code-12345';
  const token = 'diskprices_verify_token_0123456789abcdef';
  const expected = crypto
    .createHash('sha256')
    .update(challenge + token + DEFAULT_EBAY_DELETION_ENDPOINT)
    .digest('hex');

  const actual = await computeEbayChallengeResponse(challenge, token, DEFAULT_EBAY_DELETION_ENDPOINT);
  assert.equal(actual, expected);
  assert.equal(actual.length, 64);
});

test('computeEbayChallengeResponse rejects missing parameters', async () => {
  await assert.rejects(() => computeEbayChallengeResponse('', 'token', DEFAULT_EBAY_DELETION_ENDPOINT));
  await assert.rejects(() => computeEbayChallengeResponse('code', '', DEFAULT_EBAY_DELETION_ENDPOINT));
});
