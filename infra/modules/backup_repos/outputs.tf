output "repo1_bucket" {
  description = "OCI Object Storage bucket holding repo1."
  value       = oci_objectstorage_bucket.repo1.name
}

output "repo1_namespace" {
  description = "OCI Object Storage namespace (part of the S3-compatible endpoint)."
  value       = data.oci_objectstorage_namespace.this.namespace
}

output "repo1_s3_endpoint" {
  description = "S3-compatible endpoint pgBackRest repo1 talks to."
  value       = "https://${data.oci_objectstorage_namespace.this.namespace}.compat.objectstorage.${var.oci_region}.oraclecloud.com"
}

output "repo2_bucket" {
  description = "S3 bucket of repo2, or null when repo2 is disabled."
  value       = var.repo2_enabled ? aws_s3_bucket.repo2[0].bucket : null
}

output "repo2_arn" {
  description = "ARN of repo2, or null when repo2 is disabled."
  value       = var.repo2_enabled ? aws_s3_bucket.repo2[0].arn : null
}
