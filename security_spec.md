# Poland Work — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default-Deny Baseline**: Every path not explicitly matched is denied for both read and write.
2. **PII Isolation (`candidates`)**: Candidate phone numbers, full names, Telegram handles, document expiry dates, recruiter notes, and contact history are strictly private. Only verified Admins (`isAdmin()`) may `get`, `list`, `update`, or `delete` candidate records.
3. **Public Application Submission Guard (`candidates` create)**: Unauthenticated visitors may create a candidate document ONLY when:
   - `rodoAccepted == true`
   - `status == 'new'`
   - `recruiterNotes == ''`, `documentExpiryDate == ''`, `nextCallDate == ''`, `contactLogs.size() == 0`
   - Exact schema key allowlist matches (`hasAll` + `hasOnly`), string lengths and array sizes respect blueprint limits.
4. **Public Vacancy Visibility (`vacancies`)**: Visitors may only `get` or `list` vacancies where `resource.data.status == 'active'`. Archived vacancies are visible exclusively to verified Admins.
5. **Private Credential Isolation (`private_config`)**: Telegram Bot Token and Chat ID live strictly in `private_config/telegram` with `isAdmin()` required for all operations; zero exposure to public clients.
6. **Verified Admin Identity**: Bootstrapped admin (`u8507398526@gmail.com`) and any additional UID in `/admins/{uid}` MUST have `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Candidate Create**: Adding `{ isAdmin: true }` or `{ ghostField: "x" }` to a candidate submission -> MUST be denied by `hasOnly`.
2. **CRM Status Forgery on Public Create**: Submitting a candidate with `status: "employed"` -> MUST be denied (`status == 'new'` enforced for non-admins).
3. **Recruiter Notes / Contact Log Injection on Public Create**: Submitting a candidate with non-empty `recruiterNotes` or `contactLogs` -> MUST be denied.
4. **PII Blanket Read Attempt**: Signed-in non-admin user attempts `get(/candidates/cand-1)` or `list(/candidates)` -> MUST be denied.
5. **Unverified Admin Email Spoofing**: Token with `email: "u8507398526@gmail.com"` and `email_verified: false` attempts admin read -> MUST be denied.
6. **ID Poisoning Attack**: Creating a vacancy or candidate with a 200-char or invalid-character ID (`../admin`) -> MUST be denied by `isValidId()`.
7. **Denial-of-Wallet String Overflow**: Submitting a candidate with `experience` > 2000 chars or `fullName` > 150 chars -> MUST be denied by `.size()`.
8. **Unbounded Array Attack**: Submitting a candidate with `driverCategories.size() > 5` or updating `contactLogs.size() > 30` -> MUST be denied.
9. **Archived Vacancy Leak**: Public visitor attempts `get(/vacancies/archived-vac)` or `list(/vacancies)` without `where('status', '==', 'active')` -> MUST be denied.
10. **Telegram Bot Token Theft**: Non-admin attempts `get(/private_config/telegram)` -> MUST be denied.
11. **Immutable Timestamp Tampering**: Admin or user attempts to mutate `createdAt` on an existing vacancy or candidate -> MUST be denied (`incoming().createdAt == existing().createdAt`).
12. **Self-Assigned Admin Escalation**: Non-admin user attempts `create(/admins/{uid})` -> MUST be denied.
