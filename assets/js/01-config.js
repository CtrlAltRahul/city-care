/* =====================================================================
   01-config.js
   API_CONFIG, the ENDPOINTS map, BACKEND_HOOKS documentation, and api() — the single fetch wrapper.

   Classic scripts sharing one global scope. Load order is load-bearing:
   01 -> 02 -> 03 -> 04 -> 05. Do not reorder, and do not add defer.
   ===================================================================== */

/* ══════════════════════════════════════════════════════════════════════
   1. API CONFIGURATION  —  wire Boomi here, nothing else needs to change
   ══════════════════════════════════════════════════════════════════════ */
const API_CONFIG = {
  // TODO: replace with your Boomi Atom / API Gateway base URL
  baseUrl : "https://YOUR-BOOMI-ATOM.boomi.com/ws/rest/civic/v1",

  // Flip to false once the Boomi endpoints are live.
  useMock : true,

  timeoutMs : 20000,

  // Static headers sent on every request. Add Boomi auth here.
  headers : {
    "Content-Type"  : "application/json",
    "Accept"        : "application/json",
    // "X-API-Key"  : "<boomi-api-key>",
  },

  // Populated after login; sent as Authorization on protected calls.
  authToken : null,
};

/* Firebase configuration for City Care (project: city-care-1064c). */
const FIREBASE_CONFIG = {
  apiKey            : "AIzaSyB7w2aT4Nyg9MFSrpSHHOPLqFNZx3Q7SYw",
  authDomain        : "city-care-1064c.firebaseapp.com",
  projectId         : "city-care-1064c",
  storageBucket     : "city-care-1064c.firebasestorage.app",
  messagingSenderId : "738246612945",
  appId             : "1:738246612945:web:7c74ee7b01126b3f90f2f0",
  measurementId     : "G-ZDC22QH2L6",
};

/* Every endpoint the front end can call. `auth:true` attaches the bearer token.
   Path params are written as {name} and substituted from opts.pathParams.     */
const ENDPOINTS = {
  // --- auth -----------------------------------------------------------
  requestOtp      : { method:"POST", path:"/auth/otp/request"                      },
  verifyOtp       : { method:"POST", path:"/auth/otp/verify"                       },
  register        : { method:"POST", path:"/auth/register"                         },
  getProfile      : { method:"GET",  path:"/users/me",              auth:true      },
  updateProfile   : { method:"PUT",  path:"/users/me",              auth:true      },

  // --- master data ----------------------------------------------------
  listCategories  : { method:"GET",  path:"/master/categories"                     },
  listStates      : { method:"GET",  path:"/master/states"                         },
  resolveArea     : { method:"GET",  path:"/master/resolve-area"                   }, // ?lat=&lng=

  // --- reports --------------------------------------------------------
  checkDuplicates : { method:"GET",  path:"/reports/duplicates"                    }, // ?lat=&lng=&categoryId=
  createReport    : { method:"POST", path:"/reports",               auth:true      },
  listReports     : { method:"GET",  path:"/reports"                               },
  getReport       : { method:"GET",  path:"/reports/{ref}"                         },
  supportReport   : { method:"POST", path:"/reports/{ref}/support", auth:true      },
  withdrawReport  : { method:"POST", path:"/reports/{ref}/withdraw",auth:true      },
  deleteReport    : { method:"DELETE",path:"/reports/{ref}",        auth:true      },
  myReports       : { method:"GET",  path:"/reports/mine",          auth:true      },

  // --- media (Boomi -> Drive) ----------------------------------------
  // Returns { uploadUrl, assetId } or accepts multipart directly.
  requestUpload   : { method:"POST", path:"/media/upload-intent",   auth:true      },
  confirmUpload   : { method:"POST", path:"/media/confirm",         auth:true      },

  // --- escalation -----------------------------------------------------
  getRouting      : { method:"GET",  path:"/routing/resolve"                       }, // ?categoryId=&ulbId=
  draftEscalation : { method:"POST", path:"/escalations/draft",     auth:true      },
  linkExternalRef : { method:"POST", path:"/escalations/{id}/link", auth:true      },

  // --- verification ---------------------------------------------------
  submitVerify    : { method:"POST", path:"/reports/{ref}/verify",  auth:true      },

  // --- analytics ------------------------------------------------------
  platformStats   : { method:"GET",  path:"/stats/platform"                        },
  areaScorecards  : { method:"GET",  path:"/stats/scorecards"                      },
};

/* ══════════════════════════════════════════════════════════════════════
   1b. BACKEND HOOKS — the server-side logic behind each endpoint
   ----------------------------------------------------------------------
   The front end never implements any of this. Each entry below is a Boomi
   process to build. Keep this map in sync with ENDPOINTS above: it is the
   handover document between this file and the integration layer.
   ══════════════════════════════════════════════════════════════════════ */
const BACKEND_HOOKS = {

  /* ---- AUTH ---------------------------------------------------------- */
  requestOtp: {
    endpoint : "POST /auth/otp/request",
    input    : "{ mobile }",
    logic    : [
      "Rate-limit by mobile_hash AND request IP (rate_limit_counter table).",
      "HMAC-SHA256 the mobile with the server pepper -> mobile_hash.",
      "Generate a 6-digit code, store code_hash + expires_at in auth_otp.",
      "Dispatch via SMS gateway. Never return the code in the response.",
    ],
    output   : "{ sent, expiresInSec }",
  },
  verifyOtp: {
    endpoint : "POST /auth/otp/verify",
    logic    : [
      "Compare code_hash, check expiry and attempt count, mark consumed.",
      "Upsert app_user by mobile_hash; write encrypted number to user_pii.",
      "Issue a short-lived JWT plus a refresh token row in user_session.",
      "PREFER an httpOnly cookie over returning the token in the body.",
    ],
    output   : "{ token, user }",
  },

  /* ---- GEOGRAPHY / ROUTING ------------------------------------------- */
  resolveArea: {
    endpoint : "GET /master/resolve-area?lat=&lng=",
    logic    : [
      "ST_Contains against geo_ward.boundary, then geo_ulb.boundary as fallback.",
      "If no polygon matches, fall back to district centroid nearest-neighbour.",
      "Return routingTier from geo_ulb so the UI knows what it can promise.",
      "Cache aggressively — ward boundaries change maybe once a year.",
    ],
    output   : "{ state, district, ulb, ward, routingTier, address }",
  },
  getRouting: {
    endpoint : "GET /routing/resolve?categoryId=&ulbId=",
    logic    : [
      "Query routing_rule ordered by priority: exact ULB match first, then",
      "  the state-level fallback, then the national default.",
      "Join department for the CPGRAMS code and contact details.",
      "Render the draft submission text from a template + report fields.",
    ],
    output   : "{ department, channel, slaDays, cpgramsUrl, localApp, draftText }",
  },

  /* ---- DEDUPLICATION -------------------------------------------------- */
  checkDuplicates: {
    endpoint : "GET /reports/duplicates?lat=&lng=&categoryId=",
    logic    : [
      "Compute geohash7 for the point, take it plus its 8 neighbours.",
      "Filter report by geohash7 IN (...) AND category_id AND status open/escalated.",
      "HAVING ST_Distance_Sphere(...) <= category.dedupe_radius_m.",
      "Order by distance, cap at 5. This runs on every submission — keep it cheap.",
    ],
    output   : "{ count, items:[{ ref, title, distanceM, daysOpen, supportCount }] }",
  },

  /* ---- MEDIA PIPELINE (Boomi -> Drive) -------------------------------- */
  requestUpload: {
    endpoint : "POST /media/upload-intent",
    logic    : [
      "Validate mime type and byte size against the category limits.",
      "Create the Drive folder path /civic/{yyyy}/{mm}/{reportId}/ if absent.",
      "Return a resumable Drive upload URL + a pre-registered assetId.",
      "Insert media_asset with scan_status='pending', variant='original'.",
    ],
    output   : "{ uploadUrl, assetId, expiresInSec }",
  },
  confirmUpload: {
    endpoint : "POST /media/confirm",
    logic    : [
      "Read EXIF: capture time, GPS. Store on media_asset. Reject if absent",
      "  and the category requires geotagged evidence.",
      "SHA-256 the bytes -> media_asset.sha256. Match against existing rows;",
      "  a reused photo across reports is a fraud signal, flag it.",
      "Run face + licence-plate blur; strip EXIF; write the 'public' variant.",
      "Generate the 400px 'thumb' variant. Set scan_status='clean'.",
      "ASYNC IS FINE HERE — the UI can show a pending state.",
    ],
    output   : "{ assetId, status, variantsReady }",
  },

  /* ---- REPORT LIFECYCLE ----------------------------------------------- */
  createReport: {
    endpoint : "POST /reports",
    logic    : [
      "ONE TRANSACTION: insert report, insert media_link rows, insert the",
      "  genesis report_event (seq_no=1, prev_hash=NULL), enqueue notification.",
      "Generate public_ref server-side. Never trust a client-supplied ref.",
      "Compute sla_due_at from routing_rule.sla_days or category.default_sla_days.",
      "Re-run the duplicate check server-side; the client check is advisory only.",
      "Set visibility from category.is_public_default (healthcare/education = private).",
    ],
    output   : "the created report object",
  },
  supportReport: {
    endpoint : "POST /reports/{ref}/support",
    logic    : [
      "Insert into report_support (PK enforces one per user, so a repeat is a no-op).",
      "Increment report.support_count in the same transaction. No triggers.",
    ],
  },

  /* ---- AUDIT CHAIN ---------------------------------------------------- */
  appendEvent: {
    endpoint : "(internal — every status change goes through this)",
    logic    : [
      "SELECT the latest report_event for this report FOR UPDATE.",
      "seq_no = prev.seq_no + 1; prev_hash = prev.row_hash.",
      "row_hash = SHA256(prev_hash || canonical_json(this row)).",
      "APPEND ONLY. Never UPDATE or DELETE a report_event row.",
      "Publish the latest chain head daily so the ledger is externally auditable.",
    ],
  },

  /* ---- ESCALATION ----------------------------------------------------- */
  draftEscalation: {
    endpoint : "POST /escalations/draft",
    logic    : [
      "Insert escalation with tier, channel and department from routing_rule.",
      "Do NOT start the SLA clock yet — it starts when the citizen links a ref.",
    ],
  },
  linkExternalRef: {
    endpoint : "POST /escalations/{id}/link",
    logic    : [
      "Validate the reference format per channel (CPGRAMS vs Open311 differ).",
      "Set filed_at, compute sla_due_at, flip report.status to 'escalated'.",
      "Append a report_event. Schedule the SLA-breach job for sla_due_at.",
    ],
  },
  slaSweep: {
    endpoint : "(scheduled Boomi process — hourly)",
    logic    : [
      "Find escalations past sla_due_at with outcome='pending'.",
      "Mark sla_breached, append a report_event, notify the reporter,",
      "  and offer the next escalation tier in the app.",
    ],
  },

  /* ---- VERIFICATION (the accountability layer) ------------------------ */
  submitVerify: {
    endpoint : "POST /reports/{ref}/verify",
    logic    : [
      "GEO CHECK: photo EXIF GPS within ~50 m of report.location.",
      "TIME CHECK: EXIF capture time AFTER the authority's claimed-fix event.",
      "Both must pass or the verification is recorded with status='pending'.",
      "weight = f(user.trust_score, is_reporter). A third party outweighs the reporter.",
      "Recompute report.status once weighted verdicts cross the threshold.",
      "Append a report_event either way — a dispute is permanent record.",
    ],
  },
  recurrenceSweep: {
    endpoint : "(scheduled Boomi process — nightly)",
    logic    : [
      "For each new report, look for a verified_fixed report of the same",
      "  category within 100 m in the last category.recurrence_window_d days.",
      "If found: set status='recurring', link the cluster, increment recurrence_count.",
      "A recurring issue is a stronger signal than a new one — surface it.",
    ],
  },

  /* ---- MODERATION ------------------------------------------------------ */
  moderate: {
    endpoint : "(runs on create, before the report goes public)",
    logic    : [
      "Auto-classify: spam, PII in the description, graphic content, naming",
      "  an individual official (defamation risk), off-topic.",
      "Above threshold -> moderation_case, report.status='pending_moderation'.",
      "Below -> publish immediately. Most reports must not wait on a human.",
    ],
  },

  /* ---- ANALYTICS ------------------------------------------------------- */
  rollupStats: {
    endpoint : "(scheduled Boomi process — nightly)",
    logic    : [
      "Aggregate report + escalation + verification into stat_daily_area.",
      "dispute_rate = verified_broken / claimed_fixed. This is the headline metric.",
      "The public dashboard reads ONLY this table, never the report table.",
    ],
  },

  /* ---- DPDP ------------------------------------------------------------ */
  dataRequest: {
    endpoint : "POST /users/me/data-request",
    logic    : [
      "Export: assemble the user's rows into JSON, write to Drive, expiring link.",
      "Erasure: DELETE user_pii, NULL report.reporter_id, keep the civic reports.",
      "  The pothole is a public fact; the person behind it is not.",
      "Confirm erasure by OTP before executing. Log it in data_request.",
    ],
  },
};

/* ── the single network chokepoint ───────────────────────────────────── */
async function api(key, opts = {}) {
  const ep = ENDPOINTS[key];
  if (!ep) throw new Error("Unknown endpoint: " + key);

  if (API_CONFIG.useMock) return MOCK.handle(key, opts);

  let path = ep.path;
  Object.entries(opts.pathParams || {}).forEach(([k, v]) => {
    path = path.replace("{" + k + "}", encodeURIComponent(v));
  });

  const qs = new URLSearchParams(
    Object.entries(opts.params || {}).filter(([, v]) => v !== "" && v != null)
  ).toString();

  const headers = { ...API_CONFIG.headers, ...(opts.headers || {}) };
  if (ep.auth && API_CONFIG.authToken)
    headers["Authorization"] = "Bearer " + API_CONFIG.authToken;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), API_CONFIG.timeoutMs);

  try {
    const res = await fetch(API_CONFIG.baseUrl + path + (qs ? "?" + qs : ""), {
      method  : ep.method,
      headers,
      signal  : ctrl.signal,
      body    : ep.method === "GET" ? undefined : JSON.stringify(opts.body || {}),
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) throw new Error((data && data.message) || "Request failed (" + res.status + ")");
    return data;
  } finally {
    clearTimeout(timer);
  }
}
