/**
 * Replaces the old app's service worker on mred-randomprojects.github.io/fulbito/.
 *
 * The old worker served the app shell from its cache, so without this the
 * people who installed the app would keep opening the old app. This one takes
 * over at once, deletes the old app's caches (only `fulbito-*`: the origin's
 * Cache Storage is shared with every sibling app), unregisters itself and
 * reloads the open tabs, which then get the "nos mudamos" page from the
 * network. Nothing in localStorage or IndexedDB is touched: that is the data
 * the page carries to futbolin.ar.
 */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith("fulbito-")).map((n) => caches.delete(n)));
      await self.registration.unregister();
      const tabs = await self.clients.matchAll({ type: "window" });
      for (const tab of tabs) tab.navigate(tab.url);
    })(),
  );
});
