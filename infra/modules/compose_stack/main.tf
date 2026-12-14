# Renders the Compose stack, Caddy routing, the systemd unit and the env template
# for one host. Nothing here deploys anything: the files are build artefacts a later
# card (P5-14b / CI_CD.md §7) ships to the VM.
locals {
  out_dir = var.generated_dir != null ? var.generated_dir : "${path.root}/.generated"

  template_vars = {
    env                = var.env
    hosts              = var.hosts
    app_images         = var.app_images
    third_party_images = var.third_party_images
    limits             = var.limits
    valkey_maxmemory   = var.valkey_maxmemory
    base_dir           = var.base_dir
    deploy_user        = var.deploy_user
    otel_exporter      = var.otel_exporter_endpoint
    secret_env_names   = var.secret_env_names
  }
}

resource "local_file" "compose" {
  filename = "${local.out_dir}/compose.yaml"
  content  = templatefile("${path.module}/templates/compose.yaml.tftpl", local.template_vars)
}

resource "local_file" "caddyfile" {
  filename = "${local.out_dir}/Caddyfile"
  content  = templatefile("${path.module}/templates/Caddyfile.tftpl", local.template_vars)
}

resource "local_file" "systemd_unit" {
  filename = "${local.out_dir}/invitationhub.service"
  content  = templatefile("${path.module}/templates/invitationhub.service.tftpl", local.template_vars)
}

resource "local_file" "env_template" {
  filename        = "${local.out_dir}/env.template"
  file_permission = "0600"
  content         = templatefile("${path.module}/templates/env.template.tftpl", local.template_vars)
}

resource "local_file" "deploy_sh" {
  filename        = "${local.out_dir}/deploy.sh"
  file_permission = "0755"
  content         = templatefile("${path.module}/templates/deploy.sh.tftpl", local.template_vars)
}

resource "local_file" "otel_config" {
  filename = "${local.out_dir}/otel-config.yaml"
  content  = templatefile("${path.module}/templates/otel-config.yaml.tftpl", local.template_vars)
}
