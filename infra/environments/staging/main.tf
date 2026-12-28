# Same module as production, on staging.<domain>: the release is checked here
# before production moves to the same tag.
module "site" {
  source = "../../modules/site"

  name           = "portfolio-staging"
  image          = var.image
  canonical_host = local.hostname
  environment = {
    # Keeps staging out of search engines. The preview image is already built with it (prerendered pages); this
    # covers what the server renders on request (robots.txt, 404).
    NUXT_SITE_INDEXABLE = "false"
  }
}

locals {
  hostname = "staging.${var.domain}"
}

# The CNAME moved to environments/access: the key of staging has no right on the domain. The record itself stays.
removed {
  from = scaleway_domain_record.staging

  lifecycle {
    destroy = false
  }
}

# Needs that CNAME in place: Scaleway issues the certificate through an HTTP-01 challenge.
resource "scaleway_container_domain" "staging" {
  container_id = module.site.container_id
  hostname     = local.hostname
}
