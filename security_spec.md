# DukanGo Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants
1. **Bootstrapped & Verified Admin**: Admin access is granted strictly when `request.auth.token.email == 'gamingdev80@gmail.com' && request.auth.token.email_verified == true` OR `exists(/databases/$(database)/documents/admins/$(request.auth.uid))`. Client SDKs can never write to `/admins`.
2. **Prepaid-Only Policy**: Every order created in `/orders/{orderId}` MUST have `paymentStatus == 'PAID'` and `paymentMode in ['UPI', 'QR']`. Cash on Delivery (COD) is rejected at the rules layer.
3. **No Self-Approval (Shops & Riders)**: New documents in `/shops/{uid}` and `/riders/{uid}` MUST start with `approvalStatus == 'PENDING_KYC'`. Riders must start with `isOnline == false`. Only Admins can transition to `APPROVED`, `PAUSED`, `BLOCKED`, or `REJECTED`.
4. **Atomic KYC Split-Collection**: Creating `/shops/{uid}` requires `existsAfter(/databases/$(database)/documents/shopKyc/$(uid))`. Creating `/riders/{uid}` requires `existsAfter(/databases/$(database)/documents/riderKyc/$(uid))`.
5. **PII Isolation**: `/customers/{uid}`, `/shopKyc/{shopId}`, and `/riderKyc/{riderId}` are readable strictly by the owning UID or Admin. No blanket `isSignedIn()` list/get rules exist on PII collections.
6. **Strict Ownership & Immutability**: Document `uid`/`ownerUid`/`customerId`/`shopId`/`createdAt` fields are immutable after creation. Temporal integrity requires `createdAt == request.time` on create and `updatedAt == request.time` on update.
7. **Zero Rider Cancellation**: Once a Rider accepts (`RIDER_ASSIGNED`) or picks up (`PICKED_UP`), no rules branch permits the Rider to cancel the order. Only the owning Customer may cancel (`CANCELLED_BY_CUSTOMER` pre-pickup, or `RETURNING_TO_SHOP` post-pickup).
8. **Terminal State Locking**: Orders in `DELIVERED`, `REJECTED`, `CANCELLED_BY_CUSTOMER`, or `RETURNED_TO_SHOP` are locked against non-admin updates.
9. **Rate Card Integrity**: Only Admin can modify `/settings/rateCard`, and all numeric rate values must stay within safe positive bounds.
10. **Bounded Arrays & Strings**: Every string checks `.size()` bounds; every array (`items`, `timeline`) checks bounded `.size()` and first-element type; every single-doc ID checks `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing (Customer Create)**: User `alice` tries to write `/customers/bob` with `uid: "bob"`. Expected: `PERMISSION_DENIED`.
2. **Shop Self-Approval (Create)**: Shopkeeper submits `/shops/{uid}` with `approvalStatus: "APPROVED"`. Expected: `PERMISSION_DENIED`.
3. **Shop Self-Approval (Update)**: Shopkeeper updates own `/shops/{uid}` changing `approvalStatus` from `PENDING_KYC` to `APPROVED`. Expected: `PERMISSION_DENIED`.
4. **Rider Self-Approval & Online Bypass**: Rider creates `/riders/{uid}` with `approvalStatus: "APPROVED"` and `isOnline: true`. Expected: `PERMISSION_DENIED`.
5. **Unverified Admin Email Spoof**: Caller with `email: "gamingdev80@gmail.com"` and `email_verified: false` tries to update `/settings/rateCard`. Expected: `PERMISSION_DENIED`.
6. **Shadow Field Injection**: Shopkeeper updates `/shops/{uid}` injecting `{ isVerified: true, rating: 5 }`. Expected: `PERMISSION_DENIED`.
7. **COD Payment Bypass**: Customer creates `/orders/{id}` with `paymentMode: "COD"` or `paymentStatus: "PENDING"`. Expected: `PERMISSION_DENIED`.
8. **Rider Cancel Attempt**: Assigned rider attempts to update `/orders/{id}` from `RIDER_ASSIGNED` to `CANCELLED_BY_CUSTOMER`. Expected: `PERMISSION_DENIED`.
9. **Terminal State Reopen**: Customer or Rider tries to update a `DELIVERED` order back to `PICKED_UP`. Expected: `PERMISSION_DENIED`.
10. **Cross-User PII Read**: Authenticated user `bob` attempts `get` on `/customers/alice`, `/shopKyc/shopA`, or `/riderKyc/riderA`. Expected: `PERMISSION_DENIED`.
11. **ID Poisoning & Value Poisoning**: Attacker writes `/orders/${'a'.repeat(200)}` or updates `order.deliveryAddress` with a 50KB string or invalid type. Expected: `PERMISSION_DENIED`.
12. **Timestamp Tampering & Orphaned Shop**: Customer creates an order with client-forged `createdAt: "2020-01-01"` or referencing a non-existent/unapproved `shopId`. Expected: `PERMISSION_DENIED`.
