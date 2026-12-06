# P611 Test Plan
1. Run `npm run verify:p611`.
2. Run `node scripts/check-typescript-syntax.mjs` and `python3 scripts/verify-migrations.py`.
3. Build web app with the repository's production build command when dependencies are available.
4. Sign in with finance:view and verify period selector, run statuses, waiver queue and evidence history.
5. Sign in with finance:manage and submit a waiver request for a valid exception run.
6. Verify requester cannot approve own waiver; another finance:period:close user can decide.
7. Verify users without finance:view cannot open finance workspace and users without close permission cannot close/review.
8. Verify period close response explains blockers and refreshes evidence history.
9. Verify small-screen responsive layout and keyboard navigation.
10. Verify tenant isolation, API error states, empty states and loading states in browser UAT.
