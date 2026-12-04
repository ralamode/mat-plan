/**
 * **The real runner's control: one forwarding client a test can cut** (Beta 1 chunk 0, PR 6, P17).
 *
 * The runner hands the DAL this client in place of `@/lib/dal/db`'s. Open, it forwards every access
 * to the real PGlite client, methods bound to it, so a query runs exactly as it would unwrapped.
 * A test cuts it:
 *
 * - **`cut('all')`**: every named property throws {@link DbTouched}. Nothing can be read or written,
 *   so a case that stays green was never reaching a database.
 * - **`cut('transaction')`**: only `transaction` throws. The household still resolves, and each
 *   writer fails as it opens its transaction, which shows that writer was reached.
 *
 * **It observes** the first property a cut refused, and, for each `transaction` call, that it
 * started, that its callback was entered and that the callback completed. `observe()` resets them
 * before the action a test watches.
 *
 * Symbol-keyed reads are forwarded even when cut: they are an inspector's (`util.inspect`), never
 * a query's.
 */

/** What a cut throws. The DAL reports it by this class's name: `… failed (DbTouched)`. */
export class DbTouched extends Error {
  constructor(property: string) {
    super(`the case table's gate refused \`${property}\``);
    this.name = 'DbTouched';
  }
}

export type Cut = 'all' | 'transaction';

export type Observed = {
  /** The first property a cut refused since the last `observe()`, or `null`. */
  refused: string | null;
  transactions: { started: number; entered: number; completed: number };
};

/** How the gate calls the client's `transaction`: a callback, and the config passed through. */
type Transaction = (fn: (tx: unknown) => Promise<unknown>, config?: unknown) => Promise<unknown>;

/**
 * `real` is any client with a `transaction` method. drizzle's is generic in its callback's handle,
 * which no non-generic type accepts, so the gate takes it as {@link Transaction}: it only passes the
 * handle and the config through.
 */
export function gated<T extends { transaction: (...args: never[]) => Promise<unknown> }>(real: T) {
  const realTransaction = real.transaction.bind(real) as unknown as Transaction;
  let cut: Cut | null = null;
  const observed: Observed = {
    refused: null,
    transactions: { started: 0, entered: 0, completed: 0 },
  };
  const refuse = (property: string): never => {
    observed.refused ??= property;
    throw new DbTouched(property);
  };

  const transaction: Transaction = async (fn, config) => {
    observed.transactions.started += 1;
    return await realTransaction(async (tx) => {
      observed.transactions.entered += 1;
      const result = await fn(tx);
      observed.transactions.completed += 1;
      return result;
    }, config);
  };

  const client = new Proxy(real, {
    get(target, property) {
      if (typeof property === 'string') {
        if (cut === 'all') refuse(property);
        if (property === 'transaction')
          return cut === 'transaction' ? refuse(property) : transaction;
      }
      const value: unknown = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

  return {
    client,
    observed,
    cut(kind: Cut) {
      cut = kind;
    },
    mend() {
      cut = null;
    },
    /** Reset the observations, before the action a test watches. */
    observe() {
      observed.refused = null;
      observed.transactions = { started: 0, entered: 0, completed: 0 };
    },
  };
}

export type Gate = ReturnType<typeof gated>;
