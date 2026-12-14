# Backup repositories for pgBackRest (INFRASTRUCTURE.md §6, ADR-013 A3 safeguard 2,
# P5-16's two-repository rule).
#
#   repo1 — OCI Object Storage, same tenancy as the VM (A5). S3-compatible endpoint.
#   repo2 — S3 ap-south-1 in a SEPARATE AWS account (A4). Production only.
#
# What this module deliberately does NOT decide:
#   * retention (pgBackRest's retention-full lives in postgres_selfhost; OD-25's RPO
#     is enforced there with archive_timeout = 30);
#   * immutability / object-lock windows — a P5-16 decision. No lifecycle rule deletes
#     a backup version here; the only cleanup is aborting incomplete multipart uploads,
#     which can never be valid data.
#
# No credential is written: pgBackRest reads repo1-s3-key / repo2 keys from its
# environment (PGBACKREST_* / AWS_*), never from this file.

data "oci_objectstorage_namespace" "this" {
  compartment_id = var.compartment_ocid
}

resource "oci_objectstorage_bucket" "repo1" {
  compartment_id = var.compartment_ocid
  namespace      = data.oci_objectstorage_namespace.this.namespace
  name           = var.repo1_bucket
  access_type    = "NoPublicAccess"
  storage_tier   = "Standard"
  versioning     = "Enabled"

  freeform_tags = merge(var.tags, { env = var.env, role = "pgbackrest-repo1" })
}

resource "aws_s3_bucket" "repo2" {
  count = var.repo2_enabled ? 1 : 0

  bucket        = var.repo2_bucket
  force_destroy = false
  region        = var.repo2_region

  tags = merge(var.tags, { env = var.env, role = "pgbackrest-repo2" })
}

resource "aws_s3_bucket_versioning" "repo2" {
  count = var.repo2_enabled ? 1 : 0

  bucket = aws_s3_bucket.repo2[0].id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_public_access_block" "repo2" {
  count = var.repo2_enabled ? 1 : 0

  bucket = aws_s3_bucket.repo2[0].id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "repo2" {
  count = var.repo2_enabled ? 1 : 0

  bucket = aws_s3_bucket.repo2[0].id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
    bucket_key_enabled = true
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "repo2" {
  count = var.repo2_enabled ? 1 : 0

  bucket = aws_s3_bucket.repo2[0].id

  rule {
    id     = "abort-incomplete-multipart"
    status = "Enabled"

    filter {}

    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }
}

# Refuse plain HTTP to the backup bucket in every case (INFRASTRUCTURE.md §4).
resource "aws_s3_bucket_policy" "repo2_tls_only" {
  count = var.repo2_enabled ? 1 : 0

  bucket = aws_s3_bucket.repo2[0].id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "DenyInsecureTransport"
      Effect    = "Deny"
      Principal = "*"
      Action    = "s3:*"
      Resource = [
        aws_s3_bucket.repo2[0].arn,
        "${aws_s3_bucket.repo2[0].arn}/*",
      ]
      Condition = {
        Bool = { "aws:SecureTransport" = "false" }
      }
    }]
  })
}
