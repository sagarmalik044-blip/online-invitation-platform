import { AppError } from './result.ts';

/**
 * State-machine helper (KERNEL.md §6).
 *
 * Transitions are **data**: one table per machine, declared once. The canonical serverside
 * declaration is shared with admin UIs so they can render allowed actions from the same
 * source. An illegal transition raises the registry's `STATE_TRANSITION_INVALID` (409) —
 * the same code the HTTP layer maps, never an ad-hoc throw.
 *
 * The compare-and-set UPDATE against `(status, version)` lives with the owning module's
 * table; this helper is the single source of truth for *which* transitions exist.
 */

export interface MachineDefinition<S extends string> {
  readonly name: string;
  readonly states: readonly S[];
  readonly initial: S;
  readonly transitions: Readonly<Record<S, readonly S[]>>;
}

/**
 * Declare a machine. Definition-time mistakes (a target that is not a declared state, a
 * missing state key, an initial state outside the table) fail immediately with INTERNAL —
 * they are programming errors, caught by the machine's own unit test.
 */
export function defineMachine<S extends string>(
  name: string,
  transitions: Record<S, readonly S[]>,
  initial?: S,
): MachineDefinition<S> {
  const states = Object.keys(transitions) as S[];
  if (states.length === 0) {
    throw new AppError('INTERNAL', { message: `machine ${name}: no states declared` });
  }

  const known = new Set<string>(states);
  if (initial !== undefined && !known.has(initial)) {
    throw new AppError('INTERNAL', {
      message: `machine ${name}: initial state ${String(initial)} is not declared`,
    });
  }

  for (const from of states) {
    for (const to of transitions[from]) {
      if (!known.has(to)) {
        throw new AppError('INTERNAL', {
          message: `machine ${name}: transition ${from} -> ${to} targets an undeclared state`,
        });
      }
    }
  }

  const frozen = Object.freeze(
    Object.fromEntries(states.map((state) => [state, Object.freeze([...transitions[state]])])),
  ) as Record<S, readonly S[]>;

  return Object.freeze({
    name,
    states,
    initial: initial ?? states[0]!,
    transitions: frozen,
  });
}

export function isState<S extends string>(
  machine: MachineDefinition<S>,
  value: string,
): value is S {
  return (machine.states as readonly string[]).includes(value);
}

/** The targets allowed from `from`; unknown states have none (default deny). */
export function allowedTransitions<S extends string>(
  machine: MachineDefinition<S>,
  from: string,
): readonly S[] {
  if (!isState(machine, from)) {
    return [];
  }
  return machine.transitions[from];
}

export function canTransition<S extends string>(
  machine: MachineDefinition<S>,
  from: string,
  to: string,
): boolean {
  return allowedTransitions(machine, from).includes(to as S);
}

/**
 * Validate one transition and return the new state. Illegal (or unknown-state) transitions
 * raise `STATE_TRANSITION_INVALID` with the machine, both states and the allowed targets.
 */
export function assertTransition<S extends string>(
  machine: MachineDefinition<S>,
  from: string,
  to: string,
): S {
  if (!isState(machine, from)) {
    throw new AppError('STATE_TRANSITION_INVALID', {
      details: {
        machine: machine.name,
        from,
        to,
        allowedFrom: [],
        reason: 'unknown_from_state',
      },
    });
  }
  if (!isState(machine, to)) {
    throw new AppError('STATE_TRANSITION_INVALID', {
      details: {
        machine: machine.name,
        from,
        to,
        allowedFrom: [...machine.transitions[from]],
        reason: 'unknown_to_state',
      },
    });
  }
  if (!machine.transitions[from].includes(to)) {
    throw new AppError('STATE_TRANSITION_INVALID', {
      details: {
        machine: machine.name,
        from,
        to,
        allowedFrom: [...machine.transitions[from]],
        reason: 'not_allowed',
      },
    });
  }
  return to;
}
