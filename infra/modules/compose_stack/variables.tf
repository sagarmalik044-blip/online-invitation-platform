variable "env" {
  description = "Environment name (staging | prod)."
  type        = string

  validation {
    condition     = contains(["staging", "prod"], var.env)
    error_message = "env must be staging or prod (ENVIRONMENTS.md §1)."
  }
}

variable "hosts" {
  description = "Hostnames Caddy routes. Guest host never sets cookies (ADR-002 A4)."
  type = object({
    marketing = string
    guest     = string
    admin     = string
    partners  = string
    api       = string
    media     = string
  })
}

variable "app_images" {
  description = "Deployable image references. MUST be pinned digests from CI_CD.md §5; placeholders until A1."
  type        = map(string)
  default = {
    web    = "ghcr.io/OWNER/invitationhub-web:REPLACE_WITH_SIGNED_DIGEST"
    admin  = "ghcr.io/OWNER/invitationhub-admin:REPLACE_WITH_SIGNED_DIGEST"
    api    = "ghcr.io/OWNER/invitationhub-api:REPLACE_WITH_SIGNED_DIGEST"
    worker = "ghcr.io/OWNER/invitationhub-worker:REPLACE_WITH_SIGNED_DIGEST"
  }
}

variable "third_party_images" {
  description = "Third-party images. Pinned by multi-arch digest before the first apply (CI_CD.md §5 step 6)."
  type        = map(string)
  default = {
    cloudflared = "cloudflare/cloudflared:REPLACE_WITH_PINNED_DIGEST"
    caddy       = "caddy:REPLACE_WITH_PINNED_DIGEST"
    postgres    = "postgres:17-REPLACE_WITH_PINNED_DIGEST"
    valkey      = "valkey/valkey:8-REPLACE_WITH_PINNED_DIGEST"
    otel        = "otel/opentelemetry-collector:REPLACE_WITH_PINNED_DIGEST"
    pgbackrest  = "pgbackrest/pgbackrest:REPLACE_WITH_PINNED_DIGEST"
  }
}

variable "limits" {
  description = "Container memory (MB) and CPU caps from INFRASTRUCTURE.md §3 (12 GB VM budget)."
  type = map(object({
    memory_mb = number
    cpus      = number
  }))
  default = {
    postgres     = { memory_mb = 3072, cpus = 2.0 }
    analytics-db = { memory_mb = 1024, cpus = 0.5 }
    web          = { memory_mb = 768, cpus = 1.0 }
    admin        = { memory_mb = 768, cpus = 0.5 }
    api          = { memory_mb = 1024, cpus = 1.0 }
    worker       = { memory_mb = 2560, cpus = 0.75 }
    valkey       = { memory_mb = 512, cpus = 0.25 }
    caddy        = { memory_mb = 256, cpus = 0.25 }
    cloudflared  = { memory_mb = 128, cpus = 0.1 }
    otel         = { memory_mb = 256, cpus = 0.25 }
    pgbackrest   = { memory_mb = 256, cpus = 0.25 }
  }
}

variable "valkey_maxmemory" {
  description = "Valkey maxmemory (INFRASTRUCTURE.md §3: 400 MB, noeviction)."
  type        = string
  default     = "400mb"
}

variable "base_dir" {
  description = "Directory on the VM that holds compose files, configs and generated env."
  type        = string
  default     = "/opt/invitationhub"
}

variable "deploy_user" {
  description = "Unprivileged deploy/ops user that owns base_dir and runs compose."
  type        = string
  default     = "deploy"
}

variable "generated_dir" {
  description = "Where rendered files are written on the build machine (git-ignored)."
  type        = string
  default     = null
}

variable "secret_env_names" {
  description = "Environment variable names injected from Doppler at deploy. Names only; no values."
  type        = list(string)
}

variable "otel_exporter_endpoint" {
  description = "OTLP endpoint (Grafana Cloud Free; OBSERVABILITY.md). Not a secret."
  type        = string
  default     = "https://otlp-gateway.grafana.net/otlp"
}
