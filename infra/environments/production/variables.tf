variable "project_id" {
  description = "Scaleway project holding the portfolio."
  type        = string
}

variable "domain" {
  description = "Canonical domain of the site."
  type        = string
  default     = "arthurhamelin.fr"
}

variable "image" {
  description = "Released image of the site, pinned to its version tag."
  type        = string

  # The probes would call these images dead, and Scaleway would refuse the deployment.
  validation {
    condition     = !can(regex(":(0|1)\\.|:2\\.0\\.0$", var.image))
    error_message = "This image has no /api/health, which the probes of modules/site ask since the version after 2.0.0. To go back to it, set health_path to \"/\" there first."
  }
}

variable "enable_private_area" {
  description = "Creates the database and the secrets of lot 2 (private area)."
  type        = bool
  default     = false
}

variable "database_min_cpu" {
  description = "vCPU of the database kept awake. 0: free when idle, a few seconds of wait at the first screen (Spec 21)."
  type        = number
  default     = 0
}

variable "private_area_secrets" {
  description = "Secrets of the private area that Arthur provides, by the name of their environment variable."
  type        = map(string)
  sensitive   = true
  default     = {}

  validation {
    condition     = length(setsubtract(keys(var.private_area_secrets), ["NUXT_ADMIN_SETUP_TOKEN", "NUXT_ANTHROPIC_API_KEY", "NUXT_MAIL_PASSWORD"])) == 0
    error_message = "Unknown name in private_area_secrets."
  }

  validation {
    condition     = length(lookup(var.private_area_secrets, "NUXT_ADMIN_SETUP_TOKEN", "")) == 0 || length(lookup(var.private_area_secrets, "NUXT_ADMIN_SETUP_TOKEN", "")) >= 43
    error_message = "The setup token holds 32 random bytes at least: openssl rand -hex 32."
  }
}
