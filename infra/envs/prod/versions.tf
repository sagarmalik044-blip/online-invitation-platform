terraform {
  # Pinned tool version (tooling/DOWNLOADS.md row 22). Local backend on purpose:
  # remote state (S3 ap-south-1) needs the owner's separate AWS account (A4) and is
  # P5-14b, not this card.
  required_version = "1.13.11"

  backend "local" {
    path = ".state/prod.tfstate"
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
