# Terminal Command Boundaries

## Safe to Auto-Run
- Read commands: ls, cat, git status, git log
- Test commands: npm test, pytest
- Dev servers: npm run dev, yarn dev

## Requires Approval
- Write operations: git commit, git push
- Install operations: npm install, pip install
- File deletion: rm, git rm

## Forbidden
- System-level destruction
- Irreversible operations without confirmation

## Hard FTP and production boundary (owner instruction, 2026-12-22)

- Any future FTP transfer uses exactly one repository-specified, operator-confirmed base folder. Fail closed if absent, invalid, ambiguous, or different from the server-visible base. Never list, create, write, rename or delete outside that base. No parent operations, inferred paths, traversal, recursive root cleanup, or following unverified links. Upload-only plans protect other files.
- Wolfgang's existing provider and approved nested path do not authorize any FTP host or account configuration. The production operator confirms the destination and physical account confinement. No coding agent accesses hosting, server files, secrets, backups, migrations, or manual deployment.
