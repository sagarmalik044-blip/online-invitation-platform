variable "env" {
  description = "Environment name (staging | prod)."
  type        = string

  validation {
    condition     = contains(["staging", "prod"], var.env)
    error_message = "env must be staging or prod (ENVIRONMENTS.md §1)."
  }
}

variable "project_name" {
  description = "Doppler project that holds every environment's config (ENVIRONMENTS.md §5)."
  type        = string
  default     = "invitationhub"
}

variable "doppler_environment" {
  description = "Doppler environment slug the config lives in (dev | stg | prd | ci). Owner input: the slugs of the real account (A6)."
  type        = string
  default     = "dev"
}

variable "config_name" {
  description = "Doppler config name. Defaults to the environment name so one project can hold staging and production side by side."
  type        = string
  default     = null
}

variable "manage_doppler" {
  description = "Create the Doppler project/config/secrets. Stays false until the owner's Doppler account exists (A6, OQ-11); the contract below is still enforced."
  type        = bool
  default     = false
}

variable "secret_names" {
  description = "The complete set of runtime secret names this environment must supply. Names are not secrets; values never enter the tree."
  type        = list(string)
  default = [
    "POSTGRES_PASSWORD",
    "ANALYTICS_POSTGRES_PASSWORD",
    "DATABASE_URL",
    "ANALYTICS_DATABASE_URL",
    "VALKEY_URL",
    "AUTH_SECRET",
    "TOKEN_ENCRYPTION_KEY",
    "TURNSTILE_SECRET_KEY",
    "OTEL_EXPORTER_OTLP_AUTH",
    "CLOUDFLARE_TUNNEL_TOKEN",
    "PGBACKREST_REPO1_S3_KEY",
    "PGBACKREST_REPO1_S3_KEY_SECRET",
    "PGBACKREST_REPO1_CIPHER_PASS",
    "PGBACKREST_REPO2_S3_KEY",
    "PGBACKREST_REPO2_S3_KEY_SECRET",
  ]

  validation {
    condition     = length(var.secret_names) > 0
    error_message = "secret_names must name at least one secret: an empty contract cannot fail closed."
  }

  validation {
    condition     = alltrue([for name in var.secret_names : can(regex("^[A-Z][A-Z0-9_]*$", name))])
    error_message = "Every secret name must be an upper-case environment variable name (A-Z, 0-9, _)."
  }
}

variable "secret_values" {
  description = "Secret values, supplied at run time from TF_VAR_secret_values or an ignored *.tfvars. No default: apply fails closed when a name is missing. Never written to a file."
  type        = map(string)
  sensitive   = true
}

variable "generated_dir" {
  description = "Where the names-only contract file is written on the build machine (git-ignored). Null renders nothing."
  type        = string
  default     = null
}
