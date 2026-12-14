output "bucket_names" {
  description = "Bucket names by class, as rendered into the environment."
  value       = { for class, bucket in cloudflare_r2_bucket.this : class => bucket.name }
}

output "media_host" {
  description = "Media hostname when the custom domain is enabled, else null."
  value       = var.enable_media_custom_domain ? cloudflare_r2_custom_domain.media[0].domain : null
}

output "media_domain_status" {
  description = "Ownership and TLS status reported by Cloudflare (null until the account exists and apply runs)."
  value       = var.enable_media_custom_domain ? cloudflare_r2_custom_domain.media[0].status : null
}
