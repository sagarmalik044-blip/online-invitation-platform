output "files" {
  description = "Rendered files on the build machine, ready to copy to the host."
  value = {
    compose      = local_file.compose.filename
    caddyfile    = local_file.caddyfile.filename
    systemd      = local_file.systemd_unit.filename
    env_template = local_file.env_template.filename
    deploy_sh    = local_file.deploy_sh.filename
    otel_config  = local_file.otel_config.filename
  }
}
