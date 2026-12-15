# SDKs are injected, never constructed in a method

SDK classes are created once, in constructors, and passed down. No method body calls `new SomeSDK(...)`.

## Rules for contributors and agents

1. **Build the graph at the root.** `Client` creates the top-level SDKs, and each top-level SDK creates its sub-SDKs. `ReplaySDK` owns the single `ReplayEntrySDK` and the single `ReplaySessionSDK`.
2. **Entities keep a reference to the SDK that produced them.** A `ReplaySession` receives its `ReplaySessionSDK` and delegates to it. It does not create a new one to call itself.
3. **Never `new` an SDK inside a method.** A fresh SDK duplicates transport state, hides its dependencies from the constructor signature, and makes the wiring impossible to read from the root.
4. **Optional constructor parameters are not an escape hatch.** `entrySdk?: ReplayEntrySDK` with a `?? new ReplayEntrySDK(...)` fallback is the same problem with a default value. Make the dependency required.
5. **Only hold the clients you call.** A class that only maps a fragment into fields holds no `GraphQLClient`. A handle that makes further calls, like `Task`, `ReplaySession` or a WebSocket entry with `messages()`, does.

## Considered options

- **Create SDKs on demand.** Rejected: it looks cheap, but each call site then decides which transport the new SDK uses, and state such as the resolved instance version is rebuilt on every call.
- **A service locator.** Rejected: it hides the same dependencies behind a lookup instead of a constructor parameter.

## Consequences

- A new dependency is a new constructor parameter, so its cost is visible in the diff.
- Entities are cheap to create, because the wiring they need is shared with the SDK that produced them.
- `ReplaySession` still falls back to `new ReplayEntrySDK(...)`. The replay session rework removes it.
