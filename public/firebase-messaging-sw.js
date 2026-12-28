/* global self, clients */
// সময়মতো — Firebase Cloud Messaging background push handler.
// Registered with scope '/firebase-cloud-messaging-push-scope' so it never
// conflicts with the PWA (Workbox) service worker that owns '/'.
// Plain Web Push handling: FCM delivers a JSON payload with
// { notification: { title, body }, data: { url } }.

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = {};
  }

  const notification = payload.notification || {};
  const data = payload.data || {};
  const title = notification.title || data.title || 'সময়মতো';
  const body = notification.body || data.body || '';
  const url = data.url || (payload.fcmOptions && payload.fcmOptions.link) || '/';

  event.waitUntil(
    self.registration.showNotification(title, {
      body: body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      data: { url: url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if ('focus' in client) {
            if ('navigate' in client) {
              client.navigate(targetUrl).catch(() => undefined);
            }
            return client.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(targetUrl);
        }
        return undefined;
      }),
  );
});
