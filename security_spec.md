# Chốt Kèo — Firestore Security Specification (Phase 3 Realtime Rooms)

## 1. Data Invariants
1. **Unauthenticated Default Deny**: No unauthenticated client (`request.auth == null`) may read or write any Firestore document.
2. **Strict PII Isolation**: `/users/{userId}` and its subcollections (`trips`, `roomHistory`, `favorites`) are strictly owner-only (`request.auth.uid == userId`). Blanket `list` on `/users` is forbidden.
3. **Host Authority on Room Lifecycle**: Only the room host (`ownerId`/`hostId == request.auth.uid`) may update room lifecycle fields (`roomPhase`, `status`, `isLocked`, `confirmedPlan`, `members`). Non-owner participants may NEVER overwrite `/rooms/{roomCode}.members`. Trip Planner collaborative edits require verified membership (`exists(/rooms/{roomCode}/members/{request.auth.uid})`).
4. **Member Self-Ownership & Host Kick**: Inside `/rooms/{roomCode}/members/{memberUid}`, only `request.auth.uid == memberUid` may create or update their own participation document (`displayName`, `photoURL`, `isOnline`, `swipedCount`, `availableSlots`, `hasSubmittedTime`, `privateBudgetVnd`), and participation inputs may only be mutated while parent `/rooms/{roomCode}` is active, unlocked, and not completed. Deletion while `roomExists(roomCode)` is allowed only by the member themselves (`memberUid == request.auth.uid`) OR the room owner kicking another member (`isRoomOwner(roomCode) && memberUid != request.auth.uid`).
5. **Vote Key & Ownership Integrity**: Inside `/rooms/{roomCode}/votes/{voteId}`, creating/updating requires an enrolled room member (`isRoomMember`), `voteId == placeId + '_' + request.auth.uid`, `uid == request.auth.uid`, `vote` in `['like', 'skip']`, and an open parent room. Deleting a vote while `roomExists(roomCode)` is allowed either by the vote owner (`isRoomMember`, `existing().uid == request.auth.uid`, open room) OR by `isRoomOwner(roomCode)` for kicked-member vote cleanup.
6. **Temporal & Volumetric Bounds**: All `createdAt`/`joinedAt`/`updatedAt` timestamps must equal `request.time`; all string fields and arrays enforce strict `.size()` bounds (including room `days <= 35`, optional `useTimeSlots` boolean & `timeSlots <= 12`, member `availableSlots <= 350` with item length `<= 64`, chat message `text` `1..400` chars, and optional Trip Planner aggregated budget fields `inheritedGroupTotalVnd` (`null` or number `0..12500000000`) & `inheritedBudgetSubmittedCount` (`null` or int `0..25`)); all document IDs match `^[a-zA-Z0-9_\-]+$`.
7. **Realtime Room Chat Isolation & Immutability**: Inside `/rooms/{roomCode}/messages/{messageId}`, reading (`get`/`list`) requires an authenticated non-anonymous room member or room owner (`isRoomMember(roomCode) || isRoomOwner(roomCode)`) while `roomExists(roomCode)`. Creating requires membership/ownership, an active parent room (`roomIsActive(roomCode)`, i.e. `status == 'active'`, intentionally remaining open even when `isLocked == true` or `roomPhase == 'completed'`), strict 6-field schema validation (`roomCode`, `uid == request.auth.uid`, `displayName` `1..80`, `photoURL` `<= 600`, `text` `1..400`, `createdAt == request.time`). Updates are permanently denied (`allow update: if false`). Deletion while `roomExists(roomCode)` is restricted to the message author (`isRoomMember(roomCode) && existing().uid == request.auth.uid`) or `isRoomOwner(roomCode)`.

## 2. Dirty Dozen Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated room read**: `GET /rooms/CK839A` with `auth = null`.
2. **Cross-user profile read (PII leak)**: `GET /users/victimUid` as `attackerUid`.
3. **Cross-user roomHistory read/write**: `SET /users/victimUid/roomHistory/CK839A` as `attackerUid`.
4. **Non-host status hijack**: `UPDATE /rooms/CK839A` changing `roomPhase: "completed"` or `status: "expired"` as a non-host member.
5. **Member impersonation**: `SET /rooms/CK839A/members/victimUid` with `uid: "victimUid"` as `attackerUid`.
6. **Vote impersonation / key mismatch**: `SET /rooms/CK839A/votes/place1_victimUid` as `attackerUid`.
7. **Invalid vote enum injection**: `SET /rooms/CK839A/votes/place1_attackerUid` with `vote: "superlike"`.
8. **Shadow ghost field injection**: `SET /rooms/CK839A/members/attackerUid` with extra field `isAdmin: true`.
9. **Resource poisoning (oversized displayName)**: `SET /rooms/CK839A/votes/place1_attackerUid` with `displayName` > 80 chars.
10. **Orphaned subcollection write**: `SET /rooms/NONEXISTENT/members/attackerUid` where parent room does not exist.
11. **Backdated timestamp tampering**: `CREATE /rooms/CK839A/members/attackerUid` with client-forged `joinedAt` != `request.time`.
12. **Voting on locked room**: `SET /rooms/LOCKED1/votes/place1_attackerUid` when parent room has `isLocked == true`.
13. **Non-member chat eavesdropping/posting**: `LIST` or `CREATE /rooms/CK839A/messages/msg1` as an authenticated user who is neither a room member nor the room owner.
14. **Chat message tampering (immutability bypass)**: `UPDATE /rooms/CK839A/messages/msg1` changing `text` even by the original author.
15. **Posting chat message in expired room**: `CREATE /rooms/EXPIRED1/messages/msg1` when parent room has `status == 'expired'`.
