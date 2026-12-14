output "impl" {
  description = "Implementation actually used."
  value       = var.impl
}

output "arch" {
  description = "CPU architecture the images must run on (CI builds both, CI_CD.md §5)."
  value       = local.oci_enabled ? "arm64" : "amd64"
}

output "instance_id" {
  description = "Instance id (OCI OCID or Lightsail name)."
  value       = local.oci_enabled ? try(oci_core_instance.this[0].id, null) : try(aws_lightsail_instance.this[0].id, null)
}

output "public_ip" {
  description = "Public IP used for outbound traffic only. No inbound port is open."
  value = (
    local.oci_enabled
    ? try(oci_core_instance.this[0].public_ip, null)
    : try(aws_lightsail_instance.this[0].public_ip_address, null)
  )
}

output "data_volume_id" {
  description = "OCI data volume for Postgres/analytics/Valkey/pgBackRest (null on Lightsail, which uses its disk)."
  value       = try(oci_core_volume.data[0].id, null)
}

output "inbound" {
  description = "Statement of fact the plan must preserve: the origin publishes no inbound port."
  value       = "none: OCI security list has no ingress rules; Lightsail opens no public ports"
}
