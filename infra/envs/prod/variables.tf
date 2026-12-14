variable "cloudflare_account_id" {
  description = "Cloudflare account id (A3; OQ-11). Not a secret."
  type        = string
}

variable "cloudflare_api_token" {
  description = "Scoped Cloudflare API token (A3). Run-time input only. No default."
  type        = string
  sensitive   = true
}

variable "cloudflare_tunnel_secret" {
  description = "Tunnel secret, base64, >= 32 random bytes (ADR-013; A3). Run-time input only. No default."
  type        = string
  sensitive   = true
}

variable "zone_store" {
  description = "Primary registrable domain (OD-11)."
  type        = string
  default     = "invitationhub.store"
}

variable "zone_site" {
  description = "Second registrable domain isolating staff/partner sessions (OD-11, ADR-002 A4 §7)."
  type        = string
  default     = "invitationhub.site"
}

variable "hosts" {
  description = "Production hostnames (ENVIRONMENTS.md §2; OD-11 fixes the shape)."
  type = object({
    marketing = string
    guest     = string
    admin     = string
    partners  = string
    api       = string
    media     = string
  })
  default = {
    marketing = "invitationhub.store"
    guest     = "invite.invitationhub.store"
    admin     = "admin.invitationhub.site"
    partners  = "partners.invitationhub.site"
    api       = "api.invitationhub.store"
    media     = "media.invitationhub.store"
  }
}

variable "oci_tenancy_ocid" {
  description = "OCI tenancy OCID (A2). No default: owner input."
  type        = string
}

variable "oci_user_ocid" {
  description = "OCI API user OCID (A2). No default: owner input."
  type        = string
}

variable "oci_fingerprint" {
  description = "OCI API key fingerprint (A2). Not a secret."
  type        = string
}

variable "oci_private_key_path" {
  description = "Path to the OCI API private key ON THE OPERATOR MACHINE. The key never enters the repo."
  type        = string
}

variable "oci_region" {
  description = "OCI home region: ap-mumbai-1 or ap-hyderabad-1 (OD-20 leaves the choice to the owner; fixed at signup)."
  type        = string

  validation {
    condition     = contains(["ap-mumbai-1", "ap-hyderabad-1"], var.oci_region)
    error_message = "Production runs in an India home region: ap-mumbai-1 or ap-hyderabad-1 (OD-20)."
  }
}

variable "oci_compartment_ocid" {
  description = "OCI compartment for the VM, repo1 and its network. Empty = tenancy root."
  type        = string
  default     = ""
}

variable "aws_region" {
  description = "AWS region for repo2 (S3 ap-south-1) and SES. Provider only; no AWS compute in production."
  type        = string
  default     = "ap-south-1"
}

variable "vm_ocpus" {
  description = "A1 OCPUs. 2 = Always Free cap (OD-20); any other size is an owner decision."
  type        = number
  default     = 2
}

variable "vm_memory_gbs" {
  description = "A1 memory. 12 GB = Always Free cap (OD-20)."
  type        = number
  default     = 12
}

variable "ssh_public_key" {
  description = "Public key for the ops user (public material only). Owner input."
  type        = string
  default     = ""
}

variable "doppler_project" {
  description = "Doppler project name (A6)."
  type        = string
  default     = "invitationhub"
}

variable "doppler_environment" {
  description = "Doppler environment slug for production (owner input)."
  type        = string
  default     = "prd"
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
  description = "Runtime secret values for production, keyed by the contract names. No default: the deploy fails closed when one is missing. Never written to the tree."
  type        = map(string)
  sensitive   = true
}

variable "repo1_bucket" {
  description = "OCI Object Storage bucket for pgBackRest repo1 (A5)."
  type        = string
  default     = "ih-prod-pgbackrest"
}

variable "repo2_enabled" {
  description = "Production must carry the second repository (ADR-013 A3 safeguard 2; A4). No default flip to false without an owner decision."
  type        = bool
  default     = true
}

variable "repo2_bucket" {
  description = "S3 bucket for repo2 in the separate AWS account (A4). Required when repo2_enabled is true."
  type        = string
}

variable "enable_media_custom_domain" {
  description = "Attach media.invitationhub.store to the derivatives bucket."
  type        = bool
  default     = true
}

variable "access_apps_store" {
  description = "Cloudflare Access applications on the .store zone. Staff IdP / allowed email domains are owner inputs; empty until then."
  type = list(object({
    name                  = string
    domain                = string
    allowed_email_domains = list(string)
  }))
  default = []
}

variable "access_apps_site" {
  description = "Cloudflare Access applications on the .site zone (admin, partners). Staff/partner email domains are owner inputs."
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
