# Serverless SQL Database: PostgreSQL that scales to zero, billed per vCPU-second
# while queries run. Lot 2 (private area) is its first user.
resource "scaleway_sdb_sql_database" "this" {
  name    = var.name
  version = var.postgresql_version
  min_cpu = var.min_cpu
  max_cpu = var.max_cpu

  # Holds the applications and the contacts: turning the private area off must fail rather than erase them.
  lifecycle {
    prevent_destroy = true
  }
}

# Serverless SQL authenticates with IAM and refuses GRANT and REVOKE, so the rights of an account are its permission
# set. Two accounts (Spec 21): the site reads and writes rows, only the migrations may change the tables. The site can
# therefore not remove the trigger that protects the audit log.
locals {
  accounts = {
    site = {
      permission_set = "ServerlessSQLDatabaseDataReadWrite"
      description    = "Nitro server of the portfolio: rows of the database, not its tables."
    }
    migrations = {
      permission_set = "ServerlessSQLDatabaseReadWrite"
      description    = "Migrations of the portfolio database, run by the deployment."
    }
  }
}

resource "scaleway_iam_application" "this" {
  for_each = local.accounts

  name        = "${var.name}-${each.key}"
  description = each.value.description
}

resource "scaleway_iam_policy" "this" {
  for_each = local.accounts

  name           = "${var.name}-${each.key}-database"
  application_id = scaleway_iam_application.this[each.key].id

  rule {
    project_ids          = [var.project_id]
    permission_set_names = [each.value.permission_set]
  }
}

# Scaleway ends every key after a year at most, and writes that date itself when none is asked for: Terraform then saw a
# difference and made both keys again at every run. The date is asked for, and moves only when a key is due.
resource "time_rotating" "key" {
  for_each = local.accounts

  rotation_days = 180
}

resource "scaleway_iam_api_key" "this" {
  for_each = local.accounts

  application_id = scaleway_iam_application.this[each.key].id
  description    = each.value.description
  # 335 days: five months of margin for the first deployment after the rotation, which is what changes the key.
  expires_at = timeadd(time_rotating.key[each.key].rfc3339, "8040h")

  # The site keeps its former key until the container has the new one.
  lifecycle {
    create_before_destroy = true
  }
}
