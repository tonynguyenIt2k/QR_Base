/**
 * Phase 0 Security Test Specification for QRBatch Firestore Rules.
 * Verifies all 12 "Dirty Dozen" adversarial payloads expect PERMISSION_DENIED.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; emailVerified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated workspace read',
    operation: 'get',
    path: '/workspaces/uid_alice',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user workspace read',
    operation: 'get',
    path: '/workspaces/uid_alice',
    auth: { uid: 'uid_bob', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Workspace collection listing',
    operation: 'list',
    path: '/workspaces',
    auth: { uid: 'uid_alice', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified email workspace create',
    operation: 'create',
    path: '/workspaces/uid_alice',
    auth: { uid: 'uid_alice', emailVerified: false },
    payload: { ownerId: 'uid_alice', syncChannelId: 'qrb_channel_1234567890' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity spoofing via ownerId mismatch',
    operation: 'create',
    path: '/workspaces/uid_alice',
    auth: { uid: 'uid_alice', emailVerified: true },
    payload: { ownerId: 'uid_bob', syncChannelId: 'qrb_channel_1234567890' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow ghost field injection (isAdmin)',
    operation: 'create',
    path: '/syncChannels/qrb_valid_channel_001',
    auth: { uid: 'uid_alice', emailVerified: true },
    payload: {
      ownerId: 'uid_alice',
      intervalMs: 1200,
      totalClicks: 10,
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Client-forged createdAt timestamp',
    operation: 'create',
    path: '/syncChannels/qrb_valid_channel_001',
    auth: { uid: 'uid_alice', emailVerified: true },
    payload: {
      ownerId: 'uid_alice',
      intervalMs: 1200,
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable ownerId hijack on update',
    operation: 'update',
    path: '/syncChannels/qrb_valid_channel_001',
    auth: { uid: 'uid_alice', emailVerified: true },
    payload: { ownerId: 'uid_eve' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Short or oversized channel ID poisoning',
    operation: 'get',
    path: '/syncChannels/short',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Sync channel list scraping',
    operation: 'list',
    path: '/syncChannels',
    auth: { uid: 'uid_alice', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value poisoning on whitelisted update key',
    operation: 'update',
    path: '/syncChannels/qrb_valid_channel_001',
    auth: { uid: 'uid_alice', emailVerified: true },
    payload: { intervalMs: -999, points: [] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Resource exhaustion array overflow',
    operation: 'update',
    path: '/workspaces/uid_alice',
    auth: { uid: 'uid_alice', emailVerified: true },
    payload: { items: Array.from({ length: 501 }, () => ({ id: 'x', code: 'A', quantity: 1 })) },
    expected: 'PERMISSION_DENIED',
  },
];
