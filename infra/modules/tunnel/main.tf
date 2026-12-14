# Cloudflare Tunnel: the only path to the origin. The VM publishes no inbound port;
# the two connectors dial out from the Compose network (INFRASTRUCTURE.md §2, §5;
# ADR-013 Amendment 3).
resource "cloudflare_zero_trust_tunnel_cloudflared" "this" {
  account_id    = var.account_id
  name          = var.name
  config_src    = "cloudflare"
  tunnel_secret = var.tunnel_secret
}

resource "cloudflare_zero_trust_tunnel_cloudflared_config" "this" {
  account_id = var.account_id
  tunnel_id  = cloudflare_zero_trust_tunnel_cloudflared.this.id

  config = {
    ingress = concat(
      [
        for rule in var.ingress : {
          hostname = rule.hostname
          service  = rule.service
          path     = rule.path
        }
      ],
      [
        # Mandatory catch-all: anything not named above never reaches the origin.
        {
          hostname = null
          service  = "http_status:404"
          path     = null
        }
      ]
    )

    origin_request = {
      connect_timeout          = var.origin_connect_timeout
      keep_alive_timeout       = var.origin_keep_alive_timeout
      http2_origin             = false
      no_tls_verify            = false
      disable_chunked_encoding = false
    }
  }
}
