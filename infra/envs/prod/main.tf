# Production environment — wires the eight modules (PHASE5-READINESS §5 P5-14).
#
# Authored and type-checked, never applied. Topology (OD-20, ADR-013 Amendment 3):
#   Oracle Always Free Ampere A1 (arm64) in an India home region → Docker Compose →
#   Caddy → Cloudflare Tunnel → Cloudflare edge. No inbound port exists on the VM:
#   vm_host writes no ingress rule and tunnel is the only path in.
#
# Production owns the zone-level Cloudflare settings/rulesets for both zones, because
# staging shares invitationhub.store and must not fight it for the same objects.

locals {
  env           = "prod"
  generated_dir = var.generated_dir != null ? var.generated_dir : "${path.root}/.generated"

  hosts_routed = {
    marketing = var.hosts.marketing
    guest     = var.hosts.guest
    admin     = var.hosts.admin
    partners  = var.hosts.partners
    api       = var.hosts.api
  }

  hosts_store = {
    marketing = var.hosts.marketing
    guest     = var.hosts.guest
    api       = var.hosts.api
  }

  hosts_site = {
    admin    = var.hosts.admin
    partners = var.hosts.partners
  }
}

module "secrets" {
  source = "../../modules/secrets"

  env                 = local.env
  project_name        = var.doppler_project
  doppler_environment = var.doppler_environment
  manage_doppler      = var.manage_doppler
  secret_values       = var.secret_values
  generated_dir       = local.generated_dir
}

module "tunnel" {
  source = "../../modules/tunnel"

  account_id    = var.cloudflare_account_id
  name          = "ih-${local.env}-edge"
  tunnel_secret = var.cloudflare_tunnel_secret
  ingress       = [for key, host in local.hosts_routed : { hostname = host, service = "http://caddy:80", path = null }]
}

module "dns_store" {
  source = "../../modules/dns_edge"

  account_id     = var.cloudflare_account_id
  zone_name      = var.zone_store
  marketing_host = var.hosts.marketing
  guest_host     = var.hosts.guest

  records = concat(
    [for key, host in local.hosts_store : {
      name    = host == var.zone_store ? "@" : trimprefix(host, "${var.zone_store}.")
      type    = "CNAME"
      value   = module.tunnel.cname_target
      proxied = true
      ttl     = 1
      comment = "InvitationHub ${local.env} ${key} to Cloudflare Tunnel"
    }],
    [{
      name    = "www"
      type    = "CNAME"
      value   = var.zone_store
      proxied = true
      ttl     = 1
      comment = "www redirects to the apex (ENVIRONMENTS.md §2)"
    }],
  )

  # Production owns zone-level policy for this shared zone.
  manage_zone_settings = true
  manage_rulesets      = true
  access_apps          = var.access_apps_store
}

module "dns_site" {
  source = "../../modules/dns_edge"

  account_id     = var.cloudflare_account_id
  zone_name      = var.zone_site
  marketing_host = var.hosts.marketing
  guest_host     = var.hosts.guest

  records = [for key, host in local.hosts_site : {
    name    = host == var.zone_site ? "@" : trimprefix(host, "${var.zone_site}.")
    type    = "CNAME"
    value   = module.tunnel.cname_target
    proxied = true
    ttl     = 1
    comment = "InvitationHub ${local.env} ${key} to Cloudflare Tunnel"
  }]

  manage_zone_settings = true
  manage_rulesets      = true
  access_apps          = var.access_apps_site
}

module "vm_host" {
  source = "../../modules/vm_host"

  impl             = "oci_a1"
  name             = "ih-${local.env}"
  tenancy_ocid     = var.oci_tenancy_ocid
  compartment_ocid = var.oci_compartment_ocid
  oci_region       = var.oci_region
  ocpus            = var.vm_ocpus
  memory_gbs       = var.vm_memory_gbs
  ssh_public_key   = var.ssh_public_key
}

module "backup_repos" {
  source = "../../modules/backup_repos"

  env              = local.env
  compartment_ocid = var.oci_compartment_ocid != "" ? var.oci_compartment_ocid : var.oci_tenancy_ocid
  oci_region       = var.oci_region
  repo1_bucket     = var.repo1_bucket
  repo2_enabled    = var.repo2_enabled
  repo2_bucket     = var.repo2_bucket
  repo2_region     = var.aws_region
  tags             = { project = "invitationhub", env = local.env, managed-by = "opentofu" }
}

module "postgres_selfhost" {
  source = "../../modules/postgres_selfhost"

  env            = local.env
  repo1_bucket   = module.backup_repos.repo1_bucket
  repo1_region   = var.oci_region
  repo1_endpoint = module.backup_repos.repo1_s3_endpoint
  repo2_enabled  = var.repo2_enabled
  repo2_bucket   = var.repo2_bucket
  repo2_region   = var.aws_region
  generated_dir  = local.generated_dir
}

module "object_storage" {
  source = "../../modules/object_storage"

  account_id = var.cloudflare_account_id
  env        = local.env
  buckets = {
    quarantine  = "ih-${local.env}-quarantine"
    originals   = "ih-${local.env}-originals"
    derivatives = "ih-${local.env}-derivatives"
  }
  media_host                 = var.hosts.media
  enable_media_custom_domain = var.enable_media_custom_domain
  zone_id                    = module.dns_store.zone_id
}

module "compose_stack" {
  source = "../../modules/compose_stack"

  env              = local.env
  hosts            = var.hosts
  secret_env_names = module.secrets.required_names
  generated_dir    = local.generated_dir
}
