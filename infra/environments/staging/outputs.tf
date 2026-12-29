output "url" {
  description = "URL of the staging site."
  value       = "https://${local.hostname}"
}

output "container_hostname" {
  description = "Scaleway hostname of the container, target of the CNAME of environments/access."
  value       = module.site.default_hostname
}
