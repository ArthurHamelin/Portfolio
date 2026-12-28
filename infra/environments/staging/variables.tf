variable "project_id" {
  description = "Scaleway project of staging, apart from the one of production."
  type        = string
}

variable "domain" {
  description = "Domain whose zone is served by Scaleway."
  type        = string
  default     = "arthurhamelin.fr"
}

variable "image" {
  description = "Image under test, usually the release candidate tag."
  type        = string
}
