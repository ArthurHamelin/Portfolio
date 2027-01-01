variable "project_id" {
  description = "Scaleway project of production, which also holds the domain."
  type        = string
}

variable "domain" {
  description = "Domain whose zone is served by Scaleway."
  type        = string
  default     = "arthurhamelin.fr"
}

variable "staging_state_bucket" {
  description = "Globally unique name of the bucket holding the Terraform state of staging."
  type        = string
  default     = "arthurhamelin-tfstate-staging"
}

variable "staging_container_hostname" {
  description = "Scaleway hostname of the staging container (output container_hostname of environments/staging)."
  type        = string
  default     = "portfoliostaging473801f2-portfolio-staging.functions.fnc.fr-par.scw.cloud"
}
