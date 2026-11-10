# ADR-010: Media storage, processing and protection

- Status: **Accepted** (baseline v1.0, 2026-11-10). Read together with its amendments, which take precedence over the original text.
- Date: 2026-11-08
- Deciders: Agent 02, Agent 05, Agent 10, Agent 12, Agent 00

## Context

- Guests upload photos and videos to event galleries, and the host moderates them.
- Guests must not get normal downloads, while hosts can buy downloadable media.
- User-supplied media URLs are an XSS and hotlinking vector, so all media must go through platform-controlled storage.
- A browser cannot prevent screenshots or screen recording. The platform must never claim otherwise.

## Decision

1. **Storage.** S3-compatible object storage with three private buckets:
   - `quarantine` (fresh uploads);
   - `originals` (never publicly addressable);
   - `derivatives` (thumbnails, watermarked previews, HLS renditions).
   Nothing is public-read.
2. **Upload path.**
   1. The client asks the API for an upload. The API checks event permission, quota, type and size limits.
   2. The API returns a short-lived presigned PUT URL to `quarantine`, with content-length and content-type conditions.
   3. The client uploads directly to storage.
   4. The worker job `media.ingest`:
      - checks magic bytes;
      - scans for malware (ClamAV);
      - decodes and re-encodes images with sharp (strips EXIF, including GPS);
      - probes video with ffprobe and enforces duration/size caps;
      - perceptually hashes the file for duplicate and abuse checks;
      - moves it to `originals`;
      - generates derivatives;
      - publishes `media.ready`.
   5. Moderation state: `pending → approved | rejected | removed`. The host chooses whether uploads are auto-approved or need approval.
3. **Delivery.** Previews go through the CDN with **short-lived signed URLs** (default 5 minutes) issued per authorised viewer.
   - Gallery previews are resolution-capped and watermarked with the event mark.
   - For paid or high-value previews, an optional dynamic per-viewer watermark (name or ID) is rendered by the worker and cached per viewer.
4. **Video.** Transcode to an HLS ladder (360p/540p/720p) with a poster frame. Delivery uses signed playlist and segment URLs.
   - Managed video (Cloudflare Stream or Mux) is preferred for MVP to avoid running ffmpeg at scale. The choice is part of ADR-013 hosting.
   - No DRM is claimed. If DRM is ever needed, it is a separate ADR (Widevine/FairPlay through the video provider).
5. **Download entitlement.** A paid `MediaDownloadPurchase` (ADR-007) grants an entitlement. The API then issues time-limited, single-user signed URLs to originals or to a zip built by the worker.
   - Every issue is access-logged and rate-limited.
   - Unusual patterns trigger an abuse alert.
6. **What the UI says.** Product copy uses wording like "protected viewing: downloads are disabled and previews are watermarked". It never says "screenshots are blocked".
7. **Retention.** Media lifecycle follows ADR-009: originals are kept for the host-paid retention period, then deleted along with their derivatives. Deletion is propagated to the CDN by purge.

## Consequences

- Worker CPU and storage costs scale with uploads. Each event gets a quota (count, bytes, video minutes) from its entitlements.
- Signed-URL issuance adds an API call per gallery page. This is mitigated by batch signing per page.

## Amendment 1: photos only at launch (owner decision, 2026-11-09)

The gallery launches with **photos only**. The video pipeline (transcoding, HLS, video provider) is not built at launch and costs nothing. It remains a documented later option behind the existing `VideoProvider` interface and a feature flag (OD-13).

## Amendment 2: upload-time moderation and music (2026-11-10)

- **Every photo is scanned before it is accepted:**
  - an image classifier for nudity and violations;
  - CSAM hash matching ⚖.

  Content that fails is rejected with a clear message. Uncertain results go to a review queue. Reported photos are hidden pending review by default (an admin toggle). See ADR-019.
- **Only verified image types are accepted.** No other files or APKs.
- **Licensed, copyright-free music tracks** are stored with their licence references (see ADR-003 Amendment 1).
