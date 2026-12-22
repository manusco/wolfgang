# Memory Log

## 2026-01-09 - Resonance Initialized
- Framework setup complete
- 16 benchmark specialist roles downloaded

## 2026-01-09 - Quality Assurance Audit Executed
- Ran comprehensive QA workflow (`.resonance/workflows/05_quality_assurance.md`)
- **Key Findings**:
  - Tests: ✅ PASS (2/2 tests passing, 38s duration)
  - Build: ❌ FAIL (TypeScript unused import error)
  - Linting: ❌ FAIL (20 errors, 27 warnings)
  - Security: ✅ PASS (no secrets exposed)
- **Root Cause**: ESLint config missing 15 browser globals (setTimeout, HTMLButtonElement, etc.)
- **Action Required**: Fix ESLint globals + remove unused import
- **Report**: `docs/reports/QA-2026-01-09.md`
- **Health Score**: 65/100 (Below production threshold)

## 2026-12-22 - Origin migration
- A Firestore room remains authoritative even when the frontend origin changes. Keep legacy invites and active room routes functional, and transfer only the existing private saved seat and optional language on explicit user action. Verify membership from a fresh server snapshot and reject inherited map properties as player seats. Never write Firestore or renew seat expiry during import.
- Local WebKit/emulator streaming can stall in multi-client browser automation. Force long polling in the isolated demo mode, retain production SDK defaults and verify convergence across actual clients. Separate emulator, unconfigured and configured releases, and require the independently confirmed original Firebase project ID at the release gate.

- Dependency security pass: unused PWA tooling was removed, compatible lock updates and Firebase 13.5.1 resolved all npm audit findings. For SDK major upgrades, verify actual Firestore transactions, subscriptions and old document compatibility against the isolated emulator before release.

- Validate each tab and browser record before choosing a fallback. A broken or expired tab record can hide a valid browser seat, and a readable older seat can coexist with an unsaved active game. Preserve both on import and only retry missing preferences on repeat transfers.

- Owner hard FTP rule: any future Wolfgang FTP delivery must use an explicit single repository-owned base, validated and fail-closed, with no outside listing/write/rename/delete or inferred parent path. Nested URL selection alone does not establish a server directory. Existing provider delivery stays operator-owned.
