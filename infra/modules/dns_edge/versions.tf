terraform {
  # Pinned tool version. The binary is pinned, hashed and Defender-scanned in
  # tooling/DOWNLOADS.md (row 22). Bump only with a new manifest row.
  required_version = "1.13.11"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "5.30.0"
    }
  }
}
