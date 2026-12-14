variable "env" {
  description = "Environment name (staging | prod)."
  type        = string

  validation {
    condition     = contains(["staging", "prod"], var.env)
    error_message = "env must be staging or prod (ENVIRONMENTS.md §1)."
  }
}

variable "postgres_version" {
  description = "PostgreSQL major version. 17 is the decided stack (ADR-001, ADR-013 A3)."
  type        = string
  default     = "17"
}

variable "archive_timeout_seconds" {
  description = "archive_timeout; OD-25 requires 30 s so RPO <= 60 s. Never raise below the decision."
  type        = number
  default     = 30

  validation {
    condition     = var.archive_timeout_seconds >= 30 && var.archive_timeout_seconds <= 60
    error_message = "archive_timeout_seconds must be 30..60 (OD-25: measured RPO <= 60 s)."
  }
}

variable "wal_level" {
  description = "wal_level=logical from day one (INFRASTRUCTURE.md §3: zero-downtime M1-HA move)."
  type        = string
  default     = "logical"
}

variable "max_connections" {
  description = "OLTP max_connections."
  type        = number
  default     = 200
}

variable "shared_buffers_mb" {
  description = "OLTP shared_buffers (container limit 3 GB, INFRASTRUCTURE.md §3)."
  type        = number
  default     = 768
}

variable "effective_cache_size_mb" {
  description = "OLTP effective_cache_size."
  type        = number
  default     = 2048
}

variable "analytics_shared_buffers_mb" {
  description = "Analytics instance shared_buffers (container limit 1 GB, ADR-012 A1)."
  type        = number
  default     = 256
}

variable "analytics_max_connections" {
  description = "Analytics instance max_connections."
  type        = number
  default     = 50
}

variable "analytics_effective_cache_size_mb" {
  description = "Analytics instance effective_cache_size."
  type        = number
  default     = 768
}

variable "stanza" {
  description = "pgBackRest stanza name."
  type        = string
  default     = "main"
}

variable "repo1_bucket" {
  description = "OCI Object Storage bucket for repo1 (home region, same tenancy; A5)."
  type        = string
}

variable "repo1_region" {
  description = "OCI region of repo1."
  type        = string
}

variable "repo1_endpoint" {
  description = "S3-compatible endpoint of repo1 (from the backup_repos module output)."
  type        = string
}

variable "repo2_enabled" {
  description = "Second repository on S3 ap-south-1 in a separate AWS account (A4). Production only."
  type        = bool
  default     = false
}

variable "repo2_bucket" {
  description = "S3 bucket for repo2 (separate AWS account)."
  type        = string
  default     = ""
}

variable "repo2_region" {
  description = "repo2 AWS region: ap-south-1 (India residency, INFRASTRUCTURE.md §4)."
  type        = string
  default     = "ap-south-1"
}

variable "retention_full" {
  description = "Full-backup retention count for both repositories."
  type        = number
  default     = 14
}

variable "generated_dir" {
  description = "Where rendered files are written on the build machine (git-ignored)."
  type        = string
  default     = null
}
