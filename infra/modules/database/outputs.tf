locals {
  # The host, port, database and TLS of the endpoint, without its scheme: the account and its key go before them.
  database_address = trimprefix(scaleway_sdb_sql_database.this.endpoint, "postgres://")
}

# Each address names its own account only: the deployment makes the key of the migrations before the one of the site.
output "connection_url" {
  description = "PostgreSQL URL for the Nitro server, credentials included."
  sensitive   = true
  value = format(
    "postgres://%s:%s@%s",
    scaleway_iam_application.this["site"].id,
    scaleway_iam_api_key.this["site"].secret_key,
    local.database_address,
  )
}

output "migration_url" {
  description = "PostgreSQL URL for the migrations, credentials included. Never given to the container."
  sensitive   = true
  value = format(
    "postgres://%s:%s@%s",
    scaleway_iam_application.this["migrations"].id,
    scaleway_iam_api_key.this["migrations"].secret_key,
    local.database_address,
  )
}
