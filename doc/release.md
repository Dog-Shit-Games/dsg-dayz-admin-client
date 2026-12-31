# Release from Windows

Publication is a separate manual step. A commit, tag or build never uploads the mod.

## Before packaging

Use a trusted Windows workstation with Git, PowerShell 7.2+, Node.js 22+, DayZ Tools and SteamCMD. Check the installed command syntax before use. Review the [DayZ Tools terms](https://store.steampowered.com/eula/830640_eula_0) and [Bohemia publishing guide](https://community.bistudio.com/wiki/DayZ%3AModding_Basics#Publishing). Confirm distribution rights for all included content. Do not distribute proprietary tools or private keys.

Never run unreviewed changes on a workstation with signing keys or a logged-in publisher session. Public CI runs only synthetic package tests, static checks and fixture comparisons with read-only repository permissions. Keep credentials out of CI and review workflow and script changes before a trusted local release.

Compare outbound requests with the [privacy disclosure](../PRIVACY.md) and verify the dashboard with a real DayZ server. See the [test checklist](testing.md) for live rollout checks.

## Build and sign

Create a key pair with DSUtils. Use a lowercase key name. Store release keys outside the checkout. Restrict the private key to the build account and keep a secure backup. Set the two paths in the current PowerShell session.

```powershell
$env:DSG_SIGNING_KEY = 'C:\signing\dsgadmin.biprivatekey'
$env:DSG_PUBLIC_KEY = 'C:\signing\dsgadmin.bikey'
.\scripts\release.ps1 -Version 0.2.0 -Trial
```

Set `-Tools` if the DayZ Tools `Bin` directory is outside the default Steam library. For development, supply a disposable pair and add `-Trial` to build from a working tree under `build/`. The publishing script only accepts tagged builds from `dist/`.

The [0.2.0 distribution review](distribution-review.md) covers a historical artifact. Use a new version for changed code and repeat the traffic and distribution review, including any new optional features. For a release, update `DSGHeartbeatAgent.version` in `DSGHeartbeat.c` and confirm the matching receiver supports that contract. Remove `-Trial` and run from a clean checkout of the exact source commit. The script verifies the version and runs checks. It stages only approved code, invokes FileBank, compares the archive listing, checks for secrets, signs the PBO and requires explicit success from DSCheckSignatures. Review `dist/<version>/@DSGAdmin`, `SHA256SUMS` and `commit.txt`. The secret scan is heuristic. Inspect all six distributed files manually. Archive the entire version folder for rollback. Smoke-test a copy so DayZ cannot modify the retained build.

## Verify an archived package offline

From the repository root, run the shared preflight against a trusted local copy with no concurrent writers. Use the package folder containing `@DSGAdmin`, `SHA256SUMS` and `commit.txt`. For a trial, pass the trial folder printed by the builder. For a release, obtain the expected full commit ID and manifest digest from a separately protected build record.

```powershell
.\scripts\verify-package.ps1 -PackagePath $trialFolder -Version $version -Trial
.\scripts\verify-package.ps1 -PackagePath $releaseFolder -Version $version -Commit $sourceCommit -ManifestSHA256 $trustedDigest
```

At the original trusted build, record `(Get-FileHash -LiteralPath (Join-Path $releaseFolder 'SHA256SUMS') -Algorithm SHA256).Hash` separately from the archive. The verifier also accepts a commit alone for an internal consistency check. The optional digest binds the exact manifest bytes, including line endings, to the independently recorded value. Matching local hashes alone cannot establish provenance. An altered package can come with a replacement manifest.

The verifier requires exactly `LICENSE.txt`, `PRIVACY.md`, `mod.cpp`, `addons/dsgadmin.pbo`, `keys/<name>.bikey` and `addons/dsgadmin.pbo.<name>.bisign` in the upload tree. It checks exact path casing, matching lowercase key and signature names, the version in `mod.cpp`, the build marker and all six SHA-256 entries. It rejects links, reparse points, missing files and unlisted content. An existing `update.vdf` beside the manifest is allowed for a repeat update and stays outside the upload. A trial marker cannot substitute for a release commit.

This offline check never invokes Git, DayZ Tools or Steam. It cannot authenticate a signer, inspect the PBO's embedded script version or prove the payload came from the recorded source. Retain the build's archive inspection, secret scan, DSCheckSignatures result and distribution review. Repeat signature verification against the trusted public key before deployment.

## Publish one item

Use a Steam account with publishing rights. Complete Steam Guard and Workshop agreements directly with Steam. Do not put passwords in scripts or shell arguments.

Tag the packaged commit with `git tag -a v0.2.0 -m "DSG Admin 0.2.0"` and push the tag with `git push origin v0.2.0`. Substitute the actual version in every command.

Use `-WhatIf` first to check the tag, package hashes, mode and target. Pass `-ManifestSHA256 $trustedDigest` to pin the previously reviewed manifest. The publisher rechecks both the tag commit and the preflight digest after confirmation. After explicit authorization to publish publicly, remove only `-WhatIf` and keep `-ManifestSHA256 $trustedDigest`. Use the digest for the exact version being published. The script also prompts before uploading. Validate the [SteamCMD Workshop procedure](https://partner.steamgames.com/doc/features/workshop/implementation) with the installed tools.

```powershell
# Once only, after confirming this account has no existing item
.\scripts\publish.ps1 -CreateItem -Version 0.2.0 -SteamUser YourAccount -PreviewFile C:\release\preview.png -Notes 'First closed test build' -ManifestSHA256 $trustedDigest -WhatIf

# Subsequent releases
$id = (Get-Content -Raw dist\workshop-id.txt).Trim()
.\scripts\publish.ps1 -WorkshopId $id -Version 0.2.2 -SteamUser YourAccount -Notes 'Updated telemetry' -ManifestSHA256 $trustedDigest -WhatIf
```

The first upload uses a reviewed public preview under 1 MiB. The script records the assigned ID in `dist/workshop-id.txt` and keeps `dist/first-workshop.vdf` to prevent accidental duplicate creation. Back up both files with the version folders. If the result is uncertain, inspect Steam and its Workshop logs before retrying. Recover an existing item ID into the ID file instead of creating another item.

Check the Workshop page for public visibility, a prominent **PRE-ALPHA** warning, notice of expected breaking changes, the source and contract links and accurate change notes. Install afresh on one server, verify the version on the dashboard and confirm player joins without the mod before wider deployment.

## Roll back

Stop rollout immediately if gameplay, traffic or credentials are affected. Remove the mod launch argument or restore the previously verified folder and restart the affected test server. Preserve the profile separately. Republish the retained earlier version with the same `-WorkshopId` and a rollback note. Verify a fresh download and the displayed version before restoring the rest of the fleet. Rotate any exposed credentials. Record the target item, source commits, checksums, deployment and rollback outcomes privately.
