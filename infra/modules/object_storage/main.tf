# Object storage: the three R2 buckets of ADR-010 §1 (quarantine → originals →
# derivatives), plus the media custom domain of ADR-002 Amendment 4.
#
# Nothing public: quarantine and originals are server-only; derivatives are read
# through signed URLs on media.invitationhub.store. R2 has no bucket ACL that makes
# an object public unless a custom domain or a public r2.dev URL is enabled — this
# module enables only the media custom domain, and only on the derivatives bucket.

resource "cloudflare_r2_bucket" "this" {
  for_each = tomap(var.buckets)

  account_id   = var.account_id
  name         = each.value
  location     = var.location
  jurisdiction = var.jurisdiction
}

# Quarantined uploads that were never promoted are deleted after the retention
# window, so a failed upload can never sit in storage forever (ADR-010).
resource "cloudflare_r2_bucket_lifecycle" "quarantine" {
  account_id   = var.account_id
  bucket_name  = cloudflare_r2_bucket.this["quarantine"].name
  jurisdiction = var.jurisdiction

  rules = [{
    id      = "expire-unpromoted-quarantine"
    enabled = true
    conditions = {
      prefix = ""
    }
    delete_objects_transition = {
      condition = {
        type    = "Age"
        max_age = var.quarantine_retention_days * 86400
      }
    }
  }]
}

resource "cloudflare_r2_bucket_cors" "derivatives" {
  count = length(var.media_cors_origins) > 0 ? 1 : 0

  account_id   = var.account_id
  bucket_name  = cloudflare_r2_bucket.this["derivatives"].name
  jurisdiction = var.jurisdiction

  rules = [{
    id = "gallery-read"
    allowed = {
      methods = ["GET", "HEAD"]
      origins = var.media_cors_origins
      headers = ["range"]
    }
    expose_headers  = ["Content-Length", "Content-Range", "ETag"]
    max_age_seconds = 3600
  }]
}

resource "cloudflare_r2_custom_domain" "media" {
  count = var.enable_media_custom_domain ? 1 : 0

  account_id   = var.account_id
  bucket_name  = cloudflare_r2_bucket.this["derivatives"].name
  domain       = var.media_host
  zone_id      = var.zone_id
  enabled      = true
  min_tls      = "1.2"
  jurisdiction = var.jurisdiction
}
