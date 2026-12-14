terraform {
  # Pinned tool version. Binary pinned, hashed and Defender-scanned in
  # tooling/DOWNLOADS.md (row 22). Bump only with a new manifest row.
  required_version = "1.13.11"

  required_providers {
    doppler = {
      source  = "DopplerHQ/doppler"
      version = "1.24.0"
    }
    local = {
      source  = "hashicorp/local"
      version = "2.9.1"
    }
  }
}
