# Provider configuration for the production environment.
#
# No credential is written here. All values are run-time inputs (TF_VAR_* or an
# ignored *.tfvars filled from Doppler); `tofu validate` never contacts a provider.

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
