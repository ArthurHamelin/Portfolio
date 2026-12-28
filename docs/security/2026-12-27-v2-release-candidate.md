# Security review of the V2 release candidate

The big review of Spec 21 (“Security reviews”, third one), for issue #262.

- **Commit reviewed:** `2994ef0` on `dev`, 2026-12-27.
- **Model used:** the one Spec 21 asks for, two reviewers on separate halves of the scope, each finding checked a second time.
- **How:** a clean checkout, the strict release build, the area running locally with made-up data. Production and other services were not touched.

## Verdict

No critical or high finding. Two medium ones, of which one is still open, and six low ones, all fixed. The public site can be released with the private area off. **The area stays off until the open one is settled.**

| Scope | Verdict |
|---|---|
| Authentication, session, access control | sound, one low finding |
| Input and output, mail headers, previews, exports | sound |
| Letters and the model draft | two low findings |
| Applications, link previews | sound |
| Outreach | two low findings |
| Secrets and configuration, personal data | one low finding |
| Infrastructure, supply chain and CI | two medium findings |
| The public site | sound |

## Findings

| # | Severity | What | State |
|---|---|---|---|
| 1 | Medium | The credentials and the Terraform state of staging and production are not separated enough in CI | **Open**, the code is ready (decision 135): the settings are Arthur's to change, or the risk his to accept in writing. The details were given to him outside this public repository |
| 2 | Medium | Spec 21 asks for an audit of the dependencies in CI, and there was none | Fixed: `pnpm audit` stops the checks and the release on a known high or critical vulnerability of what the site runs on; two transitive packages raised by an override |
| 3 | Low | The daily cap of e-mails was not strict under two requests at once when only the password was set up (`server/repositories/mails.ts`) | Fixed: both ways to sign in are locked, `holdSignIns` |
| 4 | Low | Same for the daily cap of the model drafts (`server/repositories/letterDrafts.ts`) | Fixed, same way |
| 5 | Low | An objection covered the current address of the person, not the one the e-mail had left to when it had changed since (`server/repositories/objections.ts`) | Fixed: each sending keeps the hash of its address, and the objection covers them all |
| 6 | Low | A surname joined by a hyphen other than the one of the keyboard could stay in the offer sent to the model (`server/utils/letterDraft.ts`) | Fixed: every dash of Unicode is read as a hyphen |
| 7 | Low | The audit log kept a shortened address of the recipient, which outlived an objection | Fixed: it keeps no address |
| 8 | Low | Four password checks at once could take up to half the memory of the container | Fixed: two at once |

Findings 3, 5, 6 and 7 have a test each; finding 4 is fixed by the same function as 3. None could be used on the live site: the area is not in production.

## Known advisory left aside

`GHSA-mrhx-c7xc-m3w5`, high, in the zod 3 that `@nuxt/content` brings. That code reads `content/` while the site is built, and nothing a visitor sends reaches it. It is named in `pnpm-workspace.yaml`, to take out when `@nuxt/content` moves to zod 4. **To be confirmed by Arthur.**

## Not checked

What only the real services can show, to do before the area is switched on:

- the headers Scaleway sets (`X-Real-IP`, `Host`, the one of the nightly call) and the rights of the database credential;
- a restore of the database at Scaleway;
- a real e-mail, and a real request to the model;
- the settings of the GitHub repository and of its environments;
- the published Docker image itself (its content is checked by `check-image.sh`).
