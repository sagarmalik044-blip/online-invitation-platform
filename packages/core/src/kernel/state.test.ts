import { describe, expect, it } from 'vitest';
import { AppError } from './result.ts';
import {
  allowedTransitions,
  assertTransition,
  canTransition,
  defineMachine,
  isState,
} from './state.ts';

type OrderState =
  'DRAFT' | 'PENDING_PAYMENT' | 'PAID' | 'PART_REFUNDED' | 'REFUNDED' | 'CANCELLED' | 'EXPIRED';

// The example machine of KERNEL.md §6.
const OrderMachine = defineMachine<OrderState>(
  'order',
  {
    DRAFT: ['PENDING_PAYMENT', 'CANCELLED'],
    PENDING_PAYMENT: ['PAID', 'EXPIRED', 'CANCELLED'],
    PAID: ['PART_REFUNDED', 'REFUNDED'],
    PART_REFUNDED: ['PART_REFUNDED', 'REFUNDED'],
    REFUNDED: [],
    CANCELLED: [],
    EXPIRED: [],
  },
  'DRAFT',
);

describe('state machine helper', () => {
  it('declares transitions as data and answers canTransition', () => {
    expect(OrderMachine.initial).toBe('DRAFT');
    expect(OrderMachine.states).toHaveLength(7);
    expect(canTransition(OrderMachine, 'DRAFT', 'PENDING_PAYMENT')).toBe(true);
    expect(canTransition(OrderMachine, 'DRAFT', 'PAID')).toBe(false);
    expect(canTransition(OrderMachine, 'REFUNDED', 'PAID')).toBe(false);
    expect(allowedTransitions(OrderMachine, 'PAID')).toEqual(['PART_REFUNDED', 'REFUNDED']);
    expect(allowedTransitions(OrderMachine, 'NOPE')).toEqual([]);
    expect(isState(OrderMachine, 'PAID')).toBe(true);
    expect(isState(OrderMachine, 'nope')).toBe(false);
  });

  it('assertTransition returns the new state for a legal move', () => {
    expect(assertTransition(OrderMachine, 'DRAFT', 'PENDING_PAYMENT')).toBe('PENDING_PAYMENT');
    expect(assertTransition(OrderMachine, 'PART_REFUNDED', 'PART_REFUNDED')).toBe('PART_REFUNDED');
  });

  it('an illegal transition throws the registry code STATE_TRANSITION_INVALID (409)', () => {
    let thrown: unknown;
    try {
      assertTransition(OrderMachine, 'DRAFT', 'PAID');
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(AppError);
    const error = thrown as AppError;
    expect(error.code).toBe('STATE_TRANSITION_INVALID');
    expect(error.httpStatus).toBe(409);
    expect(error.details).toMatchObject({
      machine: 'order',
      from: 'DRAFT',
      to: 'PAID',
      allowedFrom: ['PENDING_PAYMENT', 'CANCELLED'],
      reason: 'not_allowed',
    });
    expect(error.toEnvelope('req-1')).toEqual({
      error: {
        code: 'STATE_TRANSITION_INVALID',
        message: 'That state change is not allowed.',
        details: {
          machine: 'order',
          from: 'DRAFT',
          to: 'PAID',
          allowedFrom: ['PENDING_PAYMENT', 'CANCELLED'],
          reason: 'not_allowed',
        },
        requestId: 'req-1',
      },
    });
  });

  it('rejects unknown from/to states with the same code and a named reason', () => {
    expect(() => assertTransition(OrderMachine, 'GHOST', 'PAID')).toThrow(
      expect.objectContaining({ code: 'STATE_TRANSITION_INVALID' }),
    );
    expect(() => assertTransition(OrderMachine, 'PAID', 'GHOST')).toThrow(
      expect.objectContaining({ code: 'STATE_TRANSITION_INVALID' }),
    );
  });

  it('rejects a definition whose target is not a declared state', () => {
    expect(() => defineMachine<string>('broken', { DRAFT: ['PAID'] })).toThrow(AppError);
  });

  it('rejects a definition with no states or an undeclared initial state', () => {
    expect(() => defineMachine<string>('empty', {})).toThrow(AppError);
    expect(() => defineMachine<string>('no-initial', { DRAFT: [], PAID: [] }, 'REFUNDED')).toThrow(
      AppError,
    );
  });
});
