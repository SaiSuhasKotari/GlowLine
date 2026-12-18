# JavaScript and React notes

These examples point to production code where possible. The hoisting example is deliberately kept here as a learning note instead of relying on surprising execution order in app code.

## Closures

`createApiClient` in `studio/client/src/api.js` returns methods that retain access to its inner `request` function and `baseUrl`. `createRequestLogger` in `studio/api/middleware.js` returns middleware that retains `appName`. Each request gets its own `requestId` and start time.

## Event loop and async I/O

Express does not block the Node.js event loop while PostgreSQL, MongoDB, or the OpenAI API is waiting on I/O. The Studio uses `async` route handlers and promise forwarding. The browser preview simulates a short asynchronous response in `previewRequest` so loading states are visible.

## Hoisting

Function declarations are initialized before their surrounding scope runs. This small example works even though the call appears first:

```js
const label = projectLabel('Midnight Sessions');
function projectLabel(name) {
  return `GlowLine project: ${name}`;
}
```

Production Studio code uses imports and explicit declarations for readability; it does not depend on `var` hoisting or access a `let`/`const` variable before initialization.

## Promises and callbacks

`fetch`, database queries, and `client.responses.create` return promises. `async`/`await` is used in API routes and React effects to make success and failure paths easier to follow. The request logger also registers a callback with `res.on('finish', ...)`; it is a small event callback attached to an asynchronous response lifecycle. `asyncRoute` converts a promise rejection into Express's `next(error)` path.

## React composition, state, and effects

- `App.jsx` composes route screens inside `Layout`.
- `UI.jsx` provides reusable `Button`, `Panel`, `Loading`, `Notice`, and title components.
- Pages use `useState` for form, loading, error, and fetched data.
- `useEffect` starts reads when a route mounts or its project ID changes; cleanup ignores late results after navigation.
- `BrowserRouter`, `Routes`, and `Route` implement client-side navigation without reloading the document.

## Hoisting and the temporal dead zone

A function declaration can be called before its declaration appears in the same scope. A let or const binding cannot be accessed before initialization. In billing.js, createCheckout can call the checkoutOrigin helper declared below it. The example above demonstrates the same rule.
