output "zone_id" {
  description = "Cloudflare zone id (read-only lookup; used by object_storage's custom domain)."
  value       = data.cloudflare_zone.this.zone_id
}

output "name_servers" {
  description = "Cloudflare nameservers the registrar must point at (OQ-05)."
  value       = data.cloudflare_zone.this.name_servers
}

output "record_ids" {
  description = "DNS record ids keyed by <type>-<name>."
  value       = { for key, record in cloudflare_dns_record.this : key => record.id }
}
