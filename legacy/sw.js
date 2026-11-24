// Simple Service Worker to prevent 404 errors
// This file prevents the browser from looking for a missing service worker

self.addEventListener('install', function(event) {
    // Skip waiting to activate immediately
    self.skipWaiting();
});

self.addEventListener('activate', function(event) {
    // Take control of all pages immediately
    event.waitUntil(self.clients.claim());
});

// No other functionality needed for your app

