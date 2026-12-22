# CapiClass Security Specification

## 1. Data Invariants
- Every private user document (`users/{userId}/private/*`, `breakdowns/*`, `reminders/*`, `teamRefs/*`) is strictly owned by `request.auth.uid == userId`.
- Public profile documents (`users/{userId}`) contain NO PII (`email`, phone, address).
- All team subresources (`messages`, `subtasks`, `polls`, `votes`, `notes`) require active membership verified against `exists(/databases/$(database)/documents/teams/$(teamId)/members/$(request.auth.uid))`.
- Non-members can only join a team (`teams/{teamId}/members/{uid}`) by providing the exact matching `joinCode` stored on the parent `teams/{teamId}` document, with `role == 'member'` (cannot self-assign `'owner'`).
- Team creators must atomically establish themselves as owner in `teams/{teamId}/members/{uid}` and write `teamCodes/{joinCode}` using a batch write.
- All timestamps must equal `request.time` on creation/update; `createdAt` and `ownerId`/`authorId`/`uid`/`teamId` are immutable.
- All write operations require `request.auth.token.email_verified == true`.
- No `allow list` rule returns unrestricted collections to arbitrary signed-in users.

## 2. The "Dirty Dozen" Attack Payloads
1. **Identity Spoofing on Breakdown**: User A writes to `/users/userB/breakdowns/a1` with `uid: 'userB'`. -> DENIED.
2. **Shadow Field Injection on Team**: Create `/teams/t1` with extra key `isVerified: true`. -> DENIED.
3. **Self-Assigned Owner on Join**: User B creates `/teams/t1/members/userB` with `role: 'owner'` and valid `joinCode`. -> DENIED.
4. **Wrong Join Code Bypass**: User B creates `/teams/t1/members/userB` with `joinCode: 'WRONG1'`. -> DENIED.
5. **PII Leak**: User B reads `/users/userA/private/info`. -> DENIED.
6. **Blanket Team List Scrape**: User B runs `list` on `/teams` or `/teamCodes`. -> DENIED.
7. **ID Poisoning**: Create document with 150-char or symbol-laden ID (`bad$id!`). -> DENIED.
8. **Timestamp Forgery**: Create message with client-spoofed `createdAt: "2020-01-01T00:00:00Z"`. -> DENIED.
9. **Immutable Owner Tampering**: Team member updates `ownerId` or `joinCode` during team rename. -> DENIED.
10. **Vote Tampering**: User B writes vote at `/teams/t1/polls/p1/votes/userA`. -> DENIED.
11. **Oversized Message**: Member sends chat message with `text.size() > 2000`. -> DENIED.
12. **Unverified Email Write**: User with `email_verified: false` attempts to create a reminder. -> DENIED.
