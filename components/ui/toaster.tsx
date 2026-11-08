'use client';

import { Toaster as SonnerToaster } from 'sonner';

export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-center"
      closeButton
      toastOptions={{
        style: {
          background: '#1D1812',
          color: '#FBF7EF',
          border: '1px solid #3C3328',
          borderRadius: '2px',
          fontFamily: 'var(--font-manrope), system-ui, sans-serif',
          fontSize: '13px'
        },
        className: 'katha-toast'
      }}
    />
  );
}
