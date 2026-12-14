terraform {
  required_version = "1.13.11"

  required_providers {
    oci = {
      source  = "oracle/oci"
      version = "9.15.0"
    }
    aws = {
      source  = "hashicorp/aws"
      version = "6.75.0"
    }
  }
}
