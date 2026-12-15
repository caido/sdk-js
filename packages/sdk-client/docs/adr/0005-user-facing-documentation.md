# Documentation comments address users, not maintainers

A JSDoc comment on a public SDK symbol tells a consumer what to pass and what comes back. Schema history, transport forks and the reasons behind an implementation belong in code comments, ADRs or the changelog.

## Rules for contributors and agents

1. **Record availability as `Added in: Caido vX.Y.Z`.** One line, the way Node documents its own API. Add it when the symbol needs a newer Caido than the oldest supported release, and keep it after that release is dropped. Not a sentence about which releases renamed what.
2. **No release history in JSDoc.** "Supported only on 0.58.x because the types were renamed in 0.59.0" is maintainer context. The user needs "Added in: Caido v0.58.0", and the SDK handles the rest.
3. **Document the parameters and the result.** `@param` for each option that is not obvious, `@returns` for what comes back, `@example` where a call is worth seeing.
4. **Document per-option behavior on the option type's field,** not in the method's JSDoc, so it shows up wherever that type is used.
5. **Explain implementation choices in a normal comment** next to the code that needs it, and only what a reader cannot infer. A comment that repeats the line below it is noise.
6. **Write plainly.** Say what the thing does, in the words a user would search for.

## Considered options

- **Document every version threshold in JSDoc.** Rejected: consumers read the SDK surface, not its compatibility matrix, and the text goes stale with every release.
- **No availability notes at all.** Rejected: a consumer on an older instance needs to know why a method throws.

## Consequences

- The generated reference documentation reads as an API reference, not a changelog.
- When a fork is dropped, the JSDoc stays correct, because `Added in:` never changes.
