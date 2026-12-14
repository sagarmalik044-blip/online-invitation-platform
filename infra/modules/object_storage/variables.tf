variable "account_id" {
  description = "Cloudflare account id that owns the R2 buckets (owner input, OQ-11)."
  type        = string
}

variable "env" {
  description = "Environment name (staging | prod); prefix of every bucket so the two environments never share one."
  type        = string

  validation {
    condition     = contains(["staging", "prod"], var.env)
    error_message = "env must be staging or prod (ENVIRONMENTS.md §1: each environment has its own storage)."
  }
}

variable "buckets" {
  description = "Bucket names for the three R2 classes of ADR-010 §1. Names, not decisions."
  type = object({
    quarantine  = string
    originals   = string
    derivatives = string
  })
}

variable "location" {
  description = "R2 bucket location hint (apac | eeur | enam | weur | wnam). Engineering default, not an owner decision; R2 offers no India-specific location."
  type        = string
  default     = "apac"

  validation {
    condition     = contains(["apac", "eeur", "enam", "weur", "wnam"], var.location)
    error_message = "location must be one of the R2 location hints."
  }
}

variable "jurisdiction" {
  description = "R2 jurisdiction. 'default' keeps objects in the location hint above; a stricter residency choice is an owner decision."
  type        = string
  default     = "default"
}

variable "quarantine_retention_days" {
  description = "Delete quarantined uploads that were never promoted. Engineering default (ADR-010 quarantine flow), reversible."
  type        = number
  default     = 30
}

variable "media_cors_origins" {
  description = "Origins allowed to fetch derivatives directly from the browser. Empty by default: media is served by signed URLs through the media host."
  type        = list(string)
  default     = []
}

variable "enable_media_custom_domain" {
  description = "Attach media.invitationhub.store to the derivatives bucket (ADR-002 A4, INFRASTRUCTURE.md §3)."
  type        = bool
  default     = false
}

variable "media_host" {
  description = "Media hostname; required when enable_media_custom_domain is true."
  type        = string
  default     = ""
}

variable "zone_id" {
  description = "Cloudflare zone id that owns media_host (from the dns_edge module output). Required with the custom domain."
  type        = string
  default     = ""
}
