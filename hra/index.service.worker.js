// This service worker is required to expose an exported Godot project as a
// Progressive Web App. It provides an offline fallback page telling the user
// that they need an Internet connection to run the project if desired.
// Incrementing CACHE_VERSION will kick off the install event and force
// previously cached resources to be updated from the network.
/** @type {string} */
const CACHE_VERSION = '1797550467|255696482';
/** @type {string} */
const CACHE_PREFIX = 'Planov-sw-cache-';
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
// PLANOV_ENGINE_CACHE: trvalá mezipaměť jádra Godotu (mění se jen s verzí Godotu)
const ENGINE_PREFIX = 'Planov-engine-';
const ENGINE_CACHE = ENGINE_PREFIX + '018021a21ce1';
const ENGINE_FILES = ['index.wasm', 'index.js', 'index.audio.worklet.js', 'index.audio.position.worklet.js'];
/** @type {string} */
const OFFLINE_URL = 'index.offline.html';
/** @type {boolean} */
const ENSURE_CROSSORIGIN_ISOLATION_HEADERS = true;
// Files that will be cached on load.
/** @type {string[]} */
const CACHED_FILES = ["index.html","index.js","index.offline.html","index.icon.png","index.apple-touch-icon.png","index.audio.worklet.js","index.audio.position.worklet.js"];
// Files that we might not want the user to preload, and will only be cached on first load.
/** @type {string[]} */
const CACHEABLE_FILES = ["index.wasm","index.pck"];
const FULL_CACHE = CACHED_FILES.concat(CACHEABLE_FILES);

self.addEventListener('install', (event) => {
	self.skipWaiting();
	event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(CACHED_FILES)));
});

self.addEventListener('activate', (event) => {
	event.waitUntil(caches.keys().then(
		function (keys) {
			// Remove old caches.
			return Promise.all(keys.filter((key) => (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) || (key.startsWith(ENGINE_PREFIX) && key !== ENGINE_CACHE)).map((key) => caches.delete(key)));
		}
	).then(function () {
		// Enable navigation preload if available.
		return ('navigationPreload' in self.registration) ? self.registration.navigationPreload.disable() : Promise.resolve();
	}).then(() => self.clients.claim()));
});

/**
 * Ensures that the response has the correct COEP/COOP headers
 * @param {Response} response
 * @returns {Response}
 */
function ensureCrossOriginIsolationHeaders(response) {
	if (response.headers.get('Cross-Origin-Embedder-Policy') === 'require-corp'
		&& response.headers.get('Cross-Origin-Opener-Policy') === 'same-origin') {
		return response;
	}

	const crossOriginIsolatedHeaders = new Headers(response.headers);
	crossOriginIsolatedHeaders.set('Cross-Origin-Embedder-Policy', 'require-corp');
	crossOriginIsolatedHeaders.set('Cross-Origin-Opener-Policy', 'same-origin');
	const newResponse = new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers: crossOriginIsolatedHeaders,
	});

	return newResponse;
}

/**
 * Calls fetch and cache the result if it is cacheable
 * @param {FetchEvent} event
 * @param {Cache} cache
 * @param {boolean} isCacheable
 * @returns {Response}
 */
async function fetchAndCache(event, cache, isCacheable) {
	// Use the preloaded response, if it's there
	/** @type { Response } */
	let response = await event.preloadResponse;
	if (response == null) {
		// Or, go over network.
		response = await self.fetch(event.request);
	}

	if (ENSURE_CROSSORIGIN_ISOLATION_HEADERS) {
		response = ensureCrossOriginIsolationHeaders(response);
	}

	if (isCacheable) {
		// And update the cache
		cache.put(event.request, response.clone());
	}

	return response;
}

self.addEventListener(
	'fetch',
	/**
	 * Triggered on fetch
	 * @param {FetchEvent} event
	 */
	(event) => {
		const isNavigate = event.request.mode === 'navigate';
		const url = event.request.url || '';
		const referrer = event.request.referrer || '';
		const base = referrer.slice(0, referrer.lastIndexOf('/') + 1);
		const local = url.startsWith(base) ? url.replace(base, '') : '';
		const isCacheable = FULL_CACHE.some((v) => v === local) || (base === referrer && base.endsWith(CACHED_FILES[0]));
		if (ENGINE_FILES.includes(local)) {
			// PLANOV_ENGINE_CACHE: jádro nejdřív z trvalé mezipaměti, ze sítě jen poprvé
			event.respondWith((async () => {
				const ec = await caches.open(ENGINE_CACHE);
				let r = await ec.match(event.request);
				if (r == null) {
					r = await self.fetch(event.request);
					if (r.ok) {
						await ec.put(event.request, r.clone());
					}
				}
				if (ENSURE_CROSSORIGIN_ISOLATION_HEADERS) {
					r = ensureCrossOriginIsolationHeaders(r);
				}
				return r;
			})());
			return;
		}
		if (isNavigate || isCacheable) {
			// PLANOV_NETWORK_FIRST: vždy nejnovější verze ze sítě, mezipaměť jen bez internetu
			event.respondWith((async () => {
				const cache = await caches.open(CACHE_NAME);
				try {
					let response = await self.fetch(event.request, { cache: 'no-cache' });
					if (ENSURE_CROSSORIGIN_ISOLATION_HEADERS) {
						response = ensureCrossOriginIsolationHeaders(response);
					}
					if (isCacheable && response.ok) {
						cache.put(event.request, response.clone());
					}
					return response;
				} catch (e) {
					let cached = await cache.match(event.request);
					if (cached != null) {
						if (ENSURE_CROSSORIGIN_ISOLATION_HEADERS) {
							cached = ensureCrossOriginIsolationHeaders(cached);
						}
						return cached;
					}
					return caches.match(OFFLINE_URL);
				}
			})());
		} else if (ENSURE_CROSSORIGIN_ISOLATION_HEADERS) {
			event.respondWith((async () => {
				let response = await fetch(event.request);
				response = ensureCrossOriginIsolationHeaders(response);
				return response;
			})());
		}
	}
);

self.addEventListener('message', (event) => {
	// No cross origin
	if (event.origin !== self.origin) {
		return;
	}
	const id = event.source.id || '';
	const msg = event.data || '';
	// Ensure it's one of our clients.
	self.clients.get(id).then(function (client) {
		if (!client) {
			return; // Not a valid client.
		}
		if (msg === 'claim') {
			self.skipWaiting().then(() => self.clients.claim());
		} else if (msg === 'clear') {
			caches.delete(CACHE_NAME);
		} else if (msg === 'update') {
			self.skipWaiting().then(() => self.clients.claim()).then(() => self.clients.matchAll()).then((all) => all.forEach((c) => c.navigate(c.url)));
		}
	});
});

