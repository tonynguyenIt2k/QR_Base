# QRBatch Firebase Security Specification

## 1. Data Invariants
1. **Default Deny**: Every unmatched path in Firestore is strictly denied for all reads and writes.
2. **Private Workspace Ownership**: A document at `/workspaces/{userId}` can ONLY be read, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId` and `ownerId == request.auth.uid`. Listing `/workspaces` is strictly forbidden.
3. **Sync Channel Non-PII & Write Isolation**: A document at `/syncChannels/{channelId}` stores zero PII (only operational SKU items `<= 500`, QR runner settings, Auto Click timing/coordinates, and APK metadata), MUST have a high-entropy channel ID (`16..64` chars matching `^[a-zA-Z0-9_-]+$`), CANNOT be listed (`allow list: if false`), and can ONLY be created/deleted by its authenticated, verified owner (`ownerId == request.auth.uid`). Updates require either the authenticated owner OR an approved Mobile-QR handshake (`qrLoginSessions/{lastQrSessionId}` with `status == 'approved'` and matching `channelId`), strictly bounded to operational fields without modifying `ownerId`, `createdAt`, or APK release fields.
4. **Immutability & Temporal Integrity**: `ownerId` and `createdAt` are immutable after document creation. `createdAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on both creation and update.
5. **Bounded Resources & Anti-Shadow Fields**: Every string, number, map, and list (`items <= 500`, `points 1..20`) is type-checked and size-bounded. Both `create` (`hasAll` + `hasOnly`) and `update` (`isValid*` + `affectedKeys().hasOnly`) reject ghost/shadow fields and value-poisoning attacks.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Workspace Read**: `GET /workspaces/uid_alice` with `auth = null` -> `PERMISSION_DENIED`.
2. **Cross-User Workspace Read**: `GET /workspaces/uid_alice` as `uid_bob` -> `PERMISSION_DENIED`.
3. **Workspace Collection Scraping**: `LIST /workspaces` as `uid_alice` -> `PERMISSION_DENIED`.
4. **Unverified Email Write**: `CREATE /workspaces/uid_alice` with `email_verified = false` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Create**: `CREATE /workspaces/uid_alice` as `uid_alice` with `ownerId: "uid_bob"` -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: `CREATE /syncChannels/qrb_valid_channel_001` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: `CREATE /syncChannels/qrb_valid_channel_001` with client timestamp `createdAt: Timestamp(2020-01-01)` instead of `request.time` -> `PERMISSION_DENIED`.
8. **Immutable Field Hijack on Update**: `UPDATE /syncChannels/qrb_valid_channel_001` attempting to modify `ownerId` or `createdAt` (or forged `lastQrSessionId` for a different channel) -> `PERMISSION_DENIED`.
9. **Short / Predictable Channel ID Poisoning**: `GET` or `CREATE /syncChannels/abc` (shorter than 16 chars) or `1.5KB` junk ID -> `PERMISSION_DENIED`.
10. **Sync Channel Enumeration**: `LIST /syncChannels` as any user or unauthenticated client -> `PERMISSION_DENIED`.
11. **Value Poisoning on Whitelisted Update Key**: `UPDATE /syncChannels/qrb_valid_channel_001` setting `intervalMs: "malicious"` or `intervalMs: -50` or `points: []` -> `PERMISSION_DENIED`.
12. **Resource Exhaustion (Denial of Wallet)**: `UPDATE /workspaces/uid_alice` or `/syncChannels/qrb_valid_channel_001` with `items` exceeding 500 elements or `syncChannelId` > 64 chars -> `PERMISSION_DENIED`.
