// The two hashes a receipt makes of its inputs. Changing either one breaks every receipt already onchain.

import { hashCanonical, type Json } from './canonical.ts';

export type CellInput = { cellId: string; kind: string } & { [key: string]: Json };

// The code and parameters alone: what must still be in the notebook for it to be "the same".
export const hashCode = (inputs: CellInput[]) => hashCanonical(inputs as unknown as Json);

// The code plus when it ran. Output changes as the data does; the run time says which
// moment's data the finding came from, so a later difference in results is explained
// by time and not by someone altering the inputs.
export const hashInputs = (inputs: CellInput[], ranAt: string) =>
  hashCanonical({ cells: inputs as unknown as Json, ranAt });
