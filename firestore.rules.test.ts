/**
 * Phase 0 Security Specification Test Suite (Dirty Dozen Adversarial Payloads)
 * Intended for verification against the Firebase Rules Emulator when running security tests.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Shadow field injection on candidate create',
    path: '/candidates/cand-shadow-1',
    operation: 'create',
    auth: null,
    payload: { id: 'cand-shadow-1', fullName: 'Test User', phone: '+48500111222', ghostField: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'CRM status forgery on public candidate create',
    path: '/candidates/cand-status-2',
    operation: 'create',
    auth: null,
    payload: { id: 'cand-status-2', status: 'employed', rodoAccepted: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Recruiter notes injection on public create',
    path: '/candidates/cand-notes-3',
    operation: 'create',
    auth: null,
    payload: { id: 'cand-notes-3', recruiterNotes: 'Injected note', status: 'new' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Non-admin PII read attempt on candidates',
    path: '/candidates/cand-1',
    operation: 'get',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified admin email spoofing attempt',
    path: '/candidates/cand-1',
    operation: 'get',
    auth: { uid: 'spoof-uid', email: 'u8507398526@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Path variable ID poisoning',
    path: '/candidates/' + 'a'.repeat(160),
    operation: 'create',
    auth: null,
    payload: { id: 'a'.repeat(160) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'String size overflow (Denial of Wallet)',
    path: '/candidates/cand-overflow-7',
    operation: 'create',
    auth: null,
    payload: { id: 'cand-overflow-7', fullName: 'A'.repeat(500), experience: 'B'.repeat(5000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unbounded driverCategories array injection',
    path: '/candidates/cand-arr-8',
    operation: 'create',
    auth: null,
    payload: { id: 'cand-arr-8', driverCategories: ['B', 'C', 'C+E', 'D', 'UDT', 'EXTRA'] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Archived vacancy read by public visitor',
    path: '/vacancies/vac-archived-9',
    operation: 'get',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Telegram Bot Token theft from private_config',
    path: '/private_config/telegram',
    operation: 'get',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Immutable createdAt mutation on vacancy update',
    path: '/vacancies/vac-1',
    operation: 'update',
    auth: { uid: 'admin-uid', email: 'u8507398526@gmail.com', email_verified: true },
    payload: { createdAt: '1999-01-01T00:00:00.000Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Self-assigned admin privilege escalation',
    path: '/admins/attacker-uid',
    operation: 'create',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: { email: 'attacker@example.com', addedAt: '2026-12-01T00:00:00.000Z' },
    expected: 'PERMISSION_DENIED',
  },
];
