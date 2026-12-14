# Edge layer: DNS + zone policy in front of the Tunnel-only origin.
# Decision sources: OD-20, ADR-002 Amendment 4/5, ADR-013 Amendment 3,
# INFRASTRUCTURE.md §2, §3 (edge row) and §5 (AI crawlers, no inbound ports).

data "cloudflare_zone" "this" {
  filter = {
    name = var.zone_name
  }
}

resource "cloudflare_dns_record" "this" {
  for_each = { for r in var.records : "${r.type}-${r.name}" => r }

  zone_id = data.cloudflare_zone.this.zone_id
  name    = each.value.name
  type    = each.value.type
  content = each.value.value
  proxied = each.value.proxied
  ttl     = each.value.ttl
  comment = each.value.comment
}

resource "cloudflare_zone_setting" "ssl" {
  count = var.manage_zone_settings ? 1 : 0

  zone_id    = data.cloudflare_zone.this.zone_id
  setting_id = "ssl"
  value      = "strict"
}

resource "cloudflare_zone_setting" "always_use_https" {
  count = var.manage_zone_settings ? 1 : 0

  zone_id    = data.cloudflare_zone.this.zone_id
  setting_id = "always_use_https"
  value      = "on"
}

resource "cloudflare_zone_setting" "min_tls_version" {
  count = var.manage_zone_settings ? 1 : 0

  zone_id    = data.cloudflare_zone.this.zone_id
  setting_id = "min_tls_version"
  value      = "1.2"
}

# AI crawlers may read the marketing host only; guest, app, portal and API hosts
# always send noindex and must not be readable (ADR-012 Amendment 2, L-21).
resource "cloudflare_ruleset" "ai_crawler_block" {
  count = var.manage_rulesets && var.ai_crawler_block ? 1 : 0

  zone_id = data.cloudflare_zone.this.zone_id
  name    = "${var.zone_name} — AI crawlers on non-marketing hosts"
  kind    = "zone"
  phase   = "http_request_firewall_custom"

  rules = [{
    action      = "block"
    expression  = "(http.host ne \"${var.marketing_host}\") and (cf.verified_bot_category eq \"AI Crawler\")"
    description = "AI crawlers may read the marketing host only (ADR-012 A2)"
    enabled     = true
  }]
}

# Enumeration protection on the guest host: /i/{token} and /{slug}/{token} bursts
# are per-IP, per-colo limited (ADR-002 §9; rate rules are part of the Cloudflare plan).
resource "cloudflare_ruleset" "guest_enumeration_limit" {
  count = var.manage_rulesets ? 1 : 0

  zone_id = data.cloudflare_zone.this.zone_id
  name    = "${var.zone_name} — guest enumeration rate limit"
  kind    = "zone"
  phase   = "http_ratelimit"

  rules = [{
    action      = "block"
    expression  = "(http.host eq \"${var.guest_host}\") and (starts_with(http.request.uri.path, \"/i/\"))"
    description = "Guest token enumeration limit (ADR-002 §9)"
    enabled     = true
    ratelimit = {
      characteristics     = ["ip.src", "cf.colo.id"]
      period              = var.guest_rate_limit.period_seconds
      requests_per_period = var.guest_rate_limit.requests_per_period
      mitigation_timeout  = var.guest_rate_limit.mitigation_seconds
    }
  }]
}

# The guest-agnostic shell is the only edge-cached object on the guest host.
# Cache key stays shell-only: tokens never reach the cache key (ADR-002 A5 §5).
resource "cloudflare_ruleset" "shell_cache" {
  count = var.manage_rulesets ? 1 : 0

  zone_id = data.cloudflare_zone.this.zone_id
  name    = "${var.zone_name} — guest shell cache"
  kind    = "zone"
  phase   = "http_request_cache_settings"

  rules = [{
    action      = "set_cache_settings"
    expression  = "starts_with(http.request.uri.path, \"/_shell/\")"
    description = "Cache the guest-agnostic shell, never a per-token URL (ADR-002 A5)"
    enabled     = true
    action_parameters = {
      cache = true
      edge_ttl = {
        mode    = "override_origin"
        default = var.shell_cache_ttl
      }
    }
  }]
}

# Staff/admin hosts sit behind Cloudflare Access (INFRASTRUCTURE.md §5).
# Left empty in the skeleton: the IdP and the staff email domains are owner inputs.
resource "cloudflare_zero_trust_access_application" "this" {
  for_each = { for app in var.access_apps : app.name => app }

  account_id       = var.account_id
  name             = each.value.name
  domain           = each.value.domain
  type             = "self_hosted"
  session_duration = "24h"

  policies = [{
    name     = "${each.value.name} — allow listed staff domains"
    decision = "allow"
    include = [
      for domain in each.value.allowed_email_domains : {
        email_domain = {
          domain = domain
        }
      }
    ]
  }]
}
