/**
 * DukanGo Firestore Security Rules Test Matrix (Phase 0 TDD)
 *
 * Run against the Firebase Local Emulator Suite when `@firebase/rules-unit-testing`
 * is installed in a local CI environment. Excluded from browser bundle compilation.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payloadSummary: string;
}

export const DIRTY_DOZEN_TESTS: AdversarialCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Customer Profile',
    collection: '/customers/bob',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'uid="bob" signed in as "alice"',
  },
  {
    id: 2,
    name: 'Shopkeeper Self-Approval on Create',
    collection: '/shops/shopOwner1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'approvalStatus="APPROVED" instead of "PENDING_KYC"',
  },
  {
    id: 3,
    name: 'Shopkeeper Self-Approval on Update',
    collection: '/shops/shopOwner1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'affectedKeys includes "approvalStatus"',
  },
  {
    id: 4,
    name: 'Rider Self-Approval and Online Bypass',
    collection: '/riders/rider1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'approvalStatus="APPROVED", isOnline=true',
  },
  {
    id: 5,
    name: 'Unverified Bootstrapped Admin Email Spoof',
    collection: '/settings/rateCard',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'email="gamingdev80@gmail.com", email_verified=false',
  },
  {
    id: 6,
    name: 'Shadow Field Injection on Shop',
    collection: '/shops/shopOwner1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'extra field isVerified=true / rating=5',
  },
  {
    id: 7,
    name: 'Prepaid-Only Policy Bypass (COD / Pending)',
    collection: '/orders/ord_bad_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'paymentMode="COD" or paymentStatus="PENDING"',
  },
  {
    id: 8,
    name: 'Rider Cancel After Accept',
    collection: '/orders/ord_active_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'rider updates status RIDER_ASSIGNED -> CANCELLED_BY_CUSTOMER',
  },
  {
    id: 9,
    name: 'Terminal Order Reopen',
    collection: '/orders/ord_done_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'updates status DELIVERED -> PICKED_UP by non-admin',
  },
  {
    id: 10,
    name: 'Cross-User PII Read',
    collection: '/shopKyc/shopOwner1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'non-owner non-admin requests /shopKyc, /riderKyc, or /customers',
  },
  {
    id: 11,
    name: 'ID Poisoning and Oversized Value Injection',
    collection: '/orders/' + 'a'.repeat(160),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'document ID length > 128 or deliveryAddress > 300 chars',
  },
  {
    id: 12,
    name: 'Timestamp Tampering and Unapproved Shop Order',
    collection: '/orders/ord_orphan_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'createdAt != request.time or shopId approvalStatus != APPROVED',
  },
];
