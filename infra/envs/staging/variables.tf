variable "cloudflare_account_id" {
  description = "Cloudflare account id (A3; OQ-11). Not a secret."
  type        = string
}

variable "cloudflare_api_token" {
  description = "Scoped Cloudflare API token (A3). Run-time input only: TF_VAR_cloudflare_api_token or an ignored *.tfvars. No default."
  type        = string
  sensitive   = true
}

variable "cloudflare_tunnel_secret" {
  description = "Tunnel secret, base64, >= 32 random bytes (ADR-013; A3). Run-time input only. No default."
  type        = string
  sensitive   = true
}

variable "zone_store" {
  description = "Primary registrable domain (OD-11). The staging hosts are flat subdomains of it (ENVIRONMENTS.md §2)."
  type        = string
  default     = "invitationhub.store"
}

variable "zone_site" {
  description = "Second registrable domain that isolates staff/partner sessions (OD-11, ADR-002 A4 §7)."
  type        = string
  default     = "invitationhub.site"
}

variable "hosts" {
  description = "Hostnames for this environment (ENVIRONMENTS.md §2, decided shape; staging is flat so Universal SSL covers it)."
  type = object({
    marketing = string
    guest     = string
    admin     = string
    partners  = string
    api       = string
    media     = string
  })
  default = {
    marketing = "staging.invitationhub.store"
    guest     = "invite-staging.invitationhub.store"
    admin     = "admin-staging.invitationhub.site"
    partners  = "partners-staging.invitationhub.site"
    api       = "api-staging.invitationhub.store"
    media     = "media-staging.invitationhub.store"
  }
}

variable "oci_tenancy_ocid" {
  description = "OCI tenancy OCID (A2). Not used while impl = lightsail_vm; no default because it is owner input."
  type        = string
  default     = ""
}

variable "oci_user_ocid" {
  description = "OCI API user OCID (A2)."
  type        = string
  default     = ""
}

variable "oci_fingerprint" {
  description = "OCI API key fingerprint (A2). Not a secret."
  type        = string
  default     = ""
}

variable "oci_private_key_path" {
  description = "Path to the OCI API private key ON THE OPERATOR MACHINE (A2). The key itself never enters the repo."
  type        = string
  default     = ""
}

variable "oci_region" {
  description = "OCI region (OD-20 leaves Mumbai/Hyderabad to the owner; home region is fixed at signup)."
  type        = string
  default     = ""
}

variable "oci_compartment_ocid" {
  description = "OCI compartment for repo1 and (in prod) the VM."
  type        = string
  default     = ""
}

variable "aws_region" {
  description = "AWS region for the staging Lightsail host (ENVIRONMENTS.md §1: Mumbai)."
  type        = string
  default     = "ap-south-1"
}

variable "aws_availability_zone" {
  description = "Lightsail availability zone."
  type        = string
  default     = "ap-south-1a"
}

variable "lightsail_bundle_id" {
  description = "Lightsail bundle for staging. PROPOSED default (2 GB / 2 vCPU); the owner picks the real size."
  type        = string
  default     = "medium_2_0"
}

variable "lightsail_key_pair_name" {
  description = "Lightsail SSH key pair name (A2). Not a secret."
  type        = string
  default     = ""
}

variable "ssh_public_key" {
  description = "Public key for the ops/deploy user (public material only). Owner input."
  type        = string
  default     = ""
}

variable "doppler_project" {
  description = "Doppler project name (A6)."
  type        = string
  default     = "invitationhub"
}

variable "doppler_environment" {
  description = "Doppler environment slug for staging (owner input: the slug in the real account)."
  type        = string
  default     = "stg"
}

variable "doppler_token" {
  description = "Doppler service token (A6). Run-time input only. No default."
  type        = string
  sensitive   = true
}

variable "manage_doppler" {
  description = "Create the Doppler project/config/secrets. False until A6 exists; the names-only contract is still rendered and validated."
  type        = bool
  default     = false
}

variable "secret_values" {
  description = "Runtime secret values for this environment, keyed by the contract names. No default: the deploy fails closed when one is missing. Never written to the tree."
  type        = map(string)
  sensitive   = true
}

variable "repo1_bucket" {
  description = "OCI Object Storage bucket for pgBackRest repo1 (A5)."
  type        = string
  default     = "ih-staging-pgbackrest"
}

variable "repo2_enabled" {
  description = "Production-only second repository (A4). Staging never carries it."
  type        = bool
  default     = false
}

variable "repo2_bucket" {
  description = "S3 bucket for repo2 (production only)."
  type        = string
  default     = ""
}

variable "enable_media_custom_domain" {
  description = "Attach media-staging.invitationhub.store to the derivatives bucket."
  type        = bool
  default     = true
}

variable "access_apps_store" {
  description = "Cloudflare Access applications on the .store zone (staff IdP / allowed email domains are owner inputs; empty until then)."
  type = list(object({
    name                  = string
    domain                = string
    allowed_email_domains = list(string)
  }))
  default = []
}

variable "access_apps_site" {
  description = "Cloudflare Access applications on the .site zone (admin and partners portals, ENVIRONMENTS.md §1)."
  type = list(object({
    name                  = string
    domain                = string
    allowed_email_domains = list(string)
  }))
  default = []
}

variable "generated_dir" {
  description = "Directory for rendered, git-ignored files. Defaults to .generated next to this environment."
  type        = string
  default     = null
}
