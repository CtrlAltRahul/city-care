/* =====================================================================
   02-mock-api.js
   Categories, placeholder SVG helper, and the REAL Cloud Firestore
   data layer for civic reports (`reports` collection).
   Zero fake / hardcoded reports, stats, or scorecards.

   Classic scripts sharing one global scope. Load order is load-bearing:
   01 -> 02 -> 03 -> 04 -> 05. Do not reorder, and do not add defer.
   ===================================================================== */

/* ══════════════════════════════════════════════════════════════════════
   2. CATEGORIES
   ══════════════════════════════════════════════════════════════════════ */
const CATEGORIES = [
  { id:1, slug:"pothole",     icon:"🕳", name:"Roads & potholes",    desc:"Broken surface, craters, unsafe stretch", sla:21 },
  { id:2, slug:"streetlight", icon:"💡", name:"Streetlights",        desc:"Dark stretch, flickering, pole damage",   sla:14 },
  { id:3, slug:"garbage",     icon:"🗑", name:"Garbage & sanitation",desc:"Uncleared dump, overflowing bin",         sla:7  },
  { id:4, slug:"water",       icon:"💧", name:"Water & drainage",    desc:"Leak, sewage overflow, waterlogging",     sla:14 },
  { id:5, slug:"footpath",    icon:"🚸", name:"Footpath & safety",   desc:"Blocked path, open drain, missing sign",  sla:21 },
  { id:6, slug:"property",    icon:"🏚", name:"Public property",     desc:"Damaged park, bus stop, toilet, wall",    sla:21 },
];

/* Branded illustration used ONLY when a report has no photo attached. */
const TINT = { pothole:"#8A6A3A", streetlight:"#3B4A78", garbage:"#6B7A3A",
               water:"#356A82", footpath:"#7A5A46", property:"#5A5A6B" };

function placeholderSVG(slug, glyph) {
  const t = TINT[slug] || "#1C5A46";
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 250'>" +
    "<defs><pattern id='h' width='14' height='14' patternTransform='rotate(35)' " +
    "patternUnits='userSpaceOnUse'><line x1='0' y1='0' x2='0' y2='14' " +
    "stroke='" + t + "' stroke-opacity='.18' stroke-width='5'/></pattern></defs>" +
    "<rect width='400' height='250' fill='" + t + "' fill-opacity='.13'/>" +
    "<rect width='400' height='250' fill='url(#h)'/>" +
    "<text x='200' y='118' font-size='48' text-anchor='middle'>" + (glyph || "") + "</text>" +
    "<text x='200' y='158' font-size='11' text-anchor='middle' fill='" + t + "' " +
    "font-family='monospace' letter-spacing='2'>NO PHOTO</text></svg>";
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

/* Global — referenced from inline onerror so a broken image never shows. */
function imgFail(el, slug, glyph) {
  el.onerror = null;
  el.src = placeholderSVG(slug, decodeURIComponent(glyph || ""));
}

/* Returns a real uploaded report photo if present, otherwise a clean category placeholder. */
function reportImg(r, height, extraStyle) {
  const cat = CATEGORIES.find(c => c.id === r.categoryId) || CATEGORIES[0];
  const realUrl = (Array.isArray(r.photos) && r.photos[0]) ? r.photos[0] : null;
  const src = realUrl || placeholderSVG(cat.slug, cat.icon);
  return '<img src="' + src + '" alt="' + esc(r.title || cat.name) + '" loading="lazy" decoding="async" ' +
    'onerror="imgFail(this,\'' + cat.slug + '\',\'' + encodeURIComponent(cat.icon) + '\')" ' +
    'style="width:100%;height:' + height + 'px;object-fit:cover;display:block;' +
    (extraStyle || "") + '">';
}

/* Clean category tile art for the Home & Wizard category pickers (no fake report photos). */
function catImg(cat, height, extraStyle) {
  const t = TINT[cat.slug] || "#1C5A46";
  return '<div style="width:100%;height:' + height + 'px;display:grid;place-items:center;' +
    'background:linear-gradient(135deg,' + t + '22,' + t + '0d);' + (extraStyle || "") + '">' +
    '<span style="font-size:' + Math.round(height * 0.42) + 'px;line-height:1">' + cat.icon + "</span></div>";
}

/* ══════════════════════════════════════════════════════════════════════
   2b. FIRESTORE DATA LAYER (`reports` collection)
   ══════════════════════════════════════════════════════════════════════ */
const MOCK = {
  _reportsCol() {
    if (typeof AUTH === "undefined" || !AUTH.getDb) {
      throw new Error("Firestore is not initialized.");
    }
    return AUTH.getDb().collection("reports");
  },

  _withTimeout(promise, ms = 10000) {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Firestore request timed out. Please check your connection.")), ms);
      }),
    ]).finally(() => clearTimeout(timer));
  },

  _daysSince(iso, status) {
    if (status === "verified_fixed") return 0;
    const ms = Date.now() - new Date(iso).getTime();
    return Math.max(0, Math.floor(ms / 864e5));
  },

  _normalize(doc) {
    const d = typeof doc.data === "function" ? (doc.data() || {}) : doc;
    const photos = Array.isArray(d.photos) ? d.photos.filter(Boolean) : [];
    const events = Array.isArray(d.events) ? d.events : [];
    const createdAt = d.createdAt || new Date().toISOString();
    const status = d.status || "open";
    return {
      ...d,
      ref: d.ref || doc.id,
      photos,
      mediaCount: photos.length,
      events,
      supportCount: Number(d.supportCount || 0),
      supportedBy: Array.isArray(d.supportedBy) ? d.supportedBy : [],
      verifiedFixed: Number(d.verifiedFixed || 0),
      verifiedBroken: Number(d.verifiedBroken || 0),
      daysOpen: this._daysSince(createdAt, status),
      createdAt,
      status,
    };
  },

  mkRef(d) {
    const cs = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "";
    for (let k = 0; k < 6; k++) s += cs[Math.floor(Math.random() * cs.length)];
    return "CC-" + d.getFullYear() + "-" + s;
  },

  fakeHash(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
    return (h.toString(16) + "a3f19c47bd0e2185").slice(0, 16);
  },

  _appendEvent(report, type, by, note) {
    const events = Array.isArray(report.events) ? [...report.events] : [];
    const prev = events.length ? events[events.length - 1] : null;
    const seq = prev ? Number(prev.seq || events.length) + 1 : 1;
    const prevHash = prev ? prev.hash : null;
    const at = Date.now();
    const hash = this.fakeHash(report.ref + "|" + seq + "|" + type + "|" + at + "|" + (prevHash || ""));
    events.push({ seq, type, by, at, note, hash, prevHash });
    return events;
  },

  _haversineM(lat1, lng1, lat2, lng2) {
    const toRad = x => (x * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  },

  _median(nums) {
    if (!nums.length) return 0;
    const sorted = [...nums].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  },

  async _fetchAll() {
    const snap = await this._withTimeout(this._reportsCol().get(), 10000);
    const items = [];
    snap.forEach(doc => items.push(this._normalize(doc)));
    items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return items;
  },

  async handle(key, o = {}) {
    const p = o.params || {}, b = o.body || {}, pp = o.pathParams || {};

    switch (key) {
      case "getProfile":
        return state.user;

      case "listCategories":
        return CATEGORIES;

      case "resolveArea": {
        const lat = Number(p.lat), lng = Number(p.lng);
        try {
          const url = "https://nominatim.openstreetmap.org/reverse?format=json&lat=" +
            encodeURIComponent(lat) + "&lon=" + encodeURIComponent(lng) + "&zoom=16&addressdetails=1";
          const res = await this._withTimeout(fetch(url, { headers: { Accept: "application/json" } }), 6000);
          if (res.ok) {
            const g = await res.json();
            const a = g.address || {};
            const stateName = a.state || a.region || "";
            const district = a.state_district || a.county || a.city_district || "";
            const city = a.city || a.town || a.village || a.municipality || district || "";
            const ward = a.suburb || a.neighbourhood || a.quarter || a.road || "";
            return {
              state: stateName || "India",
              district: district || city || "—",
              ulb: city || district || "Local Authority",
              ward: ward || "—",
              routingTier: city ? 2 : 1,
              address: g.display_name || "",
            };
          }
        } catch (_) {
          // Fall back silently so the user can edit address manually
        }
        return {
          state: "",
          district: "",
          ulb: "",
          ward: "",
          routingTier: 1,
          address: "",
        };
      }

      case "checkDuplicates": {
        const all = await this._fetchAll();
        const lat = Number(p.lat), lng = Number(p.lng);
        const near = all
          .filter(r => r.categoryId == p.categoryId && ["open", "escalated"].includes(r.status))
          .map(r => ({
            ...r,
            distanceM: (!isNaN(lat) && !isNaN(lng) && r.lat != null && r.lng != null)
              ? this._haversineM(lat, lng, Number(r.lat), Number(r.lng))
              : 999999,
          }))
          .filter(r => r.distanceM <= 250)
          .sort((a, b2) => a.distanceM - b2.distanceM)
          .slice(0, 5);
        return { count: near.length, items: near };
      }

      case "createReport": {
        if (!state.user || !state.user.uid) {
          throw new Error("Please sign in to file a report.");
        }
        const cat = CATEGORIES.find(c => c.id == b.categoryId) || CATEGORIES[0];
        const now = new Date();
        const ref = this.mkRef(now);
        const photos = Array.isArray(b.photos) ? b.photos.filter(Boolean).slice(0, 4) : [];

        // Guard against Firestore 1 MB document limit
        const totalChars = photos.reduce((s, x) => s + String(x).length, 0);
        if (totalChars > 900000) {
          throw new Error("Photos are too large combined. Please remove one photo or upload smaller images.");
        }

        const reporterName = b.anonymous
          ? "Anonymous"
          : AUTH.displayName(state.user);

        const baseReport = {
          ref,
          categoryId: cat.id,
          categoryName: cat.name,
          categoryIcon: cat.icon,
          title: String(b.title || "").trim(),
          description: String(b.description || "").trim(),
          address: String(b.address || "").trim(),
          state: String(b.state || "").trim(),
          district: String(b.district || "").trim(),
          ulb: String(b.ulb || "").trim() || String(b.district || "").trim() || "Local Authority",
          ward: String(b.ward || "").trim(),
          lat: Number(b.lat),
          lng: Number(b.lng),
          status: "open",
          supportCount: 0,
          supportedBy: [],
          photos,
          mediaCount: photos.length,
          verifiedFixed: 0,
          verifiedBroken: 0,
          createdAt: now.toISOString(),
          slaDueAt: new Date(now.getTime() + cat.sla * 864e5).toISOString(),
          externalRef: null,
          anonymous: Boolean(b.anonymous),
          reporterUid: state.user.uid,
          reporter: reporterName,
        };

        baseReport.events = this._appendEvent(
          baseReport,
          "Report filed",
          reporterName,
          photos.length
            ? "Filed with " + photos.length + (photos.length === 1 ? " photo" : " photos") + " and GPS coordinates."
            : "Filed with GPS coordinates."
        );

        await this._withTimeout(this._reportsCol().doc(ref).set(baseReport), 15000);
        return this._normalize(baseReport);
      }

      case "listReports": {
        let out = await this._fetchAll();
        if (p.q) {
          const q = String(p.q).toLowerCase();
          out = out.filter(r =>
            (r.title + " " + r.address + " " + r.ref + " " + r.ulb + " " + r.reporter + " " + r.state).toLowerCase().includes(q)
          );
        }
        if (p.categoryId) out = out.filter(r => r.categoryId == p.categoryId);
        if (p.status)     out = out.filter(r => r.status === p.status);
        if (p.state)      out = out.filter(r => r.state === p.state);
        if (p.sort === "oldest")   out.sort((a, b2) => new Date(a.createdAt) - new Date(b2.createdAt));
        else if (p.sort === "support") out.sort((a, b2) => b2.supportCount - a.supportCount);
        else if (p.sort === "days")    out.sort((a, b2) => b2.daysOpen - a.daysOpen);
        else out.sort((a, b2) => new Date(b2.createdAt) - new Date(a.createdAt));
        return { total: out.length, items: out.slice(0, +(p.limit || 60)) };
      }

      case "getReport": {
        const snap = await this._withTimeout(this._reportsCol().doc(pp.ref).get(), 10000);
        if (!snap.exists) throw new Error("No report found with reference " + pp.ref + ".");
        return this._normalize(snap);
      }

      case "supportReport": {
        if (!state.user || !state.user.uid) throw new Error("Please sign in to support a report.");
        const refDoc = this._reportsCol().doc(pp.ref);
        const snap = await this._withTimeout(refDoc.get(), 10000);
        if (!snap.exists) throw new Error("Report not found.");
        const r = this._normalize(snap);
        if (r.supportedBy.includes(state.user.uid)) {
          return { supportCount: r.supportCount, alreadySupported: true };
        }
        const nextCount = r.supportCount + 1;
        const nextSupporters = [...r.supportedBy, state.user.uid];
        await this._withTimeout(refDoc.update({ supportCount: nextCount, supportedBy: nextSupporters }), 10000);
        return { supportCount: nextCount, alreadySupported: false };
      }

      case "deleteReport": {
        if (!state.user || !state.user.uid) throw new Error("Please sign in first.");
        const refDoc = this._reportsCol().doc(pp.ref);
        const snap = await this._withTimeout(refDoc.get(), 10000);
        if (!snap.exists) throw new Error("Report not found.");
        const r = this._normalize(snap);
        if (r.reporterUid !== state.user.uid) {
          throw new Error("You can only delete reports that you filed.");
        }
        await this._withTimeout(refDoc.delete(), 10000);
        return { deleted: true, ref: pp.ref };
      }

      case "myReports": {
        if (!state.user || !state.user.uid) return { total: 0, items: [] };
        const snap = await this._withTimeout(
          this._reportsCol().where("reporterUid", "==", state.user.uid).get(),
          10000
        );
        const items = [];
        snap.forEach(doc => items.push(this._normalize(doc)));
        items.sort((a, b2) => new Date(b2.createdAt) - new Date(a.createdAt));
        return { total: items.length, items };
      }

      case "getRouting": {
        const cat = CATEGORIES.find(c => c.id == p.categoryId) || CATEGORIES[0];
        const ulbLabel = p.ulb || "Local Municipal Authority";
        return {
          department: cat.name + " Department, " + ulbLabel,
          channel: "cpgrams",
          slaDays: cat.sla,
          cpgramsUrl: "https://pgportal.gov.in/",
          localApp: { name: "CPGRAMS Portal", url: "https://pgportal.gov.in/" },
          draftText: "Subject: " + cat.name + " — unresolved civic issue\n\n" +
            "I wish to bring to your attention a " + cat.name.toLowerCase() +
            " problem at the location detailed below. Photographic evidence and GPS coordinates " +
            "are attached.\n\nLocation: " + (p.address || "—") +
            "\nCoordinates: " + (p.lat || "—") + ", " + (p.lng || "—") +
            "\nReference on City Care: " + (p.ref || "—") +
            "\n\nI request that the concerned department inspect and resolve this, and that the " +
            "resolution be communicated with evidence of the work carried out.\n\nRegards,\n" +
            (state.user ? AUTH.displayName(state.user) : "A resident"),
        };
      }

      case "draftEscalation":
        return {
          escalationId: pp.ref || b.reportRef || ("esc-" + Date.now()),
          tier: 1,
          channel: "cpgrams",
          slaDueAt: new Date(Date.now() + 21 * 864e5).toISOString(),
        };

      case "linkExternalRef": {
        const refId = pp.id || b.reportRef;
        if (!refId) throw new Error("Missing report reference.");
        const refDoc = this._reportsCol().doc(refId);
        const snap = await this._withTimeout(refDoc.get(), 10000);
        if (!snap.exists) throw new Error("Report not found.");
        const r = this._normalize(snap);
        const events = this._appendEvent(
          r,
          "Escalated to authority",
          state.user ? AUTH.displayName(state.user) : "citizen",
          "Official reference linked: " + b.externalRef + ". Redressal clock active."
        );
        await this._withTimeout(refDoc.update({
          externalRef: String(b.externalRef || "").trim(),
          status: "escalated",
          events,
        }), 10000);
        return { linked: true, externalRef: b.externalRef };
      }

      case "submitVerify": {
        if (!state.user || !state.user.uid) throw new Error("Please sign in to verify a report.");
        const refDoc = this._reportsCol().doc(pp.ref);
        const snap = await this._withTimeout(refDoc.get(), 10000);
        if (!snap.exists) throw new Error("Report not found.");
        const r = this._normalize(snap);
        const isFixed = b.verdict === "fixed";
        const byName = AUTH.displayName(state.user);

        const updates = isFixed
          ? {
              verifiedFixed: r.verifiedFixed + 1,
              status: "verified_fixed",
              resolvedAt: new Date().toISOString(),
              events: this._appendEvent(r, "Verified as fixed", byName, "Confirmed resolved by resident."),
            }
          : {
              verifiedBroken: r.verifiedBroken + 1,
              status: "verified_broken",
              events: this._appendEvent(r, "Disputed — still broken", byName, "Resident reported the issue is still unresolved."),
            };

        await this._withTimeout(refDoc.update(updates), 10000);
        return { accepted: true, status: updates.status };
      }

      case "platformStats": {
        const R = await this._fetchAll();
        const claimedOrChecked = R.filter(r => ["claimed_fixed", "verified_fixed", "verified_broken"].includes(r.status)).length;
        const broken = R.filter(r => r.status === "verified_broken").length;
        const resolvedDurations = R
          .filter(r => r.status === "verified_fixed" && r.resolvedAt)
          .map(r => Math.max(0, Math.floor((new Date(r.resolvedAt) - new Date(r.createdAt)) / 864e5)));
        const cities = new Set(R.map(r => r.ulb).filter(Boolean));
        const states = new Set(R.map(r => r.state).filter(Boolean));

        return {
          totalReports: R.length,
          openReports: R.filter(r => !["verified_fixed", "withdrawn"].includes(r.status)).length,
          verifiedFixed: R.filter(r => r.status === "verified_fixed").length,
          disputedClosures: broken,
          disputeRate: claimedOrChecked ? +(broken / claimedOrChecked).toFixed(3) : 0,
          totalDaysOpen: R.reduce((s, r) => s + r.daysOpen, 0),
          medianDaysToFix: this._median(resolvedDurations),
          slaBreached: R.filter(r => {
            const cat = CATEGORIES.find(c => c.id === r.categoryId) || CATEGORIES[0];
            return r.daysOpen > cat.sla && r.status !== "verified_fixed";
          }).length,
          citiesCovered: cities.size,
          statesCovered: states.size,
          latestReport: R[0] || null,
          byCategory: CATEGORIES.map(c => ({
            name: c.name.split(" ")[0],
            slug: c.slug,
            count: R.filter(r => r.categoryId === c.id).length,
          })),
        };
      }

      case "areaScorecards": {
        const R = await this._fetchAll();
        const groups = {};
        R.forEach(r => {
          const key2 = (r.ulb || r.district || r.state || "Unknown").trim();
          if (!groups[key2]) groups[key2] = { ulb: key2, city: r.state || r.district || "India", items: [] };
          groups[key2].items.push(r);
        });
        return Object.values(groups)
          .map(g => {
            const total = g.items.length;
            const fixed = g.items.filter(r => r.status === "verified_fixed");
            const durations = fixed
              .filter(r => r.resolvedAt)
              .map(r => Math.max(0, Math.floor((new Date(r.resolvedAt) - new Date(r.createdAt)) / 864e5)));
            const claimed = g.items.filter(r => ["claimed_fixed", "verified_fixed", "verified_broken"].includes(r.status)).length;
            const broken = g.items.filter(r => r.status === "verified_broken").length;
            const withinSla = g.items.filter(r => {
              const cat = CATEGORIES.find(c => c.id === r.categoryId) || CATEGORIES[0];
              return r.daysOpen <= cat.sla || r.status === "verified_fixed";
            }).length;
            return {
              ulb: g.ulb,
              city: g.city,
              reports: total,
              medianDays: this._median(durations),
              disputeRate: claimed ? +(broken / claimed).toFixed(2) : 0,
              slaCompliance: total ? +(withinSla / total).toFixed(2) : 0,
            };
          })
          .sort((a, b2) => b2.reports - a.reports);
      }

      default:
        throw new Error("No handler for " + key);
    }
  },
};
