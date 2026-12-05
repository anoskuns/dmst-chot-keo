# Security Specification — Chốt Kèo Firestore Rules

## 1. Data Invariants
1. **Strict PII Isolation**: `/users/{userId}` contains user email and profile data; only `request.auth.uid == userId` may read or write. Blanket `list` on `/users` is forbidden.
2. **Master Gate Ownership**: Every document in `/users/{userId}/trips/{tripId}` and `/users/{userId}/favorites/{favId}` MUST belong to an existing parent `/users/{userId}` profile and satisfy `request.auth.uid == userId && data.uid == request.auth.uid`.
3. **Immutable Identity & Timestamps**: `uid`, `ownerId`, `code`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **No Room Scraping**: `/rooms/{roomCode}` forbids `allow list` completely. Single-document `get` requires authentication and a valid room code ID (`^[a-zA-Z0-9_-]+$`).
5. **Terminal State Protection**: Cancelled trips (`status == 'cancelled'`) cannot be silently mutated except re-opening by owner via explicit status action, and locked rooms prevent participant mutations.
6. **Bounded Payloads**: Every string enforces `.size()` bounds and every array enforces `.size() <= MAX` plus first-element type validation.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-User Profile Read**: User B attempts `get('/users/userA')`.
2. **Profile Collection Enumeration**: User A attempts `list('/users')`.
3. **Shadow Field Injection on Profile Create**: User A creates `/users/userA` with extra `{ isAdmin: true }`.
4. **Identity Spoofing on Trip Create**: User A creates `/users/userA/trips/CK-1234` with `{ uid: 'userB' }`.
5. **Orphaned Trip Write**: User A creates `/users/userA/trips/CK-1234` before `/users/userA` exists.
6. **Cross-User Trip List**: User B attempts `list('/users/userA/trips')`.
7. **Timestamp Forgery**: User A creates a trip with client-spoofed `createdAt: Timestamp(2020-01-01)`.
8. **ID Poisoning**: User A attempts to create `/users/userA/favorites/invalid..id$$$long...`.
9. **Room Collection Enumeration**: User A attempts `list('/rooms')`.
10. **Owner Hijack on Room Update**: User B updates `/rooms/CK-1234` changing `ownerId` from `userA` to `userB`.
11. **Locked Room Tampering**: Non-owner User B tries to update `members` on `/rooms/CK-1234` when `isLocked == true`.
12. **Value Poisoning**: User A updates `/users/userA` setting `bio` to a 5,000-character string or non-string number.
