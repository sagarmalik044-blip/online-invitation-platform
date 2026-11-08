'use client';

import { MapPin, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { CopyButton } from '@/components/ui/copy-button';

export function PassActions({
  inviteUrl,
  mapUrl,
  passUrl
}: {
  inviteUrl: string | null;
  mapUrl: string | null;
  passUrl: string;
}) {
  return (
    <div className="no-print mt-5 flex flex-wrap items-center justify-center gap-2">
      <Button variant="vermilion" onClick={() => window.print()}>
        <Printer className="h-3.5 w-3.5" /> Save or print pass
      </Button>
      {inviteUrl ? (
        <ButtonLink href={inviteUrl} variant="outline">
          View invitation
        </ButtonLink>
      ) : null}
      <CopyButton value={passUrl} label="Copy pass link" variant="outline" />
      {mapUrl ? (
        <a
          href={mapUrl}
          target="_blank"
          rel="noreferrer"
          className="btn btn-ghost"
        >
          <MapPin className="h-3.5 w-3.5" /> Directions
        </a>
      ) : null}
    </div>
  );
}
