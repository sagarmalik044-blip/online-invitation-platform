output "tunnel_id" {
  description = "Tunnel UUID."
  value       = cloudflare_zero_trust_tunnel_cloudflared.this.id
}

output "cname_target" {
  description = "Target every public hostname's CNAME must point at (proxied)."
  value       = "${cloudflare_zero_trust_tunnel_cloudflared.this.id}.cfargotunnel.com"
}

output "config_version" {
  description = "Tunnel configuration version written by the provider."
  value       = cloudflare_zero_trust_tunnel_cloudflared_config.this.version
}
