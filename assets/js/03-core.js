/* =====================================================================
   03-core.js
   App state, helpers, shell nav, shared components, theme toggle, background animation, helplines.

   Classic scripts sharing one global scope. Load order is load-bearing:
   01 -> 02 -> 03 -> 04 -> 05. Do not reorder, and do not add defer.
   ===================================================================== */

/* ══════════════════════════════════════════════════════════════════════
   3. APP STATE  (auth session managed by Firebase onAuthStateChanged)
   ══════════════════════════════════════════════════════════════════════ */
const state = {
  user: null,
  draft: null,
  filters: { q:"", categoryId:"", status:"", state:"", sort:"newest" },
};

const STATUS_LABEL = {
  open:"Open", escalated:"Escalated", claimed_fixed:"Claimed fixed",
  verified_fixed:"Verified fixed", verified_broken:"Still broken",
  recurring:"Recurring", withdrawn:"Withdrawn",
};

/* ══════════════════════════════════════════════════════════════════════
   4. HELPERS
   ══════════════════════════════════════════════════════════════════════ */
const $  = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const nf = n => new Intl.NumberFormat("en-IN").format(n);

function toast(msg, ms = 2600) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), ms);
}
function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("en-IN", { day:"numeric", month:"short", year:"numeric" });
}
function ago(iso) {
  const d = Math.floor((Date.now() - new Date(iso)) / 864e5);
  return d === 0 ? "today" : d === 1 ? "yesterday" : d + " days ago";
}
function stampHtml(status) {
  return '<span class="stamp s-' + status + '">' + esc(STATUS_LABEL[status] || status) + "</span>";
}
function go(hash) { location.hash = hash; }
function requireAuth(next) {
  if (state.user) return true;
  toast("Sign in to continue");
  go("#/login?next=" + encodeURIComponent(next || location.hash));
  return false;
}

/* ══════════════════════════════════════════════════════════════════════
   4b. FIREBASE AUTHENTICATION & FIRESTORE USER PROFILES
   ----------------------------------------------------------------------
   Uses Firebase Auth (email/password, email verification, password reset,
   onAuthStateChanged persistence, signOut) and Firestore collection `users`
   (document ID = user.uid).
   ══════════════════════════════════════════════════════════════════════ */
const AUTH = (() => {
  let _auth = null;
  let _db = null;
  let _ready = false;
  let _authUnsub = null;
  let _authResolved = false;

  function isConfigured() {
    return Boolean(
      typeof FIREBASE_CONFIG === "object" &&
      FIREBASE_CONFIG &&
      FIREBASE_CONFIG.apiKey &&
      !FIREBASE_CONFIG.apiKey.startsWith("YOUR_") &&
      FIREBASE_CONFIG.projectId &&
      !FIREBASE_CONFIG.projectId.startsWith("YOUR_")
    );
  }

  function ensureInit() {
    if (!isConfigured()) {
      throw new Error("Firebase is not configured yet. Add your Firebase Web App credentials in assets/js/01-config.js.");
    }
    if (typeof window.firebase === "undefined" || !window.firebase.auth || !window.firebase.firestore) {
      throw new Error("Firebase SDK failed to load. Check your internet connection and reload.");
    }
    if (!_ready) {
      if (!window.firebase.apps.length) {
        window.firebase.initializeApp(FIREBASE_CONFIG);
      }
      _auth = window.firebase.auth();
      _db = window.firebase.firestore();
      try {
        _db.settings({ experimentalForceLongPolling: true, merge: true });
      } catch (_) {}
      _ready = true;
    }
    return { auth: _auth, db: _db };
  }

  function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
  }

  function initials(name) {
    const parts = String(name || "U").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "U";
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
  }

  function displayName(user) {
    return (user && (user.name || user.displayName)) || "Resident";
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));
  }

  function isValidMobile(mobile) {
    return /^\d{10}$/.test(String(mobile || "").replace(/\D/g, ""));
  }

  function isValidPincode(pin) {
    return /^\d{6}$/.test(String(pin || "").replace(/\D/g, ""));
  }

  function spinnerHtml(label) {
    return '<span class="spinner" aria-hidden="true"></span><span>' + esc(label || "Please wait…") + "</span>";
  }

  function clearLegacyLocalAuth() {
    try {
      localStorage.removeItem("citycare_users");
      localStorage.removeItem("citycare_current_user");
      localStorage.removeItem("citycare_last_user");
    } catch (_) {}
  }

  function friendlyError(err) {
    const code = (err && err.code) || "";
    switch (code) {
      case "auth/email-already-in-use":
        return "This email is already registered. Please sign in instead.";
      case "auth/invalid-email":
        return "Please enter a valid email address.";
      case "auth/weak-password":
        return "Password should be at least 6 characters.";
      case "auth/user-not-found":
      case "auth/wrong-password":
      case "auth/invalid-credential":
        return "Invalid email or password. Please check and try again.";
      case "auth/too-many-requests":
        return "Too many attempts. Please wait a moment and try again.";
      case "auth/network-request-failed":
        return "Network error. Check your internet connection and try again.";
      case "auth/operation-not-allowed":
        return "Email/Password sign-in is not enabled in Firebase Authentication.";
      case "permission-denied":
        return "Firestore permission denied. Check your Firestore security rules for the 'users' collection.";
      case "unavailable":
        return "Cloud Firestore is temporarily unavailable. Check your internet connection and verify Firestore Database is created.";
      case "not-found":
        return "Cloud Firestore database not found. Create the (default) Firestore Database in Firebase Console.";
      default:
        return (err && err.message) || "Something went wrong. Please try again.";
    }
  }

  function withTimeout(promise, ms) {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Request timed out.")), ms);
      }),
    ]).finally(() => clearTimeout(timer));
  }

  function baseProfile(fbUser) {
    return {
      uid: fbUser.uid,
      name: fbUser.displayName || "Resident",
      mobile: "",
      email: fbUser.email || "",
      address: "",
      pincode: "",
      createdAt: (fbUser.metadata && fbUser.metadata.creationTime) || new Date().toISOString(),
      emailVerified: Boolean(fbUser.emailVerified),
    };
  }

  async function loadProfileFromFirestore(fbUser) {
    const fallback = baseProfile(fbUser);
    try {
      const { db } = ensureInit();
      const snap = await withTimeout(db.collection("users").doc(fbUser.uid).get(), 8000);
      if (snap.exists) {
        const data = snap.data() || {};
        return {
          ...fallback,
          ...data,
          uid: fbUser.uid,
          name: data.name || fbUser.displayName || "Resident",
          email: data.email || fbUser.email || "",
          emailVerified: Boolean(fbUser.emailVerified),
        };
      }
      console.warn("No Firestore profile document found at users/" + fbUser.uid);
    } catch (err) {
      console.error("Firestore profile load error:", err);
    }
    return fallback;
  }

  function hydrateProfileInBackground(fbUser) {
    const uid = fbUser.uid;
    loadProfileFromFirestore(fbUser).then(profile => {
      if (!state.user || state.user.uid !== uid) return;
      state.user = {
        ...state.user,
        ...profile,
        name: profile.name && profile.name !== "Resident" ? profile.name : (state.user.name || profile.name),
        mobile: profile.mobile || state.user.mobile || "",
        address: profile.address || state.user.address || "",
        pincode: profile.pincode || state.user.pincode || "",
        emailVerified: Boolean(fbUser.emailVerified),
      };
      renderNav();
      const currentRoute = (location.hash || "#/").split("?")[0];
      if (currentRoute === "#/me") pageMe();
    });
    fbUser.getIdToken().then(token => {
      if (state.user && state.user.uid === uid) API_CONFIG.authToken = token;
    }).catch(() => {});
  }

  function initListener() {
    clearLegacyLocalAuth();
    if (!isConfigured()) return;
    let ctx;
    try {
      ctx = ensureInit();
    } catch (_) {
      return;
    }
    if (_authUnsub) return;

    _authUnsub = ctx.auth.onAuthStateChanged(fbUser => {
      _authResolved = true;
      if (fbUser) {
        // Set Auth user immediately so reloads & sign-in feel instant
        state.user = state.user && state.user.uid === fbUser.uid
          ? { ...baseProfile(fbUser), ...state.user, emailVerified: Boolean(fbUser.emailVerified) }
          : baseProfile(fbUser);
        API_CONFIG.authToken = "firebase-" + fbUser.uid;
        renderNav();
        const currentRoute = (location.hash || "#/").split("?")[0];
        if (currentRoute === "#/me") pageMe();
        // Fetch Firestore profile fields in the background (non-blocking)
        hydrateProfileInBackground(fbUser);
      } else {
        state.user = null;
        API_CONFIG.authToken = null;
        renderNav();
        const currentRoute = (location.hash || "#/").split("?")[0];
        if (currentRoute === "#/me") pageMe();
      }
    });
  }

  async function signUp({ name, mobile, email, address, pincode, password }) {
    const { auth, db } = ensureInit();
    const cleanName = String(name || "").trim();
    const cleanEmail = normalizeEmail(email);
    const cleanMobile = String(mobile || "").replace(/\D/g, "");
    const cleanAddress = String(address || "").trim();
    const cleanPincode = String(pincode || "").replace(/\D/g, "");

    const cred = await auth.createUserWithEmailAndPassword(cleanEmail, password);
    const fbUser = cred.user;

    const profile = {
      uid: fbUser.uid,
      name: cleanName,
      mobile: cleanMobile,
      email: fbUser.email || cleanEmail,
      address: cleanAddress,
      pincode: cleanPincode,
      createdAt: new Date().toISOString(),
    };

    // Immediately show the user as signed in
    state.user = { ...profile, emailVerified: Boolean(fbUser.emailVerified) };
    API_CONFIG.authToken = "firebase-" + fbUser.uid;
    renderNav();

    // Run displayName update, email verification, and Firestore save in parallel
    let verificationSent = false;
    let profileSaved = false;
    let profileError = null;
    const [, verifyRes, saveRes] = await Promise.allSettled([
      fbUser.updateProfile({ displayName: cleanName }),
      withTimeout(fbUser.sendEmailVerification(), 8000),
      withTimeout(db.collection("users").doc(fbUser.uid).set(profile, { merge: true }), 8000),
    ]);

    if (verifyRes.status === "fulfilled") verificationSent = true;
    else console.warn("Email verification send failed:", verifyRes.reason);

    if (saveRes.status === "fulfilled") {
      profileSaved = true;
    } else {
      profileError = friendlyError(saveRes.reason);
      console.error("Firestore profile save failed:", saveRes.reason);
    }

    fbUser.getIdToken().then(token => {
      if (state.user && state.user.uid === fbUser.uid) API_CONFIG.authToken = token;
    }).catch(() => {});

    return { user: state.user, verificationSent, profileSaved, profileError };
  }

  async function signIn(email, password) {
    const { auth } = ensureInit();
    const cred = await auth.signInWithEmailAndPassword(normalizeEmail(email), password);
    // Instant sign-in using Firebase Auth profile; enrich from Firestore in background
    const profile = baseProfile(cred.user);
    state.user = profile;
    API_CONFIG.authToken = "firebase-" + cred.user.uid;
    renderNav();
    hydrateProfileInBackground(cred.user);
    return profile;
  }

  async function resetPassword(email) {
    const { auth } = ensureInit();
    await auth.sendPasswordResetEmail(normalizeEmail(email));
  }

  async function resendVerificationEmail() {
    const { auth } = ensureInit();
    if (!auth.currentUser) throw new Error("No signed-in user.");
    await auth.currentUser.sendEmailVerification();
  }

  async function updateProfileDetails({ name, mobile, address, pincode }) {
    const { auth, db } = ensureInit();
    const fbUser = auth.currentUser;
    if (!fbUser) throw new Error("Please sign in again.");

    const cleanName = String(name || "").trim();
    const cleanMobile = String(mobile || "").replace(/\D/g, "");
    const cleanAddress = String(address || "").trim();
    const cleanPincode = String(pincode || "").replace(/\D/g, "");

    const payload = {
      uid: fbUser.uid,
      name: cleanName,
      mobile: cleanMobile,
      email: fbUser.email || (state.user && state.user.email) || "",
      address: cleanAddress,
      pincode: cleanPincode,
      createdAt: (state.user && state.user.createdAt) || (fbUser.metadata && fbUser.metadata.creationTime) || new Date().toISOString(),
    };

    try {
      await withTimeout(db.collection("users").doc(fbUser.uid).set(payload, { merge: true }), 8000);
    } catch (err) {
      console.error("Firestore profile save error:", err);
      const isTimeout = err && /timed out/i.test(err.message || "");
      throw new Error(
        isTimeout
          ? "Firestore request timed out. Confirm Cloud Firestore Database is created and Rules allow writing to users/" + fbUser.uid + "."
          : friendlyError(err)
      );
    }

    if (cleanName && fbUser.displayName !== cleanName) {
      try { await fbUser.updateProfile({ displayName: cleanName }); } catch (_) {}
    }

    state.user = { ...payload, emailVerified: Boolean(fbUser.emailVerified) };
    renderNav();
    return state.user;
  }

  async function refreshVerificationStatus() {
    const { auth } = ensureInit();
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    const verified = Boolean(auth.currentUser.emailVerified);
    if (state.user) state.user.emailVerified = verified;
    return verified;
  }

  async function logout(redirectHash) {
    try {
      if (isConfigured()) {
        const { auth } = ensureInit();
        await auth.signOut();
      }
    } catch (err) {
      console.warn("Sign out error:", err);
    }
    clearLegacyLocalAuth();
    state.user = null;
    API_CONFIG.authToken = null;
    closeNavUserMenu();
    renderNav();
    toast("Logged out");
    go(redirectHash || "#/login");
  }

  /* ---- password visibility eye icon helper ---- */
  function eyeSvg(isVisible) {
    return isVisible
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  }

  function wirePasswordToggle(btnEl, inputEl) {
    if (!btnEl || !inputEl) return;
    btnEl.innerHTML = eyeSvg(false);
    btnEl.setAttribute("aria-label", "Show password");
    btnEl.setAttribute("aria-pressed", "false");
    btnEl.onclick = () => {
      const show = inputEl.type === "password";
      inputEl.type = show ? "text" : "password";
      btnEl.innerHTML = eyeSvg(show);
      btnEl.setAttribute("aria-label", show ? "Hide password" : "Show password");
      btnEl.setAttribute("aria-pressed", show ? "true" : "false");
    };
  }

  addEventListener("keydown", e => {
    if (e.key === "Escape") closeNavUserMenu();
  });

  function isAuthResolved() {
    return !isConfigured() || _authResolved;
  }

  function getDb() {
    return ensureInit().db;
  }

  function getAuth() {
    return ensureInit().auth;
  }

  return {
    isConfigured, isAuthResolved, getDb, getAuth, initListener, normalizeEmail, initials, displayName,
    isValidEmail, isValidMobile, isValidPincode, spinnerHtml, friendlyError,
    signUp, signIn, resetPassword, resendVerificationEmail, refreshVerificationStatus,
    updateProfileDetails, logout, eyeSvg, wirePasswordToggle,
  };
})();

function closeNavUserMenu() {
  const menu = document.getElementById("navUserMenu");
  const btn = document.getElementById("navUserBtn");
  if (menu) menu.classList.remove("open");
  if (btn) btn.setAttribute("aria-expanded", "false");
}

document.addEventListener("click", e => {
  const wrap = document.querySelector(".nav-user-wrap");
  if (wrap && !wrap.contains(e.target)) closeNavUserMenu();
});

/* ══════════════════════════════════════════════════════════════════════
   5. SHELL — nav rendering
   ══════════════════════════════════════════════════════════════════════ */
const ICONS = {
  home:'<path d="M3 10.5 12 3l9 7.5V21H3z"/>',
  report:'<path d="M12 5v14M5 12h14"/>',
  dash:'<path d="M4 4h7v7H4zM13 4h7v4h-7zM13 12h7v8h-7zM4 15h7v5H4z"/>',
  me:'<circle cx="12" cy="8" r="3.5"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
};
function icon(k) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' + ICONS[k] + "</svg>";
}

function renderNav() {
  const route = (location.hash || "#/").split("?")[0];
  const on = h => (route === h || (h !== "#/" && route.startsWith(h)) ? "on" : "");

  const userNav = state.user
    ? '<div class="nav-user-wrap">' +
        '<button type="button" class="nav-user-btn" id="navUserBtn" aria-haspopup="true" aria-expanded="false">' +
          '<span class="avatar sm">' + esc(AUTH.initials(AUTH.displayName(state.user))) + "</span>" +
          '<span class="uname">' + esc(AUTH.displayName(state.user)) + "</span>" +
          '<span class="caret" aria-hidden="true">▾</span>' +
        "</button>" +
        '<div class="nav-user-menu" id="navUserMenu" role="menu">' +
          '<div class="nav-user-head">' +
            '<span class="avatar">' + esc(AUTH.initials(AUTH.displayName(state.user))) + "</span>" +
            '<div style="min-width:0">' +
              '<div class="nu-name">' + esc(AUTH.displayName(state.user)) + "</div>" +
              '<div class="nu-email">' + esc(state.user.email || "—") + "</div>" +
            "</div>" +
          "</div>" +
          '<div class="nav-user-details">' +
            '<div class="nud-row"><span class="nud-l">Mobile</span><span class="nud-v mono">' + esc(state.user.mobile || "—") + "</span></div>" +
            '<div class="nud-row"><span class="nud-l">Address</span><span class="nud-v">' + esc(state.user.address || "—") + "</span></div>" +
            '<div class="nud-row"><span class="nud-l">Pincode</span><span class="nud-v mono">' + esc(state.user.pincode || "—") + "</span></div>" +
          "</div>" +
          '<div class="nav-user-actions">' +
            '<a class="btn ghost sm" href="#/me" id="navProfileLink">Profile</a>' +
            '<button type="button" class="btn sm" id="navLogoutBtn" style="background:var(--oxide);color:var(--on-oxide)">Log out</button>' +
          "</div>" +
        "</div>" +
      "</div>"
    : '<a class="' + on("#/login") + '" href="#/login">Sign in</a>';

  $("#deskNav").innerHTML = [
    '<a class="' + on("#/") + '" href="#/">Home</a>',
    '<a class="' + on("#/dashboard") + '" href="#/dashboard">Public register</a>',
    '<a class="' + on("#/transparency") + '" href="#/transparency">Scorecards</a>',
    '<a class="' + on("#/emergency") + '" href="#/emergency" style="color:var(--oxide)">Emergency</a>',
    '<a class="' + on("#/about") + '" href="#/about">How it works</a>',
    userNav,
    '<a class="cta" href="#/report">File a report</a>',
  ].join("");

  const userBtn = document.getElementById("navUserBtn");
  const userMenu = document.getElementById("navUserMenu");
  if (userBtn && userMenu) {
    userBtn.onclick = e => {
      e.stopPropagation();
      const open = userMenu.classList.toggle("open");
      userBtn.setAttribute("aria-expanded", open ? "true" : "false");
    };
    const profLink = document.getElementById("navProfileLink");
    if (profLink) profLink.onclick = () => closeNavUserMenu();
    const outBtn = document.getElementById("navLogoutBtn");
    if (outBtn) outBtn.onclick = () => AUTH.logout("#/login");
  }

  $("#tabbar").innerHTML = [
    ['#/', "home", "Home"], ['#/report', "report", "Report"],
    ['#/dashboard', "dash", "Register"], [state.user ? "#/me" : "#/login", "me", state.user ? "You" : "Sign in"],
  ].map(([h, i, l]) => '<a class="' + on(h) + '" href="' + h + '">' + icon(i) + "<span>" + l + "</span></a>").join("");

  const b = $("#apiBadge");
  b.textContent = "DB: Firestore";
  b.className = "api-badge live";
}

/* ══════════════════════════════════════════════════════════════════════
   6. SHARED COMPONENTS
   ══════════════════════════════════════════════════════════════════════ */
function compressImageToDataUrl(file, maxWidth = 800, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const tryCompress = (wLimit, q) => {
          const scale = Math.min(1, wLimit / img.width);
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL("image/jpeg", q);
        };
        let dataUrl = tryCompress(maxWidth, quality);
        if (dataUrl.length > 220000) dataUrl = tryCompress(640, 0.58);
        if (dataUrl.length > 220000) dataUrl = tryCompress(480, 0.48);
        const bytes = Math.round((dataUrl.length * 3) / 4);
        resolve({ dataUrl, bytes });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function openPhotoModal(src, caption) {
  let el = document.getElementById("photoLightbox");
  if (!el) {
    el = document.createElement("div");
    el.id = "photoLightbox";
    el.style.cssText = "position:fixed;inset:0;z-index:120;background:rgba(7,12,10,.88);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;gap:12px;cursor:zoom-out";
    el.onclick = () => el.remove();
    document.body.appendChild(el);
  }
  el.innerHTML =
    '<img src="' + src + '" alt="' + esc(caption || "Report photo") + '" style="max-width:94vw;max-height:82vh;border-radius:10px;box-shadow:0 20px 50px rgba(0,0,0,.6);object-fit:contain">' +
    (caption ? '<div style="color:#E7EDE9;font-size:13px;text-align:center;max-width:80vw">' + esc(caption) + "</div>" : "") +
    '<button type="button" class="btn ghost sm" style="color:#E7EDE9;border-color:rgba(255,255,255,.3)">Close</button>';
}

function reportCard(r) {
  const hot = r.daysOpen > 21 && !["verified_fixed"].includes(r.status);
  return (
  '<a class="rcard" href="#/report/' + esc(r.ref) + '">' +
    '<div class="rphoto">' + reportImg(r, 152) +
      '<span class="rphoto-stamp">' + stampHtml(r.status) + "</span></div>" +
    '<div class="docket"><span>' + esc(r.ref) + "</span>" +
      '<span class="days-badge ' + (hot ? "hot" : "") + '">' +
        (r.status === "verified_fixed" ? "closed" : r.daysOpen + " days open") + "</span></div>" +
    '<div class="body">' +
      '<div style="margin-bottom:7px">' +
        '<span class="pill">' + r.categoryIcon + " " + esc(r.categoryName) + "</span></div>" +
      "<h3>" + esc(r.title) + "</h3>" +
      '<div style="font-size:13px;color:var(--muted)">' + esc(r.address || r.ulb || "—") + "</div>" +
      '<div class="meta" style="margin-top:8px">' +
        '<span>By <strong style="color:var(--ink-2)">' + esc(r.reporter || "Resident") + "</strong></span>" +
        "<span>" + r.mediaCount + (r.mediaCount === 1 ? " photo" : " photos") + "</span>" +
      "</div>" +
      '<div class="meta">' +
        "<span>▲ " + nf(r.supportCount) + " supporting</span>" +
        "<span>" + esc(r.ulb || "—") + "</span>" +
        "<span>" + ago(r.createdAt) + "</span>" +
      "</div></div></a>");
}

function loadingGrid(n = 6) {
  return '<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">' +
    Array.from({ length: n }).map(() => '<div class="skel" style="height:230px"></div>').join("") + "</div>";
}

function errorBox(msg, retryHash) {
  return '<div class="banner bad"><div><strong>Couldn\'t load this.</strong><br>' + esc(msg) +
    (retryHash ? ' <a href="' + retryHash + '" onclick="location.reload()">Try again</a>' : "") + "</div></div>";
}

/* ══════════════════════════════════════════════════════════════════════
   7a. THEME  (persisted to localStorage to survive page refresh)
   ══════════════════════════════════════════════════════════════════════ */
const THEME = (() => {
  const btn = document.getElementById("themeBtn");
  const meta = document.querySelector('meta[name="theme-color"]');
  const STORAGE_KEY = "cc-theme";

  // Resolve initial mode: saved preference → OS preference
  const saved = localStorage.getItem(STORAGE_KEY);
  let mode = saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

  function apply(m) {
    mode = m;
    document.documentElement.dataset.theme = m;
    btn.textContent = m === "dark" ? "☀" : "☾";
    btn.setAttribute("aria-label", m === "dark" ? "Switch to light theme" : "Switch to dark theme");
    if (meta) meta.setAttribute("content", m === "dark" ? "#0D1411" : "#EDF0EA");
    localStorage.setItem(STORAGE_KEY, m);  // persist across sessions
  }

  // Follow the OS only if the user has never manually chosen a theme.
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", e => {
    if (!localStorage.getItem(STORAGE_KEY)) apply(e.matches ? "dark" : "light");
  });

  btn.onclick = () => apply(mode === "dark" ? "light" : "dark");
  apply(mode);
  return { apply, get mode() { return mode; } };
})();

/* ---- header search ---- */
(function () {
  const box = document.getElementById("hSearch");
  const btn = document.getElementById("searchBtn");
  const submit = () => {
    const q = box.value.trim();
    state.filters.q = q;
    if ((location.hash || "").split("?")[0] !== "#/dashboard") go("#/dashboard");
    else loadResults();
  };
  box.addEventListener("keydown", e => { if (e.key === "Enter") submit(); });
  box.addEventListener("search", submit);          // fires on the native clear (×)
  btn.onclick = () => {
    go("#/dashboard");
    setTimeout(() => { const f = document.getElementById("fq"); if (f) f.focus(); }, 60);
  };
})();

/* ══════════════════════════════════════════════════════════════════════
   7b. AMBIENT BACKGROUND — a graticule with reports igniting on it
   ══════════════════════════════════════════════════════════════════════ */
const BGFX = (() => {
  const cv = document.getElementById("bgfx");
  const ctx = cv.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w = 0, h = 0, dpr = 1, nodes = [], raf = null, last = 0, drift = 0, running = false;

  const PALETTE_LIGHT = ["28,90,70", "200,125,20", "176,61,38", "11,142,104"];
  const PALETTE_DARK  = ["70,173,138", "221,162,79", "227,125,98", "47,199,155"];
  const isDark = () => document.documentElement.dataset.theme === "dark";
  const palette = () => (isDark() ? PALETTE_DARK : PALETTE_LIGHT);
  const gridRGB = () => (isDark() ? "110,200,170" : "28,90,70");
  const CELL = 66;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = cv.width  = Math.floor(innerWidth  * dpr);
    h = cv.height = Math.floor(innerHeight * dpr);
    cv.style.width = innerWidth + "px";
    cv.style.height = innerHeight + "px";
    if (reduced) { drawGrid(0); }
  }

  const cap = () => (innerWidth < 700 ? 8 : 17);

  function spawn() {
    nodes.push({
      x: Math.random() * w,
      y: Math.random() * h,
      born: performance.now(),
      life: 5200 + Math.random() * 4200,
      col: palette()[(Math.random() * 4) | 0],
      r: (2 + Math.random() * 1.6) * dpr,
      ringMax: (34 + Math.random() * 42) * dpr,
    });
  }

  function drawGrid(off) {
    ctx.clearRect(0, 0, w, h);
    const step = CELL * dpr;
    ctx.lineWidth = 1 * dpr;
    ctx.strokeStyle = "rgba(" + gridRGB() + "," + (isDark() ? ".045" : ".055") + ")";
    ctx.beginPath();
    for (let x = (off % step) - step; x < w + step; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = (off % step) - step; y < h + step; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
    // heavier line every 5th cell — like a degree graticule
    ctx.strokeStyle = "rgba(" + gridRGB() + "," + (isDark() ? ".075" : ".085") + ")";
    ctx.beginPath();
    const big = step * 5;
    for (let x = (off % big) - big; x < w + big; x += big) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = (off % big) - big; y < h + big; y += big) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
  }

  function frame(t) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (t - last < 30) return;            // ~33 fps is plenty for ambient
    last = t;

    drift += .09 * dpr;
    drawGrid(drift);

    if (nodes.length < cap() && Math.random() < .05) spawn();

    // links between nearby live reports — the clustering idea, visualised
    const linkDist = 165 * dpr;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const d = Math.hypot(dx, dy);
        if (d > linkDist) continue;
        const fade = (1 - d / linkDist) * .16 *
          Math.min(1, (t - a.born) / 900) * Math.min(1, (t - b.born) / 900);
        ctx.strokeStyle = "rgba(" + gridRGB() + "," + fade.toFixed(3) + ")";
        ctx.lineWidth = 1 * dpr;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }

    nodes = nodes.filter(n => {
      const age = t - n.born;
      if (age > n.life) return false;
      const p = age / n.life;
      const alpha = p < .12 ? p / .12 : p > .78 ? (1 - p) / .22 : 1;

      // expanding ring — a report landing on the register
      const rp = Math.min(1, age / 1600);
      if (rp < 1) {
        const ease = 1 - Math.pow(1 - rp, 3);
        ctx.strokeStyle = "rgba(" + n.col + "," + (0.30 * (1 - rp) * alpha).toFixed(3) + ")";
        ctx.lineWidth = 1.4 * dpr;
        ctx.beginPath(); ctx.arc(n.x, n.y, n.ringMax * ease, 0, 6.2832); ctx.stroke();
      }
      // the pin itself
      ctx.fillStyle = "rgba(" + n.col + "," + (0.42 * alpha).toFixed(3) + ")";
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 6.2832); ctx.fill();
      ctx.fillStyle = "rgba(" + n.col + "," + (0.10 * alpha).toFixed(3) + ")";
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r * 3.4, 0, 6.2832); ctx.fill();
      return true;
    });
  }

  function start() {
    if (reduced || running) return;
    running = true; last = 0;
    for (let i = 0; i < 5; i++) spawn();
    raf = requestAnimationFrame(frame);
  }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = null; }

  addEventListener("resize", () => { clearTimeout(cv._t); cv._t = setTimeout(resize, 160); });
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  resize(); start();
  return { start, stop };
})();

/* Scroll-reveal — call after any page render */
let _io = null;
function wireReveal() {
  if (_io) _io.disconnect();
  const els = document.querySelectorAll(".reveal");
  if (!els.length) return;
  _io = new IntersectionObserver((entries, obs) => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); obs.unobserve(e.target); } });
  }, { rootMargin: "0px 0px -8% 0px", threshold: .08 });
  els.forEach((el, i) => {
    el.style.setProperty("--d", Math.min(i * 55, 340) + "ms");
    _io.observe(el);
  });
}

/* Count-up for the hero figure */
function countUp(el, target, ms = 1500) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = nf(target); return; }
  const t0 = performance.now();
  const tick = t => {
    const p = Math.min(1, (t - t0) / ms);
    const e = 1 - Math.pow(1 - p, 4);
    el.textContent = nf(Math.round(target * e));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ══════════════════════════════════════════════════════════════════════
   7c. EMERGENCY HELPLINES
   National numbers. Some are state-operated and vary — noted inline.
   ══════════════════════════════════════════════════════════════════════ */
const HELPLINES = [
  { group:"Call first", note:"112 reaches police, fire and medical together. If you only remember one number, remember this one.", crit:true, items:[
    { n:"112",   name:"All emergencies (ERSS)",  d:"Police, fire and rescue, and health services on one line. Shares your GPS automatically." },
    { n:"100",   name:"Police",                  d:"Still active alongside 112." },
    { n:"101",   name:"Fire and rescue",         d:"Fire, explosion, building collapse, gas leak." },
    { n:"102",   name:"Ambulance",               d:"National Ambulance Service." },
    { n:"108",   name:"Emergency response",      d:"Ambulance and disaster response in most states." },
  ]},
  { group:"People at risk", items:[
    { n:"1091",  name:"Women in distress",       d:"Harassment, threat, immediate danger." },
    { n:"181",   name:"Women's helpline",        d:"Domestic abuse and violence, including counselling and shelter." },
    { n:"1098",  name:"Childline",               d:"Any child in distress, danger or need of care. 24/7." },
    { n:"14567", name:"Elderline",               d:"Senior citizens needing help, including abuse or neglect." },
  ]},
  { group:"Health", items:[
    { n:"104",   name:"Medical helpline",        d:"Health advice and information." },
    { n:"14416", name:"Tele-MANAS",              d:"Free 24/7 mental health support from the Ministry of Health, in 20 languages. Also 1800-891-4416." },
    { n:"1066",  name:"Poison information",      d:"AIIMS national poison centre. Also 1800-116-117." },
    { n:"1933",  name:"Narcotics (MANAS)",       d:"Substance use — help, and reporting." },
  ]},
  { group:"Hazards and hazard-adjacent", items:[
    { n:"1906",  name:"LPG leak",                d:"Cooking gas leak or cylinder emergency." },
    { n:"1073",  name:"Road accident",           d:"Accident response on highways and city roads." },
    { n:"1077",  name:"District disaster control",d:"Flood, fire, building collapse — your district control room." },
    { n:"1070",  name:"State relief commissioner",d:"Natural calamities at state level." },
    { n:"1930",  name:"Cyber crime",             d:"Online fraud. Call within the golden hour to freeze a transfer." },
  ]},
  { group:"Not urgent, still useful", items:[
    { n:"1915",  name:"National consumer helpline", d:"Complaints against a business or service provider." },
    { n:"139",   name:"Railway helpline",        d:"Security, medical and general assistance on trains." },
    { n:"1363",  name:"Tourist helpline",        d:"Multilingual, for visitors." },
    { n:"1097",  name:"AIDS helpline",           d:"Information and counselling." },
  ]},
];

function callRow(it, crit) {
  return '<a class="callrow ' + (crit ? "crit" : "") + '" href="tel:' + it.n + '">' +
    '<span class="callnum">' + it.n + "</span>" +
    '<span style="min-width:0"><span class="callname">' + esc(it.name) + "</span>" +
    '<span class="calldesc">' + esc(it.d) + "</span></span>" +
    '<span class="callgo">›</span></a>';
}

function helplineGroups(limitFirst) {
  const groups = limitFirst ? HELPLINES.slice(0, 2) : HELPLINES;
  return groups.map(g =>
    '<div class="egroup"><span class="eyebrow">' + esc(g.group) + "</span>" +
    (g.note ? '<p style="font-size:12.5px;color:var(--muted);margin:0 0 10px">' + esc(g.note) + "</p>" : "") +
    g.items.map(it => callRow(it, g.crit)).join("") + "</div>").join("");
}

/* ---- the sheet, reachable from every page ---- */
const SOS = (() => {
  const fab = document.getElementById("sosFab");
  const scrim = document.getElementById("sosScrim");
  const sheet = document.getElementById("sosSheet");
  let lastFocus = null;

  function open() {
    lastFocus = document.activeElement;
    sheet.innerHTML =
      '<div class="sheet-head"><div>' +
        '<div class="eyebrow"><span class="pulse-dot"></span>Emergency helplines</div>' +
        '<div style="font-family:var(--f-display);font-weight:700;font-size:19px;margin-top:5px">' +
          "Tap a number to call</div></div>" +
        '<button class="btn quiet sm" id="sosClose" aria-label="Close">✕</button></div>' +
      '<div class="sheet-body">' +
        '<div class="banner bad" style="margin-bottom:14px"><div>These call your phone\'s dialler directly. ' +
          "Nagrik Register does not contact anyone on your behalf.</div></div>" +
        helplineGroups(true) +
        '<div class="row" style="padding-bottom:14px">' +
          '<button class="btn ghost sm" id="sosCoords">Copy my location</button>' +
          '<a class="btn quiet sm" href="#/emergency" id="sosAll">See all helplines</a></div>' +
      "</div>";

    scrim.classList.add("open"); sheet.classList.add("open");
    sheet.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    document.getElementById("sosClose").focus();
    document.getElementById("sosClose").onclick = close;
    document.getElementById("sosAll").onclick = close;
    document.getElementById("sosCoords").onclick = copyCoords;
  }

  function close() {
    scrim.classList.remove("open"); sheet.classList.remove("open");
    sheet.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  }

  function copyCoords() {
    const btn = document.getElementById("sosCoords");
    if (!navigator.geolocation) return toast("This device can't share a location");
    btn.textContent = "Locating…"; btn.disabled = true;
    navigator.geolocation.getCurrentPosition(p => {
      const s = p.coords.latitude.toFixed(6) + ", " + p.coords.longitude.toFixed(6);
      navigator.clipboard.writeText(s).catch(() => {});
      btn.textContent = s; btn.disabled = false;
      toast("Location copied — read it out to the operator");
    }, () => { btn.textContent = "Copy my location"; btn.disabled = false; toast("Location blocked in your browser"); },
    { enableHighAccuracy:true, timeout:10000 });
  }

  fab.onclick = open;
  scrim.onclick = close;
  addEventListener("keydown", e => { if (e.key === "Escape" && sheet.classList.contains("open")) close(); });
  return { open, close };
})();
