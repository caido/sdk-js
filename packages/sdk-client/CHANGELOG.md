# Changelog

All notable changes to `@caido/sdk-client` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Releases before 0.6.0 predate this file.

## [0.6.0] - 2026-12-11

### Breaking Changes

- Caido 0.59.1 is the oldest supported release. `client.connect()` throws `UnsupportedVersionError` on older instances.
- The replay namespaces are singular: `client.replay.sessions`, `client.replay.entries` and `client.replay.collections` are now `client.replay.session`, `client.replay.entry` and `client.replay.collection`.
- `client.replay.session.create()` takes a `kind` and the request to start from. Use `{ kind: ReplaySessionKind.Http, request }` instead of `{ requestSource }`. A request is `{ raw, connection }` or `{ requestId }`, and `raw` takes the request itself, not base64. Pipelines take `requests` and an optional `strategy`.
- `ReplaySession` and `ReplayEntry` are replaced by one class per kind: `ReplaySessionHttp`, `ReplaySessionWs` and `ReplaySessionPipeline`, and `ReplayEntryHttp`, `ReplayEntryWs` and `ReplayEntryPipeline`. Narrow `AnyReplaySession` and `AnyReplayEntry` with `kind`.
- `client.replay.entry.get(id, kind)` takes the session kind, and returns `undefined` for an entry of another kind.
- `ReplaySession.setActiveEntry()` is removed. Use `client.replay.session.setActiveEntry(id, entryId)`.
- Placeholders in `ReplaySendOptions` use the SDK `ReplayPlaceholder` type, with preprocessors written as `{ kind: "prefix", value }`, `{ kind: "workflow", workflowId }` and so on.
- `InstanceSettings.ai`, `AISettings` and the AI provider input types are removed, and `client.instance.settings.setAI()` throws, because Caido 0.59.0 removed AI settings from instance settings. Use `client.ai.provider`.
- `CreateRequestOptions` no longer has `alteration` and `parentId`, which Caido 0.58.0 removed from `createRequest`.
- String inputs (raw requests, workflow inputs and WebSocket text) are sent as UTF-8. Characters from U+0080 to U+00FF used to be sent as one byte each and are now two. Pass a `Uint8Array` to send exact bytes.

### Added

- `client.ai.provider` lists, gets, creates, updates, tests and deletes AI providers. Credentials go in one `auth` field: an API key, or AWS credentials with a region for Bedrock. `AIUserError` reports why a provider rejected a request.
- `client.ai.model` lists the models of every provider or of one provider, and creates, updates and deletes custom models.
- `ReplaySessionHttp.send(request?, options?)` sends a `ReplayHttpRequestInput` and returns its entry with the response. Without a request, it sends what the session holds. The request replaces the session draft, and the options are saved to the session settings. `start()` returns a `ReplayTask` to `wait()` on later. Once `wait()` resolves, `status` says how the task ended and `error` holds the entry's error message.
- `ReplaySessionWs.send(request?)` opens the WebSocket and returns a `ReplayWsTask` with `sendMessage()`, a live `messages()` iterator and `close()`. A request replaces the upgrade request in the session draft. `ReplayEntryWs.messages()` returns the message history.
- `ReplaySessionPipeline.send(requests?)` sends requests together and returns a `ReplayEntryPipeline` with one HTTP entry per request, in order. Sending requests replaces unsent changes to the session requests.
- `entries()` on each session kind returns entries of that kind.
- `ReplaySessionUnknown` and `ReplayEntryUnknown` stand for session and entry kinds that this version of the SDK does not know, so a newer Caido does not break listing them. `ReplaySessionPipeline.settings.strategy` is `undefined` for a strategy this version does not know.
- `ReplaySessionKind`, `PipelineStrategy`, `PipelineFailureBehavior`, `ReplayWsMessageDirection`, `ReplayWsMessageFormat` and `AIProviderAuthKind` const objects, to use instead of string values.

### Deprecated

- `client.replay.send()`. Create a session with `client.replay.session.create()` and call `send()` on it. Its result no longer fills `error`, because Caido does not report an error code for a replay send. Read `entry.error` instead.

### Fixed

- `client.replay.session.create()` encodes a raw request before sending it, so creating a session from a raw request works ([#37](https://github.com/caido/sdk-js/issues/37)).
- `client.request.create()` no longer sends fields that Caido 0.58.0 removed, so it works on current releases.
- `client.dnsRewrite.create()` used GraphQL type names that current Caido releases do not define, so it always failed.
- Strings with characters above U+00FF, such as emoji, no longer throw, and byte arrays larger than about 150 KB no longer overflow the call stack when they are sent.
