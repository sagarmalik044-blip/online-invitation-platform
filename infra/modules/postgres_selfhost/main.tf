# PostgreSQL configuration for the self-hosted container pair.
#
# This module renders what the Compose stack mounts (compose_stack mounts
# ./postgres from the same generated directory): two configs — OLTP and the separate
# analytics instance of ADR-012 Amendment 1 — plus pg_hba and pgBackRest's stanza.
#
# It does not run a database and it does not write a credential. Passwords and repo
# keys arrive from Doppler at deploy time; pgBackRest reads its S3 keys from the
# environment (PGBACKREST_REPO1_S3_KEY / _SECRET and AWS_ACCESS_KEY_ID / _SECRET),
# never from pgbackrest.conf.
#
# OD-25: archive_timeout = 30 s (validated 30..60) so the measured RPO can be <= 60 s.

locals {
  out_dir     = var.generated_dir != null ? var.generated_dir : "${path.root}/.generated"
  config_dir  = "${local.out_dir}/postgres"
  common_vars = {}

  oltp_vars = merge(local.common_vars, {
    max_connections         = var.max_connections
    shared_buffers_mb       = var.shared_buffers_mb
    effective_cache_size_mb = var.effective_cache_size_mb
    wal_level               = var.wal_level
    archive_timeout         = var.archive_timeout_seconds
    stanza                  = var.stanza
  })

  analytics_vars = merge(local.common_vars, {
    max_connections         = var.analytics_max_connections
    shared_buffers_mb       = var.analytics_shared_buffers_mb
    effective_cache_size_mb = var.analytics_effective_cache_size_mb
  })

  pgbackrest_vars = {
    env            = var.env
    stanza         = var.stanza
    repo1_bucket   = var.repo1_bucket
    repo1_region   = var.repo1_region
    repo1_endpoint = var.repo1_endpoint
    repo2_enabled  = var.repo2_enabled
    repo2_bucket   = var.repo2_bucket
    repo2_region   = var.repo2_region
    retention_full = var.retention_full
  }
}

resource "local_file" "postgresql_conf" {
  filename = "${local.config_dir}/postgresql.conf"
  content  = templatefile("${path.module}/templates/postgresql.conf.tftpl", local.oltp_vars)
}

resource "local_file" "analytics_postgresql_conf" {
  filename = "${local.config_dir}/analytics-postgresql.conf"
  content  = templatefile("${path.module}/templates/analytics-postgresql.conf.tftpl", local.analytics_vars)
}

resource "local_file" "pg_hba" {
  filename = "${local.config_dir}/pg_hba.conf"
  content  = templatefile("${path.module}/templates/pg_hba.conf.tftpl", {})
}

resource "local_file" "pgbackrest_conf" {
  filename        = "${local.config_dir}/pgbackrest.conf"
  file_permission = "0640"
  content         = templatefile("${path.module}/templates/pgbackrest.conf.tftpl", local.pgbackrest_vars)
}
