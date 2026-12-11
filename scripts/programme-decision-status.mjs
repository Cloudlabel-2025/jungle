// Current approval metadata for fresh local runs, not runtime assessment logic.
// Historical results retain the decision state captured when they were run.
import decisions from '../docs/programme-policy/decision-status.json' with { type: 'json' };
export const d05Status = decisions.D05.status;
