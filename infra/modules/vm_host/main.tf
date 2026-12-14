# Host layer. Two implementations behind one interface (INFRASTRUCTURE.md §7):
#   oci_a1        — Oracle Always Free Ampere A1, arm64 (production, OD-20)
#   lightsail_vm  — AWS Lightsail Mumbai, amd64 (staging while Free-plan credits last)
#
# Inbound is closed by construction: the OCI security list has NO ingress rules
# (OCI default-deny) and no Lightsail public ports are opened. All traffic arrives
# through the Cloudflare Tunnel (INFRASTRUCTURE.md §5).

locals {
  oci_enabled         = var.impl == "oci_a1"
  lightsail_enabled   = var.impl == "lightsail_vm"
  compartment_ocid    = var.compartment_ocid != "" ? var.compartment_ocid : var.tenancy_ocid
  availability_domain = var.availability_domain != null ? var.availability_domain : try(data.oci_identity_availability_domains.this[0].availability_domains[0].name, "")
  hostname_label      = substr(replace(var.name, "_", "-"), 0, 63)
  cloud_init          = templatefile("${path.module}/templates/cloud-init.yaml.tftpl", { hostname = local.hostname_label })
}

# --- OCI network (only when impl = oci_a1) -----------------------------------

data "oci_identity_availability_domains" "this" {
  count = local.oci_enabled ? 1 : 0

  compartment_id = var.tenancy_ocid
}

data "oci_core_images" "ubuntu" {
  count = local.oci_enabled ? 1 : 0

  compartment_id           = local.compartment_ocid
  operating_system         = var.image_operating_system
  operating_system_version = var.image_operating_system_version
  shape                    = "VM.Standard.A1.Flex"
  sort_by                  = "TIMECREATED"
  sort_order               = "DESC"
}

resource "oci_core_vcn" "this" {
  count = local.oci_enabled ? 1 : 0

  compartment_id = local.compartment_ocid
  cidr_blocks    = [var.vcn_cidr]
  display_name   = "${var.name}-vcn"
  dns_label      = "ih"

  freeform_tags = var.tags
}

resource "oci_core_internet_gateway" "this" {
  count = local.oci_enabled ? 1 : 0

  compartment_id = local.compartment_ocid
  vcn_id         = oci_core_vcn.this[0].id
  display_name   = "${var.name}-igw"
  enabled        = true

  freeform_tags = var.tags
}

resource "oci_core_route_table" "this" {
  count = local.oci_enabled ? 1 : 0

  compartment_id = local.compartment_ocid
  vcn_id         = oci_core_vcn.this[0].id
  display_name   = "${var.name}-rt"

  route_rules {
    destination       = "0.0.0.0/0"
    destination_type  = "CIDR_BLOCK"
    network_entity_id = oci_core_internet_gateway.this[0].id
  }

  freeform_tags = var.tags
}

# No ingress_security_rules at all: the origin accepts no inbound connection,
# including SSH. Operators reach it through Cloudflare Access + Tunnel only.
resource "oci_core_security_list" "this" {
  count = local.oci_enabled ? 1 : 0

  compartment_id = local.compartment_ocid
  vcn_id         = oci_core_vcn.this[0].id
  display_name   = "${var.name}-sl"

  egress_security_rules {
    destination      = "0.0.0.0/0"
    destination_type = "CIDR_BLOCK"
    protocol         = "all"
    description      = "outbound only: image pulls, Tunnel, providers, backups"
  }

  freeform_tags = var.tags
}

resource "oci_core_subnet" "this" {
  count = local.oci_enabled ? 1 : 0

  compartment_id             = local.compartment_ocid
  vcn_id                     = oci_core_vcn.this[0].id
  cidr_block                 = var.subnet_cidr
  display_name               = "${var.name}-subnet"
  dns_label                  = "host"
  route_table_id             = oci_core_route_table.this[0].id
  security_list_ids          = [oci_core_security_list.this[0].id]
  prohibit_public_ip_on_vnic = false

  freeform_tags = var.tags
}

resource "oci_core_instance" "this" {
  count = local.oci_enabled ? 1 : 0

  compartment_id      = local.compartment_ocid
  availability_domain = local.availability_domain
  display_name        = var.name
  shape               = "VM.Standard.A1.Flex"

  shape_config {
    ocpus         = var.ocpus
    memory_in_gbs = var.memory_gbs
  }

  source_details {
    source_type = "image"
    source_id   = data.oci_core_images.ubuntu[0].images[0].id
  }

  create_vnic_details {
    subnet_id        = oci_core_subnet.this[0].id
    display_name     = "${var.name}-vnic"
    assign_public_ip = true
    hostname_label   = local.hostname_label
  }

  metadata = {
    ssh_authorized_keys = var.ssh_public_key
    user_data           = base64encode(local.cloud_init)
  }

  freeform_tags = var.tags
}

resource "oci_core_volume" "data" {
  count = local.oci_enabled ? 1 : 0

  compartment_id      = local.compartment_ocid
  availability_domain = local.availability_domain
  display_name        = "${var.name}-data"
  size_in_gbs         = var.data_volume_gb

  freeform_tags = var.tags
}

resource "oci_core_volume_attachment" "data" {
  count = local.oci_enabled ? 1 : 0

  instance_id     = oci_core_instance.this[0].id
  volume_id       = oci_core_volume.data[0].id
  attachment_type = "paravirtualized"
  display_name    = "${var.name}-data-attach"
}

# --- Lightsail (only when impl = lightsail_vm) ------------------------------

resource "aws_lightsail_instance" "this" {
  count = local.lightsail_enabled ? 1 : 0

  name              = var.name
  availability_zone = var.aws_availability_zone
  blueprint_id      = var.lightsail_blueprint_id
  bundle_id         = var.lightsail_bundle_id
  key_pair_name     = var.lightsail_key_pair_name

  tags = merge(var.tags, { Name = var.name })
}

# No aws_lightsail_instance_public_ports resource on purpose: the instance keeps
# every port closed and is reached through the Tunnel only (INFRASTRUCTURE.md §5).
