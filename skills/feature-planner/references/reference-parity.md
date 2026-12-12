# Reference parity

Load only when the feature ports, mirrors, or imitates a reference
implementation (an official client, upstream behaviour, another project).

## Rule-by-rule comparison

- Inspect the reference separately from the current code; separate reusable
  ideas from assumptions that do not fit this repository.
- Compare rule by rule: for each behaviour rule, record the reference's
  observed behaviour, the current state, and the decision.
- When the user wants parity, conflicts resolve to the reference's observed
  behaviour unless the user decided otherwise.
- Rank evidence: live observation > reference static analysis > third-party
  code > legacy code.
- Record each decision with its evidence in one place (the module contract or
  interface spec); the plan links to it.
- For caching and performance, start from the reference's strategy, measure,
  then optimize.

## Reference adaptation matrix

| Area | Reference behaviour | Current state | Decision | Reason |
|---|---|---|---|---|
| API / data / UI / dependency / security |  |  | Adopt / Adapt / Reimplement / Reject / Defer |  |

- `Adopt`: only when it fits without changing architecture or approved scope.
- `Adapt`: follow local conventions.
- `Reimplement`: the behaviour is needed but the code must not be copied.
- `Reject`: it conflicts with this repository or the user's decisions.
- `Defer`: outside the current phase.

Plan Review checks that every reference-derived rule has a matrix row and a
recorded decision.
