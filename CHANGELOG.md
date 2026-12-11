# Changelog

## [1.4.0](https://github.com/recursive-cloud/woodhouse/compare/v1.3.0...v1.4.0) (2026-12-11)


### Features

* **config:** name the field when a scalar null-clear fails validation ([#86](https://github.com/recursive-cloud/woodhouse/issues/86)) ([02f9006](https://github.com/recursive-cloud/woodhouse/commit/02f900694fbbe557019962f73792b276725d0702))
* **dress-code:** enforce conventional-commit PR titles ([#80](https://github.com/recursive-cloud/woodhouse/issues/80)) ([70845c0](https://github.com/recursive-cloud/woodhouse/commit/70845c0fb23e108b1a493328db495b1d3dfeb05b))
* **rulesets:** validate curated rule bodies at authoring time ([#87](https://github.com/recursive-cloud/woodhouse/issues/87)) ([5f363bb](https://github.com/recursive-cloud/woodhouse/commit/5f363bbdd8442a18cac29f640d24426b0afd5417))


### Bug Fixes

* **auto-approval:** protect the baseline-root config paths by default ([#85](https://github.com/recursive-cloud/woodhouse/issues/85)) ([f9b472e](https://github.com/recursive-cloud/woodhouse/commit/f9b472e43e526dc7639d15a7e3a0d83c7af7ba69))

## [1.3.0](https://github.com/recursive-cloud/woodhouse/compare/v1.2.0...v1.3.0) (2026-11-27)


### Features

* **approval:** approve only once the commit's checks pass ([#73](https://github.com/recursive-cloud/woodhouse/issues/73)) ([8e2afb3](https://github.com/recursive-cloud/woodhouse/commit/8e2afb3b882f40e4ade6078cd5bae94f29acfe37))
* **review-routing:** hand a failed bot pull request back to the owners ([#76](https://github.com/recursive-cloud/woodhouse/issues/76)) ([9a9a153](https://github.com/recursive-cloud/woodhouse/commit/9a9a15325473f56946d2a03a3506b424410d0424))
* **review-routing:** route reviewers on pull request events ([#72](https://github.com/recursive-cloud/woodhouse/issues/72)) ([62ef6b4](https://github.com/recursive-cloud/woodhouse/commit/62ef6b45061b345e50e122f7defbcc6df25b7b78))

## [1.2.0](https://github.com/recursive-cloud/woodhouse/compare/v1.1.0...v1.2.0) (2026-11-27)


### Features

* **environments:** converge deployment branch policies ([#70](https://github.com/recursive-cloud/woodhouse/issues/70)) ([658c3f6](https://github.com/recursive-cloud/woodhouse/commit/658c3f61e149da86ad25ece005318d52377e3b91))
* **settings:** manage repository environments from config ([#68](https://github.com/recursive-cloud/woodhouse/issues/68)) ([dfa2631](https://github.com/recursive-cloud/woodhouse/commit/dfa26317162fc9aeeee8ee008213758a550f625d))

## [1.1.0](https://github.com/recursive-cloud/woodhouse/compare/v1.0.0...v1.1.0) (2026-11-18)


### Features

* **settings:** opt settings sync in by config file presence ([#48](https://github.com/recursive-cloud/woodhouse/issues/48)) ([557f3ec](https://github.com/recursive-cloud/woodhouse/commit/557f3ec6c93d1a08e293296ca69d870bf35180d6))

## [1.0.0](https://github.com/recursive-cloud/woodhouse/compare/v0.1.0...v1.0.0) (2026-11-08)


### Features

* **approval:** distinguish owners from bots, gate bots on auto-merge ([#5](https://github.com/recursive-cloud/woodhouse/issues/5)) ([b2508da](https://github.com/recursive-cloud/woodhouse/commit/b2508daa2a4b2369d4f4d3bc6312507749c71ab8))
* **config:** document every field in the published JSON schema ([#21](https://github.com/recursive-cloud/woodhouse/issues/21)) ([23ec7fa](https://github.com/recursive-cloud/woodhouse/commit/23ec7fa7e36ab5a9df9ab6208f09d53f6ebacdaf))
* **config:** publish a JSON Schema and comment on invalid configuration ([226df35](https://github.com/recursive-cloud/woodhouse/commit/226df35846be5baab1732b8e47bcd158809f588f))
* **config:** upgrade to zod 4 ([03d9819](https://github.com/recursive-cloud/woodhouse/commit/03d9819770c8146d6e9a98303145ba2901830402))
* **onboarding:** offer an onboarding pull request on install ([#20](https://github.com/recursive-cloud/woodhouse/issues/20)) ([f9846fd](https://github.com/recursive-cloud/woodhouse/commit/f9846fd2f9fef386aa59ab0bf98263e753c91c5d))
* **onboarding:** onboard all-repositories installs and skip baseline-managed repos ([#33](https://github.com/recursive-cloud/woodhouse/issues/33)) ([3278c61](https://github.com/recursive-cloud/woodhouse/commit/3278c61871c455f92094dd9079f58e1968a0f796))
* polish onboarding offer, image label and App fatals ([#30](https://github.com/recursive-cloud/woodhouse/issues/30)) ([fcb65ce](https://github.com/recursive-cloud/woodhouse/commit/fcb65ce49c685ce2b3d1f20e19003153fbffac4b))
* release-please authenticates via a GitHub App installation token ([#41](https://github.com/recursive-cloud/woodhouse/issues/41)) ([c7c4f71](https://github.com/recursive-cloud/woodhouse/commit/c7c4f712b41b98f8d90ccefa0445462b49778206))
* **releases:** cut versioned releases with release-please ([#11](https://github.com/recursive-cloud/woodhouse/issues/11)) ([76e0bbb](https://github.com/recursive-cloud/woodhouse/commit/76e0bbbb8921ff1066fe587183fbe0e5d34fc4be))
* **releases:** wait for the image before re-tagging ([#15](https://github.com/recursive-cloud/woodhouse/issues/15)) ([bf21279](https://github.com/recursive-cloud/woodhouse/commit/bf212799926e8f225b072ca591c9d62d4795377c))
* **server:** log unroutable webhook deliveries ([#39](https://github.com/recursive-cloud/woodhouse/issues/39)) ([57f7d38](https://github.com/recursive-cloud/woodhouse/commit/57f7d38e2662e9bf2225df9f2ae82f2d3d39f306))
* **settings-sync:** sync and comment on merged settings pull requests ([#8](https://github.com/recursive-cloud/woodhouse/issues/8)) ([3281ed8](https://github.com/recursive-cloud/woodhouse/commit/3281ed8b43b58d23bed5fe98d8d1980a957cc3a2))
* **settings:** harden ruleset support — typed edges, honest prune ([#19](https://github.com/recursive-cloud/woodhouse/issues/19)) ([10dc4ff](https://github.com/recursive-cloud/woodhouse/commit/10dc4ff3f963a4dcd768de6e4d4150db49497f03))


### Bug Fixes

* **gatekeeper:** count each check once when CI re-runs on reopen ([#36](https://github.com/recursive-cloud/woodhouse/issues/36)) ([d83fc01](https://github.com/recursive-cloud/woodhouse/commit/d83fc0106ac2284d176f8229ebae71760d25f81f)), closes [#28](https://github.com/recursive-cloud/woodhouse/issues/28)
* **gatekeeper:** re-create a pending check on reopened PRs ([#38](https://github.com/recursive-cloud/woodhouse/issues/38)) ([81e2bb4](https://github.com/recursive-cloud/woodhouse/commit/81e2bb4041c55bd71adf2ef2cbfd7f6fd1f7cd31))
* **onboarding:** getRef does not need refs prefix ([9ab881d](https://github.com/recursive-cloud/woodhouse/commit/9ab881d47d35105fee4a3d1e2fea5a248f13db63))
* **registry:** clarify that a per-App allowlist needs no global default ([0755843](https://github.com/recursive-cloud/woodhouse/commit/0755843585151b5b287e1630adecda44bad780db))
* **settings:** resolve the baseline repository's own root configuration (issue [#26](https://github.com/recursive-cloud/woodhouse/issues/26)) ([#31](https://github.com/recursive-cloud/woodhouse/issues/31)) ([e67bdec](https://github.com/recursive-cloud/woodhouse/commit/e67bdec1b7af7f73e2b9217e90711c3bc72bc436))
