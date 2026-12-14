output "environment" {
  description = "Environment this state belongs to."
  value       = local.env
}

output "tunnel_id" {
  description = "Cloudflare Tunnel UUID (null until apply)."
  value       = module.tunnel.tunnel_id
}

output "origin_inbound" {
  description = "Statement the plan must preserve: no inbound port on the origin."
  value       = module.vm_host.inbound
}

output "arch" {
  description = "Architecture the images must run on (staging is amd64, ENVIRONMENTS.md §1)."
  value       = module.vm_host.arch
}

output "buckets" {
  description = "R2 buckets by class for this environment."
  value       = module.object_storage.bucket_names
}

output "secret_names" {
  description = "Secret names the deploy must supply (values never leave Doppler/TF_VAR)."
  value       = module.secrets.required_names
}

output "rendered_files" {
  description = "Generated, git-ignored files on the build machine."
  value = {
    compose  = module.compose_stack.files
    postgres = module.postgres_selfhost.files
    secrets  = module.secrets.names_file
  }
}
