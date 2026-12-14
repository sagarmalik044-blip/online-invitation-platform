output "files" {
  description = "Rendered config files on the build machine (compose_stack mounts the same directory as ./postgres)."
  value = {
    postgresql           = local_file.postgresql_conf.filename
    analytics_postgresql = local_file.analytics_postgresql_conf.filename
    pg_hba               = local_file.pg_hba.filename
    pgbackrest           = local_file.pgbackrest_conf.filename
  }
}

output "archive_timeout_seconds" {
  description = "OD-25: the archive_timeout the config was rendered with (30..60)."
  value       = var.archive_timeout_seconds
}

output "stanza" {
  description = "pgBackRest stanza name."
  value       = var.stanza
}
