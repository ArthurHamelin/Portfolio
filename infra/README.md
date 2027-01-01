# Portfolio infrastructure

Terraform code that runs [arthurhamelin.fr](https://arthurhamelin.fr) on Scaleway, in Paris. The site is the Nuxt app at the root of this repository: its public pages are prerendered and served by a Nitro server, published as a container image on GHCR (#47, #48). Tool versions are in the root `mise.toml` (`mise install` at the root of the repository).

## Architecture

```mermaid
flowchart LR
  visitor((Visitor)) -->|HTTPS| dns
  subgraph scw[Scaleway, fr-par]
    dns[Domains and DNS<br/>arthurhamelin.fr<br/>ALIAS @, CNAME www]
    container[Serverless Container<br/>Nitro server]
    sql[(Serverless SQL Database<br/>PostgreSQL)]
    secrets[Secret Manager<br/>secrets of the container]
    state[(Object Storage<br/>Terraform state, versioned)]
  end
  ghcr[GHCR image<br/>released by the site repo] -->|pulled at deploy| container
  dns --> container
  container -->|IAM key, lot 2| sql
  secrets -->|environment, lot 2| container
```

| Piece | Why |
| --- | --- |
| Serverless Container | Runs the image of the site. Production always keeps one instance awake, about 2.60 € a month incl. VAT (decision 145); staging sleeps after 15 minutes without a visit, and its next visitor waits about six seconds. |
| Domain and DNS at Scaleway | The canonical host is the bare domain, which needs an `ALIAS` record; DNS hosting is free for domains registered at Scaleway. |
| Serverless SQL Database | PostgreSQL billed per second of query, for the private area (lot 2). Off until `enable_private_area = true`. |
| Secret Manager | Keeps the secrets of the private area. Off until `enable_private_area = true`. |
| Object Storage | Remote state, versioned, locked with a lock file. |

Security headers are set by the Nitro server inside the image, not here.

## Layout

```
bootstrap/                 one-off: state bucket
modules/site/              namespace + container, nightly purge of the private area
modules/dns/               web records (ALIAS @, CNAME www)
modules/database/          Serverless SQL Database + one IAM key for the site, one for the migrations
modules/secrets/           secrets drawn or given, kept in Secret Manager
modules/mailbox/           iCloud+ mailbox: verification, SPF, MX, DKIM records
environments/production/   arthurhamelin.fr and www
environments/staging/      staging.arthurhamelin.fr, same module, not indexed
environments/mail/         the domain's mailbox records, own state, applied by hand
environments/access/       project of staging, accounts of the deployments and their rights, applied by hand
```

## First setup

1. Create a Scaleway project and an API key.
2. Transfer `arthurhamelin.fr` to Scaleway Domains and DNS (auth code from the previous registrar), then set its name servers to Scaleway's.
3. `cd infra/bootstrap && terraform init && terraform apply -var project_id=…`: creates the state bucket.
4. Once the transfer is done: `cd infra/environments/production`, copy `terraform.tfvars.example` to `terraform.tfvars`, then `terraform init && terraform plan`.
5. `terraform apply`: creates the container, the DNS records, and binds the domains.

Credentials come from the environment: `SCW_ACCESS_KEY`, `SCW_SECRET_KEY`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` (the same Scaleway key, for the S3 backend).

On a Mac, keep the key in the Keychain rather than in a file or the shell history. Store it once (each command prompts for the value):

```sh
security add-generic-password -U -s portfolio-scaleway -a access_key -w
security add-generic-password -U -s portfolio-scaleway -a secret_key -w
security add-generic-password -U -s portfolio-scaleway -a project_id -w
```

Then, in each new terminal, from the repository root: `source infra/scripts/scw-env.sh`. It exports the four variables above, plus `TF_VAR_project_id` (the project of production), so `-var project_id=…` is no longer needed. After rotating the key in the console, run the first two commands again (`-U` replaces the old value).

## Deployment keys

GitHub Actions never holds Arthur's own key. Each GitHub environment has a key of its own, made for a Scaleway account that `environments/access` describes:

| | `staging` | `production` |
| --- | --- | --- |
| Used by | every push to `dev`, without approval | `main` only, after Arthur's approval |
| Scaleway project | `portfolio-staging`, which holds nothing else | the one of the site, the domain and the database |
| Terraform state | bucket `arthurhamelin-tfstate-staging` | bucket `arthurhamelin-tfstate` |
| Rights | containers, objects of its bucket | containers, objects, DNS, secrets, database, and IAM for the accounts of the database |

Scaleway gives rights per project: that is why staging has its own. The CNAME of staging is in the zone of production, so `environments/access` writes it: when the staging container is made again, put its new hostname (`terraform output container_hostname`) there and apply.

Both environments use the same names, and nothing of the cloud is set on the repository itself, where any workflow could read it:

| Name | Kind | Environment |
| --- | --- | --- |
| `SCW_ACCESS_KEY`, `SCW_SECRET_KEY`, `SCW_PROJECT_ID`, `SCW_ORGANIZATION_ID` | secrets | both |
| `TERRAFORM_STATE_BUCKET` | variable | both (read by staging) |
| `PRODUCTION_IMAGE`, `ENABLE_PRIVATE_AREA` | variables | `production` |
| `NUXT_MAIL_PASSWORD`, `NUXT_ANTHROPIC_API_KEY`, `NUXT_ADMIN_SETUP_TOKEN` | secrets | `production`: staging has no private area |

`UMAMI_WEBSITE_ID` stays a variable of the repository: it is public, and a preview is built without Umami.

**To give an environment its key, or change it**, on Arthur's Mac, from the root of the repository. The secret goes from Scaleway to GitHub without being shown:

```sh
source infra/scripts/scw-env.sh
terraform -chdir=infra/environments/access init && terraform -chdir=infra/environments/access apply
infra/scripts/deploy-key.sh staging      # or production
```

The key in the Keychain must then be one of Arthur's own user, owner of the organization: a key of an application cannot make projects and accounts. Give it a short expiry.

Then deploy, and delete the former key in the console once that worked. The Scaleway organization limits a key to one year: the first two end on 2027-12-29, and a deployment fails after that until this is done again.

## Staging

`staging.arthurhamelin.fr` runs a preview image: content placeholders allowed, every page noindex (built with `SITE_INDEXABLE=false`). Every push to `dev` deploys it: `.github/workflows/preview.yml` builds and pushes `ghcr.io/arthurhamelin/portfolio:preview-<commit>` (12 characters), then applies `environments/staging` with it, one run at a time. A `preview-*` tag publishes the image of any other commit without deploying it.

By hand, from the repository root, with Arthur's own key turned to the project of staging and its bucket:

```sh
source infra/scripts/scw-env.sh
cd infra/environments/access && terraform init
export TF_VAR_project_id=$(terraform output -json deployers | jq -r .staging.project_id)
export AWS_ACCESS_KEY_ID="$SCW_ACCESS_KEY@$TF_VAR_project_id"
cd ../staging && terraform init -reconfigure
terraform apply -var image=ghcr.io/arthurhamelin/portfolio:preview-<commit>
```

Close that terminal afterwards: the other configurations need the project of production.

The GHCR package must stay public: Serverless Containers only pull from public external registries.

## Mail

The domain's mailbox is hosted by iCloud+ (Custom Email Domain). Its records live in `environments/mail`, with their own state, so a site deployment never touches them:

```sh
source infra/scripts/scw-env.sh
cd infra/environments/mail && terraform init && terraform apply
```

Mails of the private area leave from a mailbox at OVHcloud (its SPF include and DKIM records are in the same configuration), not from Scaleway Transactional Email, whose rules exclude them (Spec 22). The Transactional Email module is gone: its SPF, DMARC and blackhole MX at the apex would have clashed with the records above.

## Private area (lot 2)

Off until the variable `ENABLE_PRIVATE_AREA` of the `production` GitHub environment is `true`, which only Arthur sets, after the security review of the whole (Spec 21).

**Accounts of the database.** The site gets `ServerlessSQLDatabaseDataReadWrite`: it reads and writes rows. Only the key of the migrations gets `ServerlessSQLDatabaseReadWrite`, which can change the tables; it is never given to the container. The deployment key needs `ServerlessSQLDatabaseFullAccess`, `SecretManagerFullAccess` and `IAMManager` on top of its present rights.

**Age of these two keys.** Scaleway ends every key after a year at most. The first deployment more than 180 days after a key was made changes it, and the site keeps the former one until its container has the new one. A key lasts 335 days: without any deployment for that long, the private area loses its database until the workflow runs again.

**Deployment.** The approved run creates or updates the database, applies the migrations of the version in `PRODUCTION_IMAGE` (read at its Git tag), then deploys the image. A migration that fails stops the run, and the site keeps its present image.

**Going back to an earlier version.** Set `PRODUCTION_IMAGE` to its tag, then run the workflow by hand on `main` and approve it. The probe follows the image: `/api/health` since 2.0.1, `/` for the versions before, which have no such route (`infra/modules/site`). The private area stays on in Terraform (see below) and its data stays, but a 1.x does not show it. The migrations are not undone.

**Turning it off.** Setting the variable back to `false` makes the plan fail on purpose: the database and the key of the objections are protected from deletion (`prevent_destroy`). Deleting them is a change of code, not of a variable.

**Database asleep.** `database_min_cpu = 0`: free when idle, a few seconds at the first screen. `1` keeps it awake, billed all month.

**First sign-in, or every passkey lost:**

1. On the Mac, once: store the password of the mailbox, and the key of the Claude Console if it is used, in the Keychain (the two commands are at the top of `infra/scripts/private-area-secrets.sh`). Then `infra/scripts/private-area-secrets.sh with-token` draws a setup token, copies it, and writes the three as secrets of the GitHub environment `production`, one each, under the name of their environment variable. No pull request can read them.
2. Run the workflow on `main` and approve it, then open `/admin/setup`, paste the token and register the passkey (or, there too, a password with its six-digit codes). Keep the page open or the token at hand: it is written nowhere else, and running step 1 again draws another one.
3. `infra/scripts/private-area-secrets.sh without-token` deletes the token from GitHub. Then run the workflow again: the page answers 404 from then on.

**Secrets**, all in Secret Manager under `/portfolio-production`, and in the Terraform state, whose bucket is private:

| Secret | Comes from | To rotate it |
| --- | --- | --- |
| `NUXT_APP_SECRET` | drawn by Terraform | raise its number in `environments/production/main.tf`; every session ends, and the password with its codes must be set up again |
| `NUXT_IP_HASH_KEY` | drawn by Terraform | same; the hashes of the audit log no longer match the new ones |
| `NUXT_PURGE_SECRET` | drawn by Terraform | same; the nightly purge receives the new one in the same run |
| `NUXT_MONITORING_SECRET` | drawn by Terraform | same; type the new one on `/monitoring` and in the monitoring tool, if there is one |
| `NUXT_SUPPRESSION_KEY` | drawn by Terraform | **never**: without it the addresses that objected are no longer recognised. Keep a copy outside Scaleway |
| `NUXT_DATABASE_URL` | IAM key of the site | by itself (see “Age of these two keys”), or at once: `terraform apply -replace='module.database[0].scaleway_iam_api_key.this["site"]'` |
| key of the migrations | IAM key, in the state only | the same with `"migrations"` |
| `NUXT_ADMIN_SETUP_TOKEN` | Arthur, for one passkey | see above; absent the rest of the time |
| `NUXT_ANTHROPIC_API_KEY` | Arthur, optional: the first draft of a letter (Spec 26) | a new key in the Claude Console, in the Keychain, then `infra/scripts/private-area-secrets.sh without-token` and the workflow, then delete the old one |
| `NUXT_MAIL_PASSWORD` | Arthur: the password of the mailbox `bonjour@` at OVHcloud (Spec 22) | change it in the OVHcloud console, then in the Keychain, run `infra/scripts/private-area-secrets.sh without-token` and the workflow; between the two no e-mail leaves |

**First draft of a letter.** Without `NUXT_ANTHROPIC_API_KEY` its button is absent. In the Claude Console, make a workspace for it alone, with a monthly spend limit of 10 $ (Arthur's choice), then a key in that workspace. Staging has no private area, so it needs no key. The script of the Keychain asks Anthropic whether the key holds before it sends it, and the site asks again when it runs: a refused key switches the drafts off, and the dashboard and an e-mail say so (Spec 26). `gh secret delete NUXT_ANTHROPIC_API_KEY --env production`, then the workflow, turns the feature off; delete it from the Keychain too, or the script would write it again.

**Nightly purge.** A timer of the container calls `POST /api/internal/purge` at 04:17, Paris time: it deletes the contacts three years after their last exchange, the applications three years after their last change, the entries of the audit log after twelve months, and the expired sessions (Spec 21). A run that deletes someone shows on the security screen, by numbers only; every run is in `audit_log` (`action = 'data.purged'`) and in the logs of the container (`[purge]`). A run that fails is made up for by the next one. The dashboard warns when no run succeeded for two days. By hand, without leaving the secret in the history: `read -rs SECRET; printf 'Authorization: Bearer %s' "$SECRET" | curl -X POST -H @- https://arthurhamelin.fr/api/internal/purge`.

**Monitoring.** `https://arthurhamelin.fr/monitoring` says whether the database, the mailbox, Anthropic and Umami answer. Its secret is `NUXT_MONITORING_SECRET`: read it once in the Scaleway console (Secret Manager, `/portfolio-production`), then let Safari keep it. A monitoring tool calls `/api/monitoring` with the header `Authorization: Bearer <secret>`: 200 when all is well, 503 otherwise. Every five minutes at most: each call signs in to the mailbox. That call leaves the database asleep; do not add `?database=true` to a call that repeats, it would be billed all month (Spec 21, “Monitoring”).

**Restoring a backup.** Scaleway backs the database up every day and keeps seven days ([its documentation](https://www.scaleway.com/en/docs/serverless-sql-databases/how-to/manage-backups/)). A backup brings back what was deleted after it: people who objected, a passkey taken away, a setup token already used. All of it must go again **before the site reaches the restored database**. Work in an empty folder on an encrypted disk (the files hold ids, hashes and the audit log, no e-mail address), with the address of the migrations: `URL=$(terraform output -raw migration_url)`.

1. Cut the site off: in the console, IAM, Policies, delete `portfolio-site-database`. Check that signing in on `/admin` now fails; if it still works, stop here.
2. `psql "$URL" -v ON_ERROR_STOP=1 -f <repository>/infra/scripts/before-restore.sql` writes what still exists.
3. In the console: Serverless SQL Databases, the database, Backups, “Restore database”.
4. `psql "$URL" -v ON_ERROR_STOP=1 -f <repository>/infra/scripts/after-restore.sql` changes nothing: it counts the rows of the backup that did not exist any more at step 2. Read the numbers, then run it again with one of these:
   - `-v apply=all` when these rows had been deleted on purpose: they are deleted again;
   - `-v apply=objections` when the restore is there to bring them back, after an accident: they stay. What had been deleted on purpose since the backup comes back with them, so Arthur deletes it again by hand; the audit log says how many contacts and when.

   Both put the objections, the used tokens and the audit log back, take away the passkeys removed and the password changed since, and end every session.
5. Run the workflow on `main`: it creates the policy again, and the site reaches the database.
6. Call the purge by hand (above), delete the folder.

If the database can no longer be read at step 2, nothing says what was deleted since the backup: skip step 4, delete the rows of `sessions` and `password_sign_ins`, and any passkey removed lately with `psql`, and Arthur deletes the rest again from memory, starting with the objections, whose e-mails are in his mailbox.

Every path above was rehearsed on 2026-12-25 on PostgreSQL 16 with `pg_dump` and `pg_restore` (the format Scaleway exports) and made-up contacts. To do once on Scaleway itself before the area is switched on, since its database does not exist yet.

## Continuous integration

`.github/workflows/terraform.yml` runs only when `infra/` changes. Every pull request runs `fmt`, `validate`, TFLint and a Trivy configuration scan, and gets no key: a plan reads the state, which holds secrets. To see the plan of production, run the workflow by hand on `main` with `plan_only`, and approve it. A merge to `main` applies it after approval on the `production` GitHub environment, the migrations of the database included once the private area is on. A new release of the site is deployed by setting the variable `PRODUCTION_IMAGE` of the `production` environment to the new tag (`gh variable set PRODUCTION_IMAGE --env production`), then running the workflow by hand on `main`.

## Cost

Inside the free tiers for the public site. The private area adds the database (per second of query) and Secret Manager (per secret and per read): re-read both prices before turning it on.
