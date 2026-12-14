terraform {
  # Pinned tool version (tooling/DOWNLOADS.md row 22). No remote state: the local
  # backend keeps every plan/state file on this machine (P5-14a is the local half;
  # the S3 ap-south-1 state bucket is P5-14b and needs the owner's AWS account A4).
  required_version = "1.13.11"

  backend "local" {
    path = ".state/staging.tfstate"
  }

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "5.30.0"
    }
    oci = {
      source  = "oracle/oci"
      version = "9.15.0"
    }
    aws = {
      source  = "hashicorp/aws"
      version = "6.75.0"
    }
    doppler = {
      source  = "DopplerHQ/doppler"
      version = "1.24.0"
    }
    local = {
      source  = "hashicorp/local"
      version = "2.9.1"
    }
  }
}
