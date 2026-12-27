---
name: add-ipc-channel
description: Use when adding a new request the renderer can make of the main process (DB query, tournament action, window action), or a new event the main process sends. Covers the contract, the handler and what the compiler cannot check.
---

# Adding a request or an event

`shared/ipc.ts` is the contract between the two processes. Start there and follow the compiler: it reports a missing handler, a wrong type and a misspelled name.

## A request (the page asks, the main process answers)

1. **`shared/ipc.ts`**: declare it in `ApiRequests` with its real result, including `undefined` or `null` for something missing, and add its name to `REQUESTS`. New shapes go in `shared/types.ts`.
2. **The work itself**
   - Database: a function in the matching file of `electron/db/`, with a test in `tests/db.test.ts`. For a new column or table, follow `/change-db-schema`.
   - Tournament: a method on `TournamentManager`, with a test. If it changes the tournament, run it through `this.act()`, which makes it possible to undo, saves it and shows it; add its name to `UndoAction` and to the `undo.…` texts. Otherwise end with `this.broadcastState()`, which also saves.
   - Window: `electron/windows.ts`.
3. **`electron/ipc/<topic>.ts`**: the handler. Usually one line.
4. **The page**: `window.api.<name>(...)`. Wrap it in `useAction()` or show the error some other way.
5. **On a phone too?** Only if someone needs it while walking around, and nothing it does is final. Then add it to `PHONE_REQUESTS` (`shared/phone.ts`) and say what its arguments must be in `electron/phone/requests.ts`.

The types are not checked while the app runs. Check arguments that hold money, sizes or paths in the handler (`checkConfig()` is the model). Throw when something cannot be done; do not return as if it had worked. If the operator can do something about it, throw a `UserError` with a text in both languages (`electron/texts.ts`), and the page shows that text.

In the page, load data with `useLoad()` and run actions with `useAction()`; both show a failure.

## An event (the main process tells the page)

1. **`shared/ipc.ts`**: declare it in `ApiEvents` with its payload, and add its name to `EVENTS`.
2. Send it with `broadcast(name, payload)` to every window or `send(window, name, payload)` to one.
3. In the page, `window.api.<name>(callback)` subscribes and returns the function that unsubscribes: return it from the effect.

Anything about the current tournament already arrives with `onTournamentState`: use `useTournamentState()`.

## Verify

```bash
npm run check
npx vite build && npm run test:smoke   # extend it if the new path matters during a live night
```
