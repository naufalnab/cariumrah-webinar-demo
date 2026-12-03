# Release Notes — CU-MK-004 V002 (Cinematic Scroll Experience)

- **Repository:** `https://github.com/naufalnab/cariumrah-webinar-demo`
- **Baseline Commit (`main`):** `6fa33cc901cdd890a46fb8cb6ca5d139b431819d`
- **Implementation Branch:** `feat/cinematic-scroll-hero`
- **Latest Verified Commit:** `7f52dc6` (plus this release doc update)
- **Pull Request / Merge Status:** Pending — local branch is committed and verified, but remote push is blocked in the current environment (`schannel: SEC_E_UNTRUSTED_ROOT (0x80090325)` on HTTPS; `Permission denied (publickey)` on SSH; `gh` CLI not installed).
- **Target Production URL:** `https://naufalnab.github.io/cariumrah-webinar-demo/`
- **Production Verification Status:** Pending (cannot deploy or verify live URL until pushed and merged to `main`).

## Rollback Instructions
If regression occurs after merging to `main`:
```powershell
git checkout main
git revert --no-commit <merge-commit-sha>..HEAD
git commit -m "revert: rollback CU-MK-004 V002 to baseline 6fa33cc"
git push origin main
```
Or reset `main` to `6fa33cc901cdd890a46fb8cb6ca5d139b431819d` if authorized.
