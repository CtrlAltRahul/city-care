# City Care — front end

An independent public register for civic complaints in India. Citizens file a
report with geotagged photographic evidence; the platform routes it to the right
authority, holds the case open on a public record, and requires proof before
anyone can call it resolved.

No build step, no framework, no bundler. Open `index.html` and it runs.

---

## Structure

```
index.html                  markup and shell only
assets/
  css/styles.css            all styling, both themes
  js/
    01-config.js            API config, endpoint map, backend hook docs, api()
    02-mock-api.js          categories, imagery registry, mock backend
    03-core.js              state, helpers, nav, components, theme, background
    04-pages.js             every page renderer
    05-router.js            hash router and boot
```

These are **classic scripts sharing one global scope**, not ES modules.
Load order is load-bearing — `01 → 02 → 03 → 04 → 05`. Do not reorder the
script tags, and do not add `defer` or `async`: several modules touch the DOM
at load, and they rely on running after the body has parsed.

If you later move to a bundler, converting to ES modules is mechanical:
add `export` to the top-level declarations listed in each file header and
`import` them where used.

---

## Wiring up Boomi

Everything lives in `01-config.js`.

```js
const API_CONFIG = {
  baseUrl : "https://YOUR-BOOMI-ATOM.boomi.com/ws/rest/civic/v1",
  useMock : false,                       // ← flip this
  headers : { "X-API-Key": "<key>" },
};
```

`ENDPOINTS` below it declares all 22 calls — method, path, and whether the
bearer token is attached. Change a path there and the whole app follows;
nothing outside `api()` calls `fetch`.

`BACKEND_HOOKS`, in the same file, documents the server-side logic behind each
endpoint. It is the handover document for whoever builds the Boomi processes.
Read it before starting — several items (the audit-chain row lock, the
server-side duplicate re-check, reading stats from the rollup table) are easy
to get wrong and expensive to fix later.

Once the real endpoints are live, delete `02-mock-api.js` and its script tag,
keeping only the `CATEGORIES`, `MEDIA` and `CATEGORY_PHOTO` constants — move
those into `01-config.js`.

The footer badge shows `API: mock` or `API: live` so you always know the mode.

### Demo credentials

Any valid Indian mobile number. The OTP is `123456`.

---

## Before launch

- **Images.** `CATEGORY_PHOTO` in `02-mock-api.js` hotlinks Wikimedia Commons.
  That is fine for development and wrong for production — their policy
  discourages it and there is no CDN edge in India. Download the files,
  convert to WebP, self-host, and change `MEDIA.base`. Every image already has
  an `onerror` fallback, so a dead URL degrades to a placeholder rather than a
  broken image.
- **Auth token.** Currently held in memory, so a refresh signs you out. Move it
  to an httpOnly cookie set by Boomi.
- **Theme.** Also in memory. Persist it in a cookie and set `data-theme`
  server-side to avoid a flash of the wrong theme on load.
- **Wizard navigation.** `DEV.freeStepNav` in `04-pages.js` is `true`, which
  lets you jump to any step with placeholder values filled in. Set it to
  `false` in production — a citizen must not reach Review with a fake location.
- **Map.** The location step has a working coordinate model but renders a
  styled grid instead of tiles. Mount Leaflet in `.geoview` and call the
  existing `setCoords(lat, lng, accuracy)`; everything downstream already
  listens to it.
- **Binary upload.** `wizReview()` calls `requestUpload` → `confirmUpload` with
  a `TODO` where the `PUT` to Drive goes.
- **Photo requirement.** The wizard requires a photo for every category. The
  `requires_photo` column exists in the schema — read it from `listCategories`
  rather than hardcoding, before you add healthcare and education.

---

## Accessibility and performance notes

- Responsive at three breakpoints: bottom tab bar under 860px, filter bar
  collapses under 780px, hero and report detail go single-column under 1000px.
- 44px minimum tap targets; visible keyboard focus throughout.
- `prefers-reduced-motion` disables the background animation, scroll reveals,
  and the counter count-up.
- `prefers-color-scheme` sets the initial theme and keeps following the OS
  until the user overrides it.
- The background canvas caps at ~33fps and 17 nodes, caps `devicePixelRatio`
  at 2, and cancels its animation frame entirely when the tab is hidden.
- Images below the fold are `loading="lazy"`.

---

## Emergency helplines

`HELPLINES` in `03-core.js`. Numbers were verified against india.gov.in,
incredibleindia.gov.in, and MoHFW/PIB releases. They are national; some
services are state-operated and vary locally, which the page states. `tel:`
links do nothing on desktop and work correctly on mobile.
