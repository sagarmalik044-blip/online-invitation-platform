variable "account_id" {
  description = "Cloudflare account id that owns the zone (owner input, OQ-11). Not a secret."
  type        = string
}

variable "zone_name" {
  description = "Zone apex, e.g. invitationhub.store or invitationhub.site (OD-11)."
  type        = string
}

variable "marketing_host" {
  description = "Host that may be read by AI crawlers when ai_crawler_block is on; every other host is blocked."
  type        = string
}

variable "guest_host" {
  description = "Guest host whose /i/ and /{slug}/{token} paths get the enumeration rate limit."
  type        = string
}

variable "records" {
  description = "DNS records for this zone. CNAME targets point at the Tunnel (<tunnel-id>.cfargotunnel.com)."
  type = list(object({
    name    = string
    type    = string
    value   = string
    proxied = bool
    ttl     = number
    comment = string
  }))
  default = []
}

variable "manage_zone_settings" {
  description = "Set SSL=strict, Always Use HTTPS and minimum TLS 1.2 on the zone."
  type        = bool
  default     = true
}

variable "manage_rulesets" {
  description = "Manage the zone-level rulesets (AI-crawler block, guest rate limit, shell cache). One environment owns them per zone: staging and prod share invitationhub.store, so only prod sets this true."
  type        = bool
  default     = true
}

variable "ai_crawler_block" {
  description = "Block AI crawlers on every host except marketing_host (INFRASTRUCTURE.md §5, admin toggle is data)."
  type        = bool
  default     = true
}

variable "guest_rate_limit" {
  description = "Rate limit for guest enumeration paths on guest_host."
  type = object({
    requests_per_period = number
    period_seconds      = number
    mitigation_seconds  = number
  })
  default = {
    requests_per_period = 60
    period_seconds      = 60
    mitigation_seconds  = 600
  }
}

variable "shell_cache_ttl" {
  description = "Edge TTL (seconds) for the guest-agnostic shell path /_shell/ (ADR-002 A5)."
  type        = number
  default     = 86400
}

variable "access_apps" {
  description = "Cloudflare Access applications (e.g. admin host). Empty until the staff IdP/emails exist (owner)."
  type = list(object({
    name                  = string
    domain                = string
    allowed_email_domains = list(string)
  }))
  default = []
}
