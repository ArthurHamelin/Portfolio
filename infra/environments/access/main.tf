# Who may deploy what: applied by hand with Arthur's own key, never by a workflow. The rights of a key are given per
# project, so staging has a project of its own: its key, which no one approves, cannot reach production.
# The API keys are not here, or their secret would be in the state: infra/scripts/deploy-key.sh makes them.
resource "scaleway_account_project" "staging" {
  name        = "portfolio-staging"
  description = "Staging of the portfolio, apart from production."

  # Deleting a project cannot be undone.
  lifecycle {
    prevent_destroy = true
  }
}

resource "scaleway_object_bucket" "staging_state" {
  name       = var.staging_state_bucket
  project_id = scaleway_account_project.staging.id

  versioning {
    enabled = true
  }

  lifecycle_rule {
    id      = "expire-old-states"
    enabled = true
    noncurrent_version_expiration {
      noncurrent_days = 90
    }
  }
}

locals {
  # Reading and writing a state and its lock file, without the right to change or delete the bucket.
  state_permissions = [
    "ObjectStorageBucketsRead",
    "ObjectStorageObjectsDelete",
    "ObjectStorageObjectsRead",
    "ObjectStorageObjectsWrite",
  ]

  deployers = {
    staging = {
      project_id          = scaleway_account_project.staging.id
      project_permissions = concat(local.state_permissions, ["ContainersFullAccess"])
      # No right on the organization, hence none on the accounts of others.
      organization_permissions = []
    }
    production = {
      project_id = var.project_id
      project_permissions = concat(local.state_permissions, [
        "ContainersFullAccess",
        "DomainsDNSFullAccess",
        "SecretManagerFullAccess",
        "ServerlessSQLDatabaseFullAccess",
      ])
      # Makes the two accounts of the database. It can give itself any right: this key only exists behind Arthur's
      # approval, in the GitHub environment "production".
      organization_permissions = ["IAMManager"]
    }
  }
}

resource "scaleway_iam_application" "deployer" {
  for_each = local.deployers

  name        = "portfolio-${each.key}-deploy"
  description = "Deployments of ${each.key} by GitHub Actions."
}

resource "scaleway_iam_policy" "deployer" {
  for_each = local.deployers

  name           = "portfolio-${each.key}-deploy"
  application_id = scaleway_iam_application.deployer[each.key].id

  rule {
    project_ids          = [each.value.project_id]
    permission_set_names = each.value.project_permissions
  }

  dynamic "rule" {
    for_each = length(each.value.organization_permissions) > 0 ? [each.value.organization_permissions] : []
    content {
      organization_id      = scaleway_iam_application.deployer[each.key].organization_id
      permission_set_names = rule.value
    }
  }
}

# The zone belongs to production, so the key of staging cannot write this record.
resource "scaleway_domain_record" "staging" {
  dns_zone = var.domain
  name     = "staging"
  type     = "CNAME"
  data     = "${var.staging_container_hostname}."
  ttl      = 300
}
