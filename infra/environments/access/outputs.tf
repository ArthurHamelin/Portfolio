output "deployers" {
  description = "Account and project of each deployment key, read by infra/scripts/deploy-key.sh."
  value = {
    for name, deployer in local.deployers : name => {
      application_id  = scaleway_iam_application.deployer[name].id
      project_id      = deployer.project_id
      organization_id = local.organization_id
    }
  }
}
