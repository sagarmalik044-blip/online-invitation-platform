output "required_names" {
  description = "Every secret name the environment must supply, in declaration order (feeds compose_stack's env template)."
  value       = var.secret_names
}

output "config_descriptor" {
  description = "Doppler config descriptor (project.config) when the store half is enabled, else null."
  value       = var.manage_doppler ? doppler_config.this[0].descriptor : null
}

output "names_file" {
  description = "Path of the rendered names-only contract file, or null."
  value       = var.generated_dir != null ? local_file.required_names[0].filename : null
}
