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

# The secrets of the private area that Arthur provides, each from the GitHub secret of the same name as its environment
# variable. GitHub hands over an empty value for a secret that is not set.

variable "admin_setup_token" {
  description = "NUXT_ADMIN_SETUP_TOKEN: opens /admin/setup, only while a passkey is being registered. Empty: the page answers 404."
  type        = string
  sensitive   = true
  default     = ""

  validation {
    condition     = var.admin_setup_token == "" || length(var.admin_setup_token) >= 43
    error_message = "The setup token holds 32 random bytes at least: openssl rand -hex 32."
  }
}

variable "anthropic_api_key" {
  description = "NUXT_ANTHROPIC_API_KEY: the drafts by the model (Spec 26). Empty: they are off."
  type        = string
  sensitive   = true
  default     = ""
}

variable "mail_password" {
  description = "NUXT_MAIL_PASSWORD: the mailbox the e-mails leave from (Spec 22). Empty: none leaves."
  type        = string
  sensitive   = true
  default     = ""
}
