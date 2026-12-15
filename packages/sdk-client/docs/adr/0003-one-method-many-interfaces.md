# One method, many interfaces

When an SDK operation has variants, it is one method with overloaded signatures, picked by a field on the options object. It is not one method per variant. `WorkflowSDK.test` is the reference: one `test(options)` with `kind: "convert" | "passive" | "active"`, three overloads and one `switch` in the body.

## Rules for contributors and agents

1. **Overload, do not multiply methods.** Write `create(options)` with a `kind` field, never `create()`, `createPipeline()` and `createWs()`. A reader finds one entry point, and the type system picks the return type.
2. **Use the variant field the schema already has.** Reuse `kind`, `source` or `strategy` instead of inventing a parallel one.
3. **Give each variant its own options type.** `CreateReplaySessionHttpOptions`, `CreateReplaySessionWsOptions` and so on, plus a union of them for the implementation signature. Each overload names one variant type and one return type.
4. **Keep the implementation signature private.** It takes the union and returns the union, and consumers only see the overloads above it. Add a final `(options: Union): Promise<Union>` overload when callers can hold a value whose variant is not known in advance.
5. **Dispatch once.** One `switch` on the variant field at the top of the body. Per-variant work goes in private methods, not in a second `switch`.

## Considered options

- **A method per variant.** Rejected: the surface grows with every new variant, related methods drift apart, and consumers have to know which name maps to which kind.
- **One method with an untyped options object.** Rejected: callers lose the return type narrowing that makes the variant field worth having.

## Consequences

- Adding a replay session kind means adding an options type, an overload and a `case`, not a new public method.
- A variant that the connected Caido cannot serve fails inside that one method, so the version check lives in one place.
