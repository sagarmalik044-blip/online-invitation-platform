# Provider configuration for the staging environment.
#
# No credential is written here. Every provider reads a run-time input:
#   Cloudflare  — API token and account id (A3, OQ-11); scoped, rotated, from Doppler/CI.
#   OCI         — API-key signer (A2). Unused while impl = lightsail_vm, kept declared so
#                 the module graph is identical in both environments.
#   AWS         — Lightsail staging host (A2's Free-plan window); keys stay in the process
#                 environment (AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY), never in git.
#   Doppler     — service token (A6); the secrets module is authored, not applied, until
#                 the owner's account exists (manage_doppler = false).
#
# `tofu validate` type-checks this file without contacting any provider; `tofu plan`
# would need the owner's accounts and is out of scope for P5-14a.

provider "cloudflare" {
  api_token = var.cloudflare_api_token
}

provider "oci" {
  tenancy_ocid     = var.oci_tenancy_ocid
  user_ocid        = var.oci_user_ocid
  fingerprint      = var.oci_fingerprint
  private_key_path = var.oci_private_key_path
  region           = var.oci_region
}

provider "aws" {
  region = var.aws_region
}

provider "doppler" {
  doppler_token = var.doppler_token
}
