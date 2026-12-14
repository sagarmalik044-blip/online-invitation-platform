variable "account_id" {
  description = "Cloudflare account id (owner input, OQ-11)."
  type        = string
}

variable "name" {
  description = "Tunnel name, e.g. ih-staging-edge."
  type        = string
}

variable "tunnel_secret" {
  description = "Tunnel secret (base64, >= 32 bytes). Supplied from Doppler at run time; never in the tree."
  type        = string
  sensitive   = true
}

variable "ingress" {
  description = "Public hostnames routed to the origin. Every rule points at the Caddy service; Caddy routes by Host."
  type = list(object({
    hostname = string
    service  = string
    path     = optional(string)
  }))
}

variable "origin_connect_timeout" {
  description = "cloudflared → origin TCP connect timeout (seconds)."
  type        = number
  default     = 10
}

variable "origin_keep_alive_timeout" {
  description = "cloudflared → origin keep-alive timeout (seconds)."
  type        = number
  default     = 90
}
