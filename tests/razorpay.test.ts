import { describe, expect, it } from 'vitest';
import { isSettledRazorpayEvent } from '@/lib/razorpay';

describe('Razorpay settlement events', () => {
  it('treats only captured payments and paid orders as settled', () => {
    expect(isSettledRazorpayEvent('payment.captured')).toBe(true);
    expect(isSettledRazorpayEvent('order.paid')).toBe(true);
  });

  it('never treats an authorization or a failure as settled', () => {
    expect(isSettledRazorpayEvent('payment.authorized')).toBe(false);
    expect(isSettledRazorpayEvent('payment.failed')).toBe(false);
    expect(isSettledRazorpayEvent('refund.created')).toBe(false);
    expect(isSettledRazorpayEvent('')).toBe(false);
  });
});
