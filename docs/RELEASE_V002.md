# Release Notes — CU-MK-004 V002 (Cinematic Scroll Experience)

- **Repository:** `https://github.com/naufalnab/cariumrah-webinar-demo`
- **Baseline Commit (`main`):** `6fa33cc901cdd890a46fb8cb6ca5d139b431819d`
- **Implementation Branch:** `feat/cinematic-scroll-hero`
- **Implementation Commit:** `eaa06b4`
- **Pull Request:** Not created (blocked by outbound TLS/SChannel error and missing `gh` CLI)
- **Merge Status:** Pending push & merge from `feat/cinematic-scroll-hero` into `main`
- **Deployment URL:** `https://naufalnab.github.io/cariumrah-webinar-demo/`
- **Production Verification Status:** Pending (local build and `/cariumrah-webinar-demo/` subpath QA verified 25/25 passing; live GitHub Pages deployment not updated because `git push` is blocked in this environment)

## Blocker Details
`git push -u origin feat/cinematic-scroll-hero` failed with:
`fatal: unable to access 'https://github.com/naufalnab/cariumrah-webinar-demo/': schannel: SEC_E_UNTRUSTED_ROOT (0x80090325) - The certificate chain was issued by an authority that is not trusted.`

## Next Steps to Complete Release
From a machine/network with trusted GitHub TLS access:
```powershell
git push -u origin feat/cinematic-scroll-hero
gh pr create --title "feat: CU-MK-004 V002 cinematic scroll experience" --base main --head feat/cinematic-scroll-hero
```
After merging into `main`, verify `https://naufalnab.github.io/cariumrah-webinar-demo/`.

## Rollback Instructions
If a regression is found after merging to `main`:
```powershell
git checkout main
git revert <merge-commit-sha>
git push origin main
```
