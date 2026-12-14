variable "impl" {
  description = "Host implementation. prod = oci_a1 (OD-20); staging = lightsail_vm (ENVIRONMENTS.md §1)."
  type        = string
  default     = "oci_a1"

  validation {
    condition     = contains(["oci_a1", "lightsail_vm"], var.impl)
    error_message = "impl must be oci_a1 or lightsail_vm (INFRASTRUCTURE.md §7)."
  }
}

variable "name" {
  description = "Instance name prefix, e.g. ih-prod."
  type        = string
}

variable "tenancy_ocid" {
  description = "OCI tenancy OCID (owner input, OQ-11). Not a secret."
  type        = string
  default     = ""
}

variable "compartment_ocid" {
  description = "OCI compartment for the VM and its network. Defaults to the tenancy root when empty."
  type        = string
  default     = ""
}

variable "oci_region" {
  description = "OCI home region: ap-mumbai-1 or ap-hyderabad-1 (OD-20 leaves the choice open; owner input)."
  type        = string
  default     = ""
}

variable "availability_domain" {
  description = "OCI availability domain; empty picks the first AD returned by the tenancy."
  type        = string
  default     = null
}

variable "vcn_cidr" {
  description = "VCN CIDR."
  type        = string
  default     = "10.20.0.0/16"
}

variable "subnet_cidr" {
  description = "Public subnet CIDR (needed only for outbound internet; no ingress rules are created)."
  type        = string
  default     = "10.20.1.0/24"
}

variable "ocpus" {
  description = "A1 flex OCPUs. 2 = Always Free cap (OD-20); any other size is an owner decision."
  type        = number
  default     = 2
}

variable "memory_gbs" {
  description = "A1 flex memory. 12 GB = Always Free cap (OD-20)."
  type        = number
  default     = 12
}

variable "boot_volume_gb" {
  description = "Boot volume size in GB (INFRASTRUCTURE.md §3: 50 GB of the 200 GB block)."
  type        = number
  default     = 50
}

variable "data_volume_gb" {
  description = "Data volume size in GB for Postgres, analytics, Valkey AOF, pgBackRest spool (150 GB)."
  type        = number
  default     = 150
}

variable "image_operating_system" {
  description = "OCI image operating system (Ubuntu 24.04 LTS arm64, INFRASTRUCTURE.md §3)."
  type        = string
  default     = "Canonical Ubuntu"
}

variable "image_operating_system_version" {
  description = "OCI image OS version."
  type        = string
  default     = "24.04"
}

variable "ssh_public_key" {
  description = "Public key for the deploy/ops user (public material only; never a private key)."
  type        = string
  default     = ""
}

variable "aws_region" {
  description = "Lightsail region for the staging implementation: ap-south-1 = Mumbai (ENVIRONMENTS.md §1)."
  type        = string
  default     = "ap-south-1"
}

variable "aws_availability_zone" {
  description = "Lightsail availability zone, e.g. ap-south-1a."
  type        = string
  default     = "ap-south-1a"
}

variable "lightsail_blueprint_id" {
  description = "Lightsail blueprint (Ubuntu 24.04 amd64)."
  type        = string
  default     = "ubuntu_24_04"
}

variable "lightsail_bundle_id" {
  description = "Lightsail bundle; owner picks the staging size (default is a 2 GB / 2 vCPU bundle, not a decision)."
  type        = string
  default     = "medium_2_0"
}

variable "lightsail_key_pair_name" {
  description = "Lightsail SSH key pair name (owner input; not a secret)."
  type        = string
  default     = ""
}

variable "tags" {
  description = "Freeform tags/labels applied to every resource (environment, owner, cost centre)."
  type        = map(string)
  default = {
    project     = "invitationhub"
    cost-centre = "platform"
    managed-by  = "opentofu"
  }
}
