variable "env" {
  description = "Environment name (staging | prod)."
  type        = string

  validation {
    condition     = contains(["staging", "prod"], var.env)
    error_message = "env must be staging or prod (ENVIRONMENTS.md §1)."
  }
}

variable "compartment_ocid" {
  description = "OCI compartment that owns repo1 (A5, same tenancy as the VM)."
  type        = string
}

variable "oci_region" {
  description = "OCI region of repo1 (home region, OD-20)."
  type        = string
}

variable "repo1_bucket" {
  description = "OCI Object Storage bucket for pgBackRest repo1 (INFRASTRUCTURE.md §6)."
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]{2,62}[a-z0-9]$", var.repo1_bucket))
    error_message = "repo1_bucket must be a valid OCI bucket name (lower-case letters, digits, hyphens)."
  }
}

variable "repo2_enabled" {
  description = "Create the second repository: S3 ap-south-1 in a SEPARATE AWS account (A4, ADR-013 A3 safeguard 2). Production only by decision."
  type        = bool
  default     = false
}

variable "repo2_bucket" {
  description = "S3 bucket name for repo2; required when repo2_enabled is true."
  type        = string
  default     = ""
}

variable "repo2_region" {
  description = "repo2 region: ap-south-1 (India residency, INFRASTRUCTURE.md §4)."
  type        = string
  default     = "ap-south-1"
}

variable "tags" {
  description = "Freeform tags/labels applied to every resource."
  type        = map(string)
  default = {
    project    = "invitationhub"
    managed-by = "opentofu"
  }
}
