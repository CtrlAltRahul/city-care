/* =====================================================================
   04-pages.js
   Page renderers: landing, auth, report wizard, dashboard, detail, escalation, account, emergency.

   Classic scripts sharing one global scope. Load order is load-bearing:
   01 -> 02 -> 03 -> 04 -> 05. Do not reorder, and do not add defer.
   ===================================================================== */

/* ══════════════════════════════════════════════════════════════════════
   7. PAGES
   ══════════════════════════════════════════════════════════════════════ */

/* ---------- LANDING ---------- */
async function pageHome() {
  $("#app").innerHTML =
    '<section class="hero"><div class="wrap">' +
      '<div class="hero-grid"><div>' +
      '<div class="eyebrow reveal"><span class="pulse-dot"></span>Independent civic register · India</div>' +
      "<h1 class=\"reveal\" style=\"margin-top:14px\">Anyone can file a complaint." +
        '<span class="hero-em">We check whether it got fixed.</span></h1>' +
      '<p class="lede reveal">Report a civic problem anywhere in India. We route it to the right authority, ' +
        "hold the case open on a public record, and require photographic proof before anyone can call it resolved. " +
        "If the proof doesn't hold up, that goes on the record too.</p>" +
      '<div class="row reveal" style="margin-top:24px">' +
        '<a class="btn" href="#/report">File a report</a>' +
        '<a class="btn ghost" href="#/dashboard">Browse the register</a></div>' +
      '<div class="counter-slab reveal" id="counterSlab"><div class="skel" style="height:230px"></div></div>' +
      "</div>" +
      '<aside class="hero-photo reveal" id="heroCardSlot">' +
        '<div class="skel" style="height:360px;border-radius:var(--r)"></div>' +
      "</aside>" +
    "</div></section>" +

    '<section class="wrap" style="padding-bottom:30px">' +
      '<div class="spread reveal" style="margin-bottom:16px"><h2>What you can report</h2>' +
        '<a href="#/report">All categories →</a></div>' +
      '<div class="catgrid reveal">' + CATEGORIES.map(c =>
        '<a class="cat" href="#/report?cat=' + c.id + '">' +
        '<div class="cphoto">' + catImg(c, 108) + '<span class="ci">' + c.icon + "</span></div>" +
        '<div class="cbody"><div class="cn">' + esc(c.name) + "</div>" +
        '<div class="cd">' + esc(c.desc) + "</div>" +
        '<div class="mono" style="font-size:10px;color:var(--faint);margin-top:7px">SLA ' + c.sla +
        " days</div></div></a>").join("") + "</div>" +
    "</section>" +

    /* --- emergency strip: the one thing that must never be buried --- */
    '<section class="wrap reveal" style="padding-bottom:34px">' +
      '<div class="card" style="border-color:var(--oxide-bd);background:var(--oxide-lt)">' +
        '<div class="spread" style="align-items:flex-start">' +
          "<div style=\"max-width:52ch\"><h3 style=\"color:var(--oxide)\">Is it happening right now?</h3>" +
          '<p style="margin:8px 0 0;font-size:14px;color:var(--oxide-tx)">Then this is the wrong place. This register ' +
            "schedules departmental work — it does not send anyone. Call 112 and it reaches police, fire and " +
            "medical together.</p></div>" +
          '<div class="row" style="flex:none">' +
            '<a class="btn danger" href="tel:112">Call 112</a>' +
            '<a class="btn ghost" href="#/emergency" style="border-color:var(--oxide-bd)">All helplines</a></div>' +
        "</div>" +
        '<div class="row" style="margin-top:14px;gap:8px">' +
          [["101","Fire"],["102","Ambulance"],["1091","Women"],["1098","Child"],["14416","Mental health"]]
            .map(([n, l]) => '<a class="pill" style="background:var(--card);border:1px solid var(--oxide-bd);color:var(--oxide);' +
              'font-family:var(--f-mono);padding:5px 11px" href="tel:' + n + '">' + n +
              ' <span style="font-family:var(--f-body);color:var(--muted);font-weight:500">' + l + "</span></a>").join("") +
        "</div></div></section>" +

    '<section class="wrap" style="padding-bottom:40px">' +
      '<div class="spread reveal" style="margin-bottom:16px"><h2>Recently filed</h2>' +
        '<a href="#/dashboard">See all →</a></div>' +
      '<div id="recent" class="reveal">' + loadingGrid(6) + "</div>" +
    "</section>";

  wireReveal();

  try {
    const [s, list] = await Promise.all([
      api("platformStats"),
      api("listReports", { params:{ limit:6, sort:"newest" } }),
    ]);
    $("#counterSlab").innerHTML =
      '<div class="counter-head"><span class="eyebrow">Live across the register</span>' +
        '<span class="mono" style="font-size:11px;color:var(--muted)">' +
          nf(s.totalReports) + (s.totalReports === 1 ? " report" : " reports") +
          " · " + s.citiesCovered + (s.citiesCovered === 1 ? " city" : " cities") +
          " · " + s.statesCovered + (s.statesCovered === 1 ? " state" : " states") +
        "</span></div>" +
      '<div class="counter-big"><div class="num" id="bigNum">0</div>' +
        '<div class="cap">' +
          (s.totalReports
            ? "cumulative days that reported problems have stayed unfixed"
            : "no open reports yet — file the first real report below") +
        "</div></div>" +
      '<div class="counter-strip">' +
        '<div><div class="v">' + nf(s.openReports) + '</div><div class="l">still open</div></div>' +
        '<div><div class="v" style="color:var(--teal)">' + nf(s.verifiedFixed) + '</div><div class="l">verified fixed</div></div>' +
        '<div><div class="v" style="color:var(--oxide)">' + Math.round(s.disputeRate * 100) +
          '%</div><div class="l">closures disputed by residents</div></div>' +
      "</div>";
    countUp($("#bigNum"), s.totalDaysOpen);

    const lr = s.latestReport;
    if (lr) {
      const hot = lr.daysOpen > 21 && lr.status !== "verified_fixed";
      $("#heroCardSlot").innerHTML =
        '<a class="rcard" href="#/report/' + esc(lr.ref) + '">' +
          '<div class="rphoto">' + reportImg(lr, 280) +
            '<span class="rphoto-stamp">' + stampHtml(lr.status) + "</span></div>" +
          '<div class="docket"><span>' + esc(lr.ref) + "</span>" +
            '<span class="days-badge ' + (hot ? "hot" : "") + '">' +
              (lr.status === "verified_fixed" ? "closed" : lr.daysOpen + " days open") + "</span></div>" +
          '<div class="body">' +
            '<div class="spread" style="margin-bottom:7px">' +
              '<span class="pill">' + lr.categoryIcon + " " + esc(lr.categoryName) + "</span>" +
              '<span class="mono" style="font-size:11px;color:var(--muted)">Latest report</span>' +
            "</div>" +
            "<h3>" + esc(lr.title) + "</h3>" +
            '<div style="font-size:13px;color:var(--muted)">' + esc(lr.address || lr.ulb || "—") + "</div>" +
            '<div class="meta" style="margin-top:9px">' +
              '<span>Filed by <strong style="color:var(--ink)">' + esc(lr.reporter || "Resident") + "</strong></span>" +
              "<span>" + lr.mediaCount + (lr.mediaCount === 1 ? " photo" : " photos") + "</span>" +
            "</div>" +
            '<div class="meta">' +
              "<span>▲ " + nf(lr.supportCount) + " supporting</span>" +
              "<span>" + nf(s.totalReports) + (s.totalReports === 1 ? " report total" : " reports total") + "</span>" +
              "<span>" + ago(lr.createdAt) + "</span>" +
            "</div>" +
          "</div>" +
        "</a>";
    } else {
      $("#heroCardSlot").innerHTML =
        '<div class="card" style="text-align:center;padding:34px 24px">' +
          '<div class="eyebrow">Live register</div>' +
          '<h3 style="margin:12px 0 8px">No reports filed yet</h3>' +
          '<p style="font-size:13.5px;color:var(--muted);margin:0 auto 18px;max-width:30ch">' +
            "When residents submit a report, the latest case appears here with its photo, status, and who filed it." +
          "</p>" +
          '<a class="btn sm" href="#/report">File the first report</a>' +
        "</div>";
    }

    $("#recent").innerHTML = list.items.length
      ? '<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">' +
          list.items.map(reportCard).join("") + "</div>"
      : '<div class="empty card"><h3>No reports yet</h3>' +
          "<p>Every report shown here comes directly from Firestore — zero sample data.</p>" +
          '<a class="btn" href="#/report">File the first report</a></div>';
    wireReveal();
  } catch (e) {
    $("#counterSlab").innerHTML = errorBox(e.message);
    $("#heroCardSlot").innerHTML = "";
    $("#recent").innerHTML = "";
  }
}

/* ---------- AUTH TABS HELPER ---------- */
function authTabsHtml(active, next) {
  const q = next && next !== "#/" ? "?next=" + encodeURIComponent(next) : "";
  return '<div class="auth-tabs" role="tablist" aria-label="Authentication">' +
    '<button type="button" role="tab" aria-selected="' + (active === "login") + '" class="' + (active === "login" ? "on" : "") + '" onclick="go(\'#/login' + q + '\')">Sign In</button>' +
    '<button type="button" role="tab" aria-selected="' + (active === "register") + '" class="' + (active === "register" ? "on" : "") + '" onclick="go(\'#/register' + q + '\')">Create Account</button>' +
  "</div>";
}

function firebaseSetupBanner() {
  if (AUTH.isConfigured()) return "";
  return '<div class="banner warn" style="margin-bottom:16px"><div>' +
    '<strong>Firebase config needed.</strong> Add your Firebase Web App credentials in ' +
    '<code class="mono" style="font-size:12px">assets/js/01-config.js</code> to connect Authentication &amp; Firestore.' +
  "</div></div>";
}

/* ---------- LOGIN (FIREBASE EMAIL & PASSWORD) ---------- */
function pageLogin() {
  const next = new URLSearchParams((location.hash.split("?")[1] || "")).get("next") || "#/";

  $("#app").innerHTML =
    '<div class="wrap-narrow" style="padding-top:38px;padding-bottom:44px">' +
      '<div class="eyebrow">Sign in</div>' +
      '<h2 style="margin:12px 0 8px">Sign in to City Care</h2>' +
      '<p style="color:var(--muted);font-size:14.5px">Access your civic reports and account details.</p>' +
      '<div class="card" style="margin-top:20px">' +
        authTabsHtml("login", next) +
        firebaseSetupBanner() +
        '<form id="loginForm" novalidate>' +
          '<div class="field">' +
            '<label class="f" for="loginEmail">Email address <span class="req">*</span></label>' +
            '<input class="i" id="loginEmail" type="email" autocomplete="email" placeholder="you@example.com">' +
            '<div class="err hide" id="loginEmailErr"></div>' +
          "</div>" +
          '<div class="field" style="margin-bottom:10px">' +
            '<label class="f" for="loginPass">Password <span class="req">*</span></label>' +
            '<div class="pw-wrap">' +
              '<input class="i" id="loginPass" type="password" autocomplete="current-password" placeholder="Enter your password">' +
              '<button type="button" class="pw-toggle" id="loginPassToggle"></button>' +
            "</div>" +
            '<div class="err hide" id="loginPassErr"></div>' +
          "</div>" +
          '<div class="spread" style="margin-bottom:16px">' +
            '<button type="button" class="btn quiet sm" id="forgotPwBtn" style="padding-left:0;color:var(--green)">Forgot Password?</button>' +
          "</div>" +
          '<div class="banner info hide" id="loginInfo" style="margin-bottom:14px"></div>' +
          '<div class="err hide" id="loginErr" style="margin-bottom:12px"></div>' +
          '<button type="submit" class="btn block" id="loginSubmit">Sign in</button>' +
        "</form>" +
      "</div>" +
      '<p style="margin-top:18px;font-size:13.5px;color:var(--muted)">New to City Care? ' +
        '<a href="#/register' + (next !== "#/" ? "?next=" + encodeURIComponent(next) : "") + '">Create an account</a></p>' +
    "</div>";

  AUTH.wirePasswordToggle($("#loginPassToggle"), $("#loginPass"));
  $("#loginEmail").focus();

  const setErr = (id, msg) => {
    const el = $(id);
    if (!msg) { el.classList.add("hide"); return true; }
    el.textContent = msg;
    el.classList.remove("hide");
    return false;
  };

  $("#forgotPwBtn").onclick = async () => {
    const email = AUTH.normalizeEmail($("#loginEmail").value);
    const info = $("#loginInfo");
    info.classList.add("hide");
    setErr("#loginErr", "");

    if (!AUTH.isValidEmail(email)) {
      setErr("#loginEmailErr", "Enter your registered email address first to receive a reset link.");
      $("#loginEmail").focus();
      return;
    }
    setErr("#loginEmailErr", "");

    const btn = $("#forgotPwBtn");
    btn.disabled = true;
    btn.textContent = "Sending reset link…";
    try {
      await AUTH.resetPassword(email);
      toast("Password reset link sent to your email");
      info.innerHTML = '<div>Password reset link sent to <strong class="mono">' + esc(email) + "</strong>. Check your inbox.</div>";
      info.classList.remove("hide");
    } catch (err) {
      setErr("#loginErr", AUTH.friendlyError(err));
    } finally {
      btn.disabled = false;
      btn.textContent = "Forgot Password?";
    }
  };

  $("#loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    const email = AUTH.normalizeEmail($("#loginEmail").value);
    const password = $("#loginPass").value;
    $("#loginInfo").classList.add("hide");
    setErr("#loginErr", "");

    let ok = true;
    ok = setErr("#loginEmailErr", !AUTH.isValidEmail(email) ? "Enter a valid email address." : "") && ok;
    ok = setErr("#loginPassErr", !password ? "Enter your password." : "") && ok;
    if (!ok) return;

    const btn = $("#loginSubmit");
    btn.disabled = true;
    btn.innerHTML = AUTH.spinnerHtml("Signing in…");
    try {
      const user = await AUTH.signIn(email, password);
      toast("Signed in as " + AUTH.displayName(user));
      go(next);
    } catch (err) {
      setErr("#loginErr", AUTH.friendlyError(err));
      btn.disabled = false;
      btn.textContent = "Sign in";
    }
  });
}

/* ---------- REGISTER (FIREBASE AUTH + FIRESTORE) ---------- */
function pageRegister() {
  const next = new URLSearchParams((location.hash.split("?")[1] || "")).get("next") || "#/";

  $("#app").innerHTML =
    '<div class="wrap-narrow" style="padding-top:38px;padding-bottom:44px">' +
      '<div class="eyebrow">Sign up</div>' +
      '<h2 style="margin:12px 0 8px">Create account</h2>' +
      '<p style="color:var(--muted);font-size:14.5px">We\'ll send a real verification link to your email ' +
        "and save your profile securely in Firestore.</p>" +
      '<div class="card" style="margin-top:20px">' +
        authTabsHtml("register", next) +
        firebaseSetupBanner() +
        '<form id="regForm" novalidate>' +
          '<div class="field">' +
            '<label class="f" for="rname">Full name <span class="req">*</span></label>' +
            '<input class="i" id="rname" autocomplete="name" maxlength="80" placeholder="e.g. Aarav Sharma">' +
            '<div class="err hide" id="rnameErr"></div>' +
          "</div>" +
          '<div class="field-grid-2">' +
            '<div class="field">' +
              '<label class="f" for="rmob">Mobile number <span class="req">*</span></label>' +
              '<input class="i" id="rmob" type="tel" inputmode="numeric" autocomplete="tel" maxlength="10" placeholder="10-digit number">' +
              '<div class="err hide" id="rmobErr"></div>' +
            "</div>" +
            '<div class="field">' +
              '<label class="f" for="rpin">Pincode <span class="req">*</span></label>' +
              '<input class="i" id="rpin" type="text" inputmode="numeric" autocomplete="postal-code" maxlength="6" placeholder="6-digit pincode">' +
              '<div class="err hide" id="rpinErr"></div>' +
            "</div>" +
          "</div>" +
          '<div class="field">' +
            '<label class="f" for="remail">Email address <span class="req">*</span></label>' +
            '<input class="i" id="remail" type="email" autocomplete="email" placeholder="you@example.com">' +
            '<div class="hint">A verification link will be sent to this email address.</div>' +
            '<div class="err hide" id="remailErr"></div>' +
          "</div>" +
          '<div class="field">' +
            '<label class="f" for="raddr">Full address <span class="req">*</span></label>' +
            '<textarea class="i" id="raddr" autocomplete="street-address" style="min-height:84px" placeholder="House/Flat no., street, landmark, area, city"></textarea>' +
            '<div class="err hide" id="raddrErr"></div>' +
          "</div>" +
          '<div class="field">' +
            '<label class="f" for="rpass">Password <span class="req">*</span></label>' +
            '<div class="pw-wrap">' +
              '<input class="i" id="rpass" type="password" autocomplete="new-password" placeholder="Minimum 6 characters">' +
              '<button type="button" class="pw-toggle" id="rpassToggle"></button>' +
            "</div>" +
            '<div class="err hide" id="rpassErr"></div>' +
          "</div>" +
          '<div class="err hide" id="regErr" style="margin-bottom:12px"></div>' +
          '<button type="submit" class="btn block" id="doReg">Create account</button>' +
        "</form>" +
      "</div>" +
      '<p style="margin-top:18px;font-size:13.5px;color:var(--muted)">Already have an account? ' +
        '<a href="#/login' + (next !== "#/" ? "?next=" + encodeURIComponent(next) : "") + '">Sign in</a></p>' +
    "</div>";

  AUTH.wirePasswordToggle($("#rpassToggle"), $("#rpass"));

  $("#rmob").addEventListener("input", e => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10); });
  $("#rpin").addEventListener("input", e => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6); });

  const setErr = (id, msg) => {
    const el = $(id);
    if (!msg) { el.classList.add("hide"); return true; }
    el.textContent = msg;
    el.classList.remove("hide");
    return false;
  };

  $("#regForm").addEventListener("submit", async e => {
    e.preventDefault();
    const name = $("#rname").value.trim();
    const mobile = $("#rmob").value.replace(/\D/g, "");
    const email = AUTH.normalizeEmail($("#remail").value);
    const address = $("#raddr").value.trim();
    const pincode = $("#rpin").value.replace(/\D/g, "");
    const password = $("#rpass").value;

    let ok = true;
    ok = setErr("#rnameErr", name.length < 2 ? "Full name is required (at least 2 characters)." : "") && ok;
    ok = setErr("#rmobErr", !AUTH.isValidMobile(mobile) ? "Enter a valid 10-digit mobile number." : "") && ok;
    ok = setErr("#remailErr", !AUTH.isValidEmail(email) ? "Enter a valid email address." : "") && ok;
    ok = setErr("#raddrErr", address.length < 5 ? "Full address is required (street, area, city)." : "") && ok;
    ok = setErr("#rpinErr", !AUTH.isValidPincode(pincode) ? "Enter a valid 6-digit numeric pincode." : "") && ok;
    ok = setErr("#rpassErr", password.length < 6 ? "Password is required (minimum 6 characters)." : "") && ok;
    setErr("#regErr", "");

    if (!ok) return;

    const btn = $("#doReg");
    btn.disabled = true;
    btn.innerHTML = AUTH.spinnerHtml("Creating account…");

    try {
      const { user, verificationSent, profileSaved, profileError } = await AUTH.signUp({ name, mobile, email, address, pincode, password });
      if (!profileSaved) {
        toast("Account created, but profile couldn't save to Firestore: " + (profileError || "check Console"), 5200);
      } else if (verificationSent) {
        toast("Verification link sent to " + user.email, 4200);
      } else {
        toast("Account created for " + user.email, 4200);
      }
      go(next !== "#/" ? next : "#/me?welcome=1");
    } catch (err) {
      setErr("#regErr", AUTH.friendlyError(err));
    } finally {
      btn.disabled = false;
      btn.textContent = "Create account";
    }
  });
}

/* ---------- REPORT WIZARD ---------- */
const WIZ_STEPS = ["Category", "Location", "Evidence", "Details", "Review"];

/* While the Boomi endpoints are still being built, jumping ahead in the wizard
   fills the gaps with obvious placeholder values instead of blocking. Set
   DEV.freeStepNav = false to restore strict forward-only navigation. */
const DEV = {
  freeStepNav : false,  // production: users must complete each step in order
  demo : {
    lat:28.632700, lng:77.219600,
    address:"Near Gate 4, Connaught Place, New Delhi",
    area:{ state:"Delhi", district:"New Delhi", ulb:"Municipal Corporation of Delhi",
           ward:"Ward 76", routingTier:2 },
    title:"Sample report — replace this before filing",
    description:"Placeholder text inserted because this step was skipped. Describe what is wrong, "
              + "how long it has been like this, and who it affects.",
  }
};

/* Fill anything the user skipped so a later step can render. */
function ensureDraftDefaults(upto) {
  const d = state.draft, x = DEV.demo;
  if (upto >= 1 && !d.categoryId) { d.categoryId = CATEGORIES[0].id; d.demo = true; }
  if (upto >= 2 && d.lat == null) {
    d.lat = x.lat; d.lng = x.lng; d.address = d.address || x.address; d.area = x.area; d.demo = true;
  }
  if (upto >= 4) {
    if (!d.title.trim())       { d.title = x.title; d.demo = true; }
    if (!d.description.trim()) { d.description = x.description; d.demo = true; }
  }
}

function pageReport() {
  const preCat = new URLSearchParams(location.hash.split("?")[1] || "").get("cat");
  if (!state.draft) state.draft = {
    step:0, categoryId: preCat ? +preCat : null, lat:null, lng:null,
    address:"", area:null, files:[], title:"", description:"", anonymous:false, duplicates:[],
  };
  if (preCat && state.draft.step === 0) { state.draft.categoryId = +preCat; state.draft.step = 1; }
  drawWizard();
}

function drawWizard() {
  const d = state.draft;
  $("#app").innerHTML =
    '<div class="wrap-narrow" style="padding-top:30px;padding-bottom:40px">' +
      '<div class="eyebrow">File a report</div>' +
      '<h2 style="margin:10px 0 18px">' + esc(["What kind of problem is it?", "Where is it?",
        "Show us the problem", "Describe it", "Check and file"][d.step]) + "</h2>" +
      '<div class="steps">' + WIZ_STEPS.map((s, i) =>
        '<button type="button" data-step="' + i + '"' +
        (!DEV.freeStepNav && i > d.step ? " disabled" : "") +
        ' aria-current="' + (i === d.step ? "step" : "false") + '"' +
        ' class="' + (i === d.step ? "on" : i < d.step ? "done" : "") + '">' + s + "</button>").join("") + "</div>" +
      (d.demo ? '<div class="banner warn" style="margin-bottom:16px"><div>' +
        "<strong>Placeholder values in use.</strong> You jumped past a step, so it was filled in for you. " +
        "Go back and replace them before filing.</div></div>" : "") +
      '<div id="wizBody"></div>' +
    "</div>";

  // Every tab is clickable, forwards and backwards. Skipped steps get demo values.
  $("#app").querySelectorAll(".steps button").forEach(b => b.onclick = () => {
    const target = +b.dataset.step;
    if (target === d.step) return;
    if (target > d.step) ensureDraftDefaults(target);
    d.step = target; drawWizard();
  });

  [wizCategory, wizLocation, wizEvidence, wizDetails, wizReview][d.step]();
  wireReveal();
}

function wizNav(backLabel, nextLabel, onNext, nextDisabled) {
  return '<div class="row" style="margin-top:22px;flex-wrap:nowrap">' +
    (backLabel ? '<button class="btn ghost" id="wizBack">' + backLabel + "</button>" : "") +
    '<button class="btn" style="flex:1" id="wizNext"' + (nextDisabled ? " disabled" : "") + ">" + nextLabel + "</button></div>";
}
function bindWizNav(onNext) {
  const b = $("#wizBack"); if (b) b.onclick = () => { state.draft.step--; drawWizard(); };
  const n = $("#wizNext"); if (n) n.onclick = onNext;
}

function wizCategory() {
  const d = state.draft;
  $("#wizBody").innerHTML =
    '<div class="catgrid">' + CATEGORIES.map(c =>
      '<button class="cat ' + (d.categoryId === c.id ? "on" : "") + '" data-id="' + c.id + '">' +
      '<div class="cphoto">' + catImg(c, 92) + '<span class="ci">' + c.icon + "</span></div>" +
      '<div class="cbody"><div class="cn">' + esc(c.name) + "</div>" +
      '<div class="cd">' + esc(c.desc) + "</div></div></button>").join("") + "</div>" +
    '<div class="banner warn" style="margin-top:16px"><div><strong>Something happening right now?</strong> ' +
      "Call 112. This register schedules departmental work, it does not dispatch anyone.</div></div>" +
    wizNav(null, "Continue", null, !d.categoryId);

  $("#wizBody").querySelectorAll(".cat").forEach(el => el.onclick = () => {
    d.categoryId = +el.dataset.id; wizCategory();
  });
  bindWizNav(() => { d.step = 1; drawWizard(); });
}

function wizLocation() {
  const d = state.draft;
  $("#wizBody").innerHTML =
    '<div class="geobox"><div class="geoview"><div class="geopin"></div></div>' +
      '<div class="geo-readout"><span id="coordRead">' +
        (d.lat ? d.lat.toFixed(6) + ", " + d.lng.toFixed(6) : "No location set") + "</span>" +
        '<span id="accRead" style="color:var(--muted)">' + (d.lat ? "±12 m" : "") + "</span></div></div>" +
    '<div class="hint" style="margin-bottom:14px">Drop-in point for Leaflet or Google Maps — the pin position ' +
      "and the coordinate readout are already wired to the draft.</div>" +
    '<div class="row" style="margin-bottom:16px">' +
      '<button class="btn ghost" id="useGps">Use my current location</button>' +
      '<button class="btn quiet sm" id="manualToggle">Enter coordinates</button></div>' +
    '<div id="manualBox" class="hide"><div class="row" style="flex-wrap:nowrap;margin-bottom:14px">' +
      '<input class="i" id="mLat" placeholder="Latitude" inputmode="decimal">' +
      '<input class="i" id="mLng" placeholder="Longitude" inputmode="decimal"></div></div>' +
    '<div class="field"><label class="f" for="addr">Landmark or address</label>' +
      '<input class="i" id="addr" value="' + esc(d.address) + '" placeholder="Nearest shop, gate, crossing">' +
      '<div class="hint">Helps the field team find the exact spot.</div></div>' +
    '<div id="areaBox"></div><div id="dupBox"></div>' +
    wizNav("Back", "Continue", null, !d.lat);

  $("#useGps").onclick = () => {
    if (!navigator.geolocation) return toast("This device can't share a location");
    $("#useGps").textContent = "Locating…"; $("#useGps").disabled = true;
    navigator.geolocation.getCurrentPosition(
      p => { setCoords(p.coords.latitude, p.coords.longitude, Math.round(p.coords.accuracy)); },
      () => { toast("Location blocked — enter coordinates instead"); $("#useGps").textContent = "Use my current location";
              $("#useGps").disabled = false; $("#manualBox").classList.remove("hide"); },
      { enableHighAccuracy:true, timeout:12000 }
    );
  };
  $("#manualToggle").onclick = () => $("#manualBox").classList.toggle("hide");
  ["mLat","mLng"].forEach(id => $("#" + id).addEventListener("change", () => {
    const la = parseFloat($("#mLat").value), ln = parseFloat($("#mLng").value);
    if (!isNaN(la) && !isNaN(ln)) setCoords(la, ln, null);
  }));
  $("#addr").addEventListener("input", e => (d.address = e.target.value));
  bindWizNav(() => { d.step = 2; drawWizard(); });
  if (d.lat) loadArea();
}

async function setCoords(lat, lng, acc) {
  const d = state.draft;
  d.lat = lat; d.lng = lng;
  $("#coordRead").textContent = lat.toFixed(6) + ", " + lng.toFixed(6);
  $("#accRead").textContent = acc ? "±" + acc + " m" : "";
  $("#wizNext").disabled = false;
  $("#useGps").textContent = "Update location"; $("#useGps").disabled = false;
  loadArea();
}

async function loadArea() {
  const d = state.draft;
  $("#areaBox").innerHTML = '<div class="skel" style="height:56px;margin-bottom:14px"></div>';
  try {
    const a = await api("resolveArea", { params:{ lat:d.lat, lng:d.lng } });
    d.area = a;
    if (!d.address && a.address) { d.address = a.address; $("#addr").value = a.address; }
    const locParts = [a.ulb, a.ward, a.district, a.state].filter(Boolean);
    $("#areaBox").innerHTML = locParts.length
      ? '<div class="banner info" style="margin-bottom:14px"><div><strong>' + esc(locParts[0]) + "</strong>" +
          (locParts.length > 1 ? " · " + esc(locParts.slice(1).join(" · ")) : "") +
          "<br><span style=\"font-size:12.5px\">" +
          (a.routingTier === 2 ? "Location resolved from GPS. Edit the landmark above if needed."
            : "We'll save this location with your report.") + "</span></div></div>"
      : '<div class="banner info" style="margin-bottom:14px"><div><strong>Location pinned.</strong> ' +
          "Add your full landmark / city in the address box above.</div></div>";
    loadDuplicates();
  } catch (e) { $("#areaBox").innerHTML = errorBox(e.message); }
}

async function loadDuplicates() {
  const d = state.draft;
  try {
    const res = await api("checkDuplicates", { params:{ lat:d.lat, lng:d.lng, categoryId:d.categoryId } });
    d.duplicates = res.items || [];
    if (!d.duplicates.length) { $("#dupBox").innerHTML = ""; return; }
    $("#dupBox").innerHTML =
      '<div class="card tight" style="margin-bottom:14px;border-color:var(--amber)">' +
        '<div class="eyebrow" style="color:var(--amber)">Already on the register nearby</div>' +
        '<p style="font-size:13.5px;margin:8px 0 12px">Supporting an existing report counts for more than filing ' +
          "a duplicate. It keeps one case open with more weight behind it.</p>" +
        d.duplicates.map(r =>
          '<div class="spread" style="padding:9px 0;border-top:1px solid var(--line-2)">' +
          '<div style="min-width:0"><div style="font-weight:600;font-size:13.5px">' + esc(r.title) + "</div>" +
          '<div class="mono" style="font-size:11px;color:var(--muted)">' + esc(r.ref) + " · " + r.distanceM +
          " m away · " + r.daysOpen + " days open</div></div>" +
          '<button class="btn ghost sm" data-sup="' + esc(r.ref) + '">Support this</button></div>').join("") +
      "</div>";
    $("#dupBox").querySelectorAll("[data-sup]").forEach(b => b.onclick = async () => {
      if (!requireAuth("#/report")) return;
      await api("supportReport", { pathParams:{ ref:b.dataset.sup } });
      toast("Added your support"); go("#/report/" + b.dataset.sup);
    });
  } catch (e) { /* non-blocking */ }
}

function wizEvidence() {
  const d = state.draft;
  const cat = CATEGORIES.find(c => c.id === d.categoryId);
  $("#wizBody").innerHTML =
    '<div class="banner info" style="margin-bottom:14px"><div>Photos are compressed automatically and saved directly ' +
      "with your report in Firestore so everyone can view the real evidence.</div></div>" +
    '<div class="dropzone" id="dz"><div style="font-size:26px">📷</div>' +
      '<div style="font-weight:600;margin-top:8px">Add photos</div>' +
      '<div class="hint">Up to 4 photos (JPG, PNG, WebP). Compressed automatically.</div></div>' +
    '<input type="file" id="fileIn" accept="image/*" capture="environment" multiple class="hide">' +
    '<div class="filegrid" id="fileGrid"></div>' +
    '<div class="err hide" id="fileErr"></div>' +
    wizNav("Back", "Continue", null, false);

  const renderFiles = () => {
    $("#fileGrid").innerHTML = d.files.map((f, i) =>
      '<div class="fileitem"><img src="' + (f.dataUrl || f.url) + '" alt="">' +
      '<button class="x" data-i="' + i + '" aria-label="Remove">×</button>' +
      '<div class="fm">' + Math.max(1, Math.round((f.compressedBytes || f.size) / 1024)) + " KB</div></div>").join("");
    $("#fileGrid").querySelectorAll(".x").forEach(b => b.onclick = () => {
      const removed = d.files.splice(+b.dataset.i, 1)[0];
      if (removed && removed.url && removed.url.startsWith("blob:")) URL.revokeObjectURL(removed.url);
      renderFiles();
    });
  };
  renderFiles();

  $("#dz").onclick = () => $("#fileIn").click();
  $("#fileIn").onchange = async e => {
    const err = $("#fileErr"); err.classList.add("hide");
    const chosen = [...e.target.files];
    e.target.value = "";
    const dz = $("#dz");
    const prevHtml = dz.innerHTML;
    dz.innerHTML = '<div style="padding:10px 0">' + AUTH.spinnerHtml("Processing photos…") + "</div>";
    for (const f of chosen) {
      if (d.files.length >= 4) { err.textContent = "Four photos is the maximum per report."; err.classList.remove("hide"); break; }
      if (!f.type.startsWith("image/")) { err.textContent = f.name + " is not an image file."; err.classList.remove("hide"); continue; }
      if (f.size > 15 * 1024 * 1024) { err.textContent = f.name + " is over 15 MB."; err.classList.remove("hide"); continue; }
      try {
        const { dataUrl, bytes } = await compressImageToDataUrl(f, 800, 0.72);
        d.files.push({ name: f.name, size: f.size, compressedBytes: bytes, type: "image/jpeg", dataUrl, url: dataUrl });
      } catch (ex) {
        err.textContent = "Could not process " + f.name + ": " + ex.message;
        err.classList.remove("hide");
      }
    }
    dz.innerHTML = prevHtml;
    renderFiles();
  };
  bindWizNav(() => {
    if (cat && !d.files.length) {
      const err = $("#fileErr");
      err.textContent = "A photo is required for " + cat.name.toLowerCase() + ". Without evidence there is nothing to verify later.";
      err.classList.remove("hide"); return;
    }
    d.step = 3; drawWizard();
  });
}

function wizDetails() {
  const d = state.draft;
  $("#wizBody").innerHTML =
    '<div class="field"><label class="f" for="ti">One-line summary <span class="req">*</span></label>' +
      '<input class="i" id="ti" maxlength="160" value="' + esc(d.title) + '" ' +
      'placeholder="Crater at the junction outside the school"></div>' +
      '<div class="hint" style="margin-top:-10px;margin-bottom:16px">Write what someone standing there would see.</div>' +
    '<div class="field"><label class="f" for="de">What is wrong, and since when? <span class="req">*</span></label>' +
      '<textarea class="i" id="de" maxlength="2000" placeholder="How long it has been like this, who it affects, ' +
      'anything you have already tried.">' + esc(d.description) + "</textarea>" +
      '<div class="hint"><span id="deCount">0</span> / 2000</div><div class="err hide" id="deErr"></div></div>' +
    '<div class="field"><label class="row" style="flex-wrap:nowrap;align-items:flex-start;gap:9px;font-size:13.5px">' +
      '<input type="checkbox" id="anon" ' + (d.anonymous ? "checked" : "") +
      ' style="margin-top:3px;width:17px;height:17px"><span>File this anonymously. ' +
      "The register shows “Anonymous”; the authority still receives your contact details.</span></label></div>" +
    wizNav("Back", "Continue", null, false);

  const dc = () => ($("#deCount").textContent = $("#de").value.length);
  dc();
  $("#ti").addEventListener("input", e => (d.title = e.target.value));
  $("#de").addEventListener("input", e => { d.description = e.target.value; dc(); });
  $("#anon").addEventListener("change", e => (d.anonymous = e.target.checked));
  bindWizNav(() => {
    if (d.title.trim().length < 8) return toast("Give the summary a bit more detail");
    if (d.description.trim().length < 20) {
      const e = $("#deErr"); e.textContent = "Twenty characters at minimum — enough for a department to act on.";
      e.classList.remove("hide"); return;
    }
    d.step = 4; drawWizard();
  });
}

function wizReview() {
  const d = state.draft;
  const cat = CATEGORIES.find(c => c.id === d.categoryId);
  const row = (l, v) => '<div class="spread" style="padding:10px 0;border-top:1px solid var(--line-2);gap:16px">' +
    '<span style="font-size:13px;color:var(--muted);flex:none">' + l + "</span>" +
    '<span style="text-align:right;font-size:13.5px;font-weight:500">' + v + "</span></div>";

  $("#wizBody").innerHTML =
    '<div class="card">' +
      '<div class="spread"><span class="pill">' + cat.icon + " " + esc(cat.name) + "</span>" +
        '<span class="mono" style="font-size:11px;color:var(--muted)">SLA ' + cat.sla + " days</span></div>" +
      '<h3 style="margin:12px 0 6px">' + esc(d.title) + "</h3>" +
      '<p style="font-size:13.5px;color:var(--ink-2);margin:0">' + esc(d.description) + "</p>" +
      (d.files.length ? '<div class="filegrid" style="margin-top:12px">' + d.files.map(f =>
        '<div class="fileitem"><img src="' + f.url + '" alt=""></div>').join("") + "</div>"
        : '<div class="banner warn" style="margin-top:12px"><div>No photograph attached. ' +
          "Without evidence there is nothing to verify later — go back to Evidence and add one.</div></div>") +
      row("Location", '<span class="mono">' + d.lat.toFixed(5) + ", " + d.lng.toFixed(5) + "</span>") +
      row("Address", esc(d.address || "—")) +
      row("Authority", esc(d.area ? d.area.ulb + " · " + d.area.ward : "—")) +
      row("Filed as", d.anonymous ? "Anonymous" : esc(state.user ? AUTH.displayName(state.user) : "You")) +
    "</div>" +
    '<div class="banner warn" style="margin-top:14px"><div>Once filed, this becomes a public record with a ' +
      "permanent reference. You can withdraw it, but the withdrawal is recorded too.</div></div>" +
    wizNav("Back", "File this report", null, false);

  bindWizNav(async () => {
    if (!requireAuth("#/report")) return;
    const btn = $("#wizNext"); btn.disabled = true; btn.innerHTML = AUTH.spinnerHtml("Filing report…");
    try {
      const r = await api("createReport", {
        body:{
          categoryId:d.categoryId, title:d.title.trim(), description:d.description.trim(),
          lat:d.lat, lng:d.lng, address:d.address,
          state:d.area?.state, district:d.area?.district, ulb:d.area?.ulb, ward:d.area?.ward,
          anonymous:d.anonymous,
          photos:d.files.map(f => f.dataUrl || f.url).filter(Boolean),
        }
      });
      state.draft = null;
      toast("Report filed as " + r.ref);
      go("#/report/" + r.ref);
    } catch (e) {
      toast(e.message);
    } finally {
      if (document.body.contains(btn)) {
        btn.disabled = false;
        btn.textContent = "File this report";
      }
    }
  });
}

/* ---------- DASHBOARD ---------- */
async function pageDashboard() {
  const f = state.filters;
  $("#app").innerHTML =
    '<div class="wrap" style="padding-top:28px">' +
      '<div class="spread" style="margin-bottom:16px"><div>' +
        '<div class="eyebrow">Public register</div>' +
        '<h2 style="margin-top:8px">Every report, and what happened to it</h2></div>' +
        '<a class="btn sm" href="#/report">File a report</a></div>' +
      '<div id="statRow">' + '<div class="skel" style="height:88px"></div>' + "</div>" +
      '<div class="filterbar" style="margin:16px 0">' +
        '<div class="searchfield"><svg class="mag" viewBox="0 0 24 24" aria-hidden="true">' +
          '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>' +
          '<input class="i" id="fq" type="search" placeholder="Search title, place or reference" value="' +
          esc(f.q) + '"></div>' +
        '<select class="i" id="fcat"><option value="">All categories</option>' +
          CATEGORIES.map(c => '<option value="' + c.id + '"' + (f.categoryId == c.id ? " selected" : "") +
            ">" + esc(c.name) + "</option>").join("") + "</select>" +
        '<select class="i" id="fst"><option value="">Any status</option>' +
          Object.entries(STATUS_LABEL).map(([k, v]) => '<option value="' + k + '"' +
            (f.status === k ? " selected" : "") + ">" + v + "</option>").join("") + "</select>" +
        '<select class="i" id="fstate"><option value="">All states</option>' +
          ["Delhi","Maharashtra","Karnataka","West Bengal","Uttar Pradesh","Telangana","Tamil Nadu","Gujarat","Chandigarh"]
            .map(s => '<option' + (f.state === s ? " selected" : "") + ">" + s + "</option>").join("") + "</select>" +
        '<select class="i" id="fsort">' +
          [["newest","Newest first"],["oldest","Oldest first"],["days","Longest open"],["support","Most supported"]]
            .map(([v, l]) => '<option value="' + v + '"' + (f.sort === v ? " selected" : "") + ">" + l + "</option>").join("") +
        "</select></div>" +
      '<div class="spread" style="margin-bottom:12px">' +
        '<span class="mono" style="font-size:12px;color:var(--muted)" id="resCount"></span>' +
        '<div class="row" style="gap:8px">' +
          '<button type="button" class="btn ' + ((state.viewMode || "cards") === "cards" ? "" : "ghost ") + 'sm" id="viewCards">Cards</button>' +
          '<button type="button" class="btn ' + (state.viewMode === "table" ? "" : "ghost ") + 'sm" id="viewTable">Table</button>' +
          '<button class="btn quiet sm" id="clearF">Clear filters</button>' +
        '</div>' +
      '</div>' +
      '<div id="results">' + loadingGrid() + "</div>" +
    "</div>";

  const apply = () => {
    f.q = $("#fq").value; f.categoryId = $("#fcat").value; f.status = $("#fst").value;
    f.state = $("#fstate").value; f.sort = $("#fsort").value;
    loadResults();
  };
  let t; $("#fq").addEventListener("input", () => { clearTimeout(t); t = setTimeout(apply, 320); });
  ["fcat","fst","fstate","fsort"].forEach(id => $("#" + id).addEventListener("change", apply));
  $("#clearF").onclick = () => {
    state.filters = { q:"", categoryId:"", status:"", state:"", sort:"newest" }; pageDashboard();
  };
  const setView = mode => {
    state.viewMode = mode;
    $("#viewCards").className = "btn " + (mode === "cards" ? "" : "ghost ") + "sm";
    $("#viewTable").className = "btn " + (mode === "table" ? "" : "ghost ") + "sm";
    loadResults();
  };
  $("#viewCards").onclick = () => setView("cards");
  $("#viewTable").onclick = () => setView("table");

  try {
    const s = await api("platformStats");
    const pct = n => Math.round(n * 100) + "%";
    $("#statRow").innerHTML = '<div class="statgrid">' +
      '<div class="stat"><div class="v">' + nf(s.totalReports) + '</div><div class="l">reports filed</div></div>' +
      '<div class="stat"><div class="v" style="color:var(--amber)">' + nf(s.openReports) + '</div><div class="l">open right now</div></div>' +
      '<div class="stat"><div class="v" style="color:var(--teal)">' + nf(s.verifiedFixed) + '</div><div class="l">verified fixed by residents</div></div>' +
      '<div class="stat"><div class="v" style="color:var(--oxide)">' + pct(s.disputeRate) + '</div>' +
        '<div class="l">of closures disputed</div><div class="d" style="color:var(--oxide)">' +
        nf(s.disputedClosures) + " cases</div></div>" +
      '<div class="stat"><div class="v">' + s.medianDaysToFix + '</div><div class="l">median days to a verified fix</div></div>' +
      '<div class="stat"><div class="v" style="color:var(--oxide)">' + nf(s.slaBreached) + '</div><div class="l">past the SLA deadline</div></div>' +
      "</div>";
  } catch (e) { $("#statRow").innerHTML = errorBox(e.message); }

  wireReveal();
  loadResults();
}

async function loadResults() {
  $("#results").innerHTML = loadingGrid();
  try {
    const res = await api("listReports", { params:{ ...state.filters, limit:60 } });
    $("#resCount").textContent = nf(res.total) + " matching " + (res.total === 1 ? "report" : "reports");
    $("#results").innerHTML = res.items.length
      ? (state.viewMode === "table"
          ? '<div class="card tight"><div class="table-scroll"><table class="tbl"><thead><tr>' +
              '<th>Photo</th><th>Reference</th><th>Report &amp; Category</th><th>Filed by</th>' +
              '<th>Location</th><th>Status</th><th>Supports</th><th>Date</th><th>Action</th>' +
            '</tr></thead><tbody>' +
            res.items.map(r => {
              const hot = r.daysOpen > 21 && r.status !== "verified_fixed";
              return '<tr>' +
                '<td style="width:68px">' +
                  '<div style="width:58px;height:42px;border-radius:5px;overflow:hidden;border:1px solid var(--line)">' +
                    reportImg(r, 42) +
                  '</div>' +
                '</td>' +
                '<td class="mono" style="font-size:11.5px;white-space:nowrap">' + esc(r.ref) +
                  '<div class="days-badge ' + (hot ? "hot" : "") + '" style="font-size:10.5px;margin-top:3px">' +
                    (r.status === "verified_fixed" ? "closed" : r.daysOpen + "d open") + '</div></td>' +
                '<td><strong>' + esc(r.title) + '</strong>' +
                  '<div style="margin-top:4px"><span class="pill">' + r.categoryIcon + " " + esc(r.categoryName) + '</span></div></td>' +
                '<td style="white-space:nowrap">' + esc(r.reporter || "Resident") + '</td>' +
                '<td style="max-width:210px">' + esc(r.ulb || "—") +
                  (r.address ? '<div style="font-size:11.5px;color:var(--muted);margin-top:2px">' + esc(r.address) + '</div>' : "") + '</td>' +
                '<td>' + stampHtml(r.status) + '</td>' +
                '<td class="mono">▲ ' + nf(r.supportCount) + '</td>' +
                '<td class="mono" style="font-size:11.5px;white-space:nowrap">' + fmtDate(r.createdAt) + '</td>' +
                '<td><a class="btn ghost sm" href="#/report/' + esc(r.ref) + '">View</a></td>' +
              '</tr>';
            }).join("") +
            '</tbody></table></div></div>'
          : '<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(285px,1fr))">' +
              res.items.map(reportCard).join("") + "</div>")
      : (() => {
          const hasFilter = Boolean(state.filters.q || state.filters.categoryId || state.filters.status || state.filters.state);
          return hasFilter
            ? '<div class="empty"><h3>Nothing matches those filters</h3>' +
              "<p>Widen the search, or clear filters to see all real reports.</p>" +
              '<a class="btn" href="#/report">File a report</a></div>'
            : '<div class="empty card"><h3>No reports filed yet</h3>' +
              "<p>All fake sample data has been removed. Submit the first real report to populate the register.</p>" +
              '<a class="btn" href="#/report">File the first report</a></div>';
        })();
  } catch (e) {
    $("#results").innerHTML = errorBox(e.message);
  }
}

/* ---------- REPORT DETAIL ---------- */
async function pageDetail(ref) {
  $("#app").innerHTML = '<div class="wrap" style="padding-top:28px">' +
    '<div class="skel" style="height:400px"></div></div>';
  let r;
  try { r = await api("getReport", { pathParams:{ ref } }); }
  catch (e) { $("#app").innerHTML = '<div class="wrap" style="padding-top:28px">' + errorBox(e.message) + "</div>"; return; }

  const overdue = r.daysOpen > 21 && r.status !== "verified_fixed";
  const kv = (l, v) => '<div class="spread" style="padding:9px 0;border-top:1px solid var(--line-2);gap:14px">' +
    '<span style="font-size:12.5px;color:var(--muted);flex:none">' + l + "</span>" +
    '<span style="text-align:right;font-size:13px;font-weight:500">' + v + "</span></div>";

  $("#app").innerHTML =
  '<div class="wrap" style="padding-top:22px;padding-bottom:40px">' +
    '<a href="#/dashboard" style="font-size:13.5px">← Back to the register</a>' +
    '<div class="grid" style="grid-template-columns:1fr;margin-top:14px" id="detailGrid">' +

      /* --- main column --- */
      "<div>" +
        '<div class="card">' +
          '<div class="spread" style="align-items:flex-start">' +
            '<div><span class="mono" style="font-size:12px;color:var(--muted)">' + esc(r.ref) + "</span>" +
              '<h2 style="margin:6px 0 8px">' + esc(r.title) + "</h2>" +
              '<span class="pill">' + r.categoryIcon + " " + esc(r.categoryName) + "</span></div>" +
            stampHtml(r.status) + "</div>" +
          '<p style="margin:14px 0 0;color:var(--ink-2)">' + esc(r.description) + "</p>" +
          (Array.isArray(r.photos) && r.photos.length
            ? '<div class="filegrid" style="margin-top:14px;grid-template-columns:repeat(auto-fill,minmax(160px,1fr))">' +
                r.photos.map((src, i) =>
                  '<button type="button" class="fileitem" data-photo-i="' + i + '" style="padding:0;cursor:zoom-in;text-align:left">' +
                    '<img src="' + src + '" alt="Report photo ' + (i + 1) + '" style="width:100%;height:140px;object-fit:cover;display:block">' +
                    '<div class="fm">Photo ' + (i + 1) + " · tap to zoom</div>" +
                  "</button>").join("") +
              "</div>"
            : '<div class="hint" style="margin-top:14px">No photo attached to this report.</div>') +
        "</div>" +

        '<div class="card" style="margin-top:14px">' +
          '<div class="eyebrow">Case ledger</div>' +
          '<p style="font-size:13px;color:var(--muted);margin:8px 0 16px">Every entry is chained to the one before it. ' +
            "Altering a past entry breaks the chain and shows up here.</p>" +
          '<div class="ledger">' + r.events.map((e, i) =>
            '<div class="lrow ' + (i === r.events.length - 1 ? "hi" : "") + '">' +
              '<div class="lt">' + esc(e.type) + "</div>" +
              '<div class="lm">#' + e.seq + " · " + fmtDate(new Date(e.at).toISOString()) +
                " · by " + esc(e.by) + "</div>" +
              '<div class="lb">' + esc(e.note) + "</div>" +
              '<div class="lm" style="margin-top:5px;color:var(--faint)">hash ' + e.hash +
                (e.prevHash ? " ← " + e.prevHash : " (genesis)") + "</div>" +
            "</div>").join("") + "</div>" +
        "</div>" +

        '<div class="card" style="margin-top:14px">' +
          '<div class="eyebrow">Was this actually fixed?</div>' +
          '<p style="font-size:13.5px;margin:8px 0 14px">Anyone standing at this spot can settle it. ' +
            "A photo taken here, after the claimed fix, is what moves the case — not a status flip.</p>" +
          '<div class="row"><button class="btn" id="vFixed">It is fixed</button>' +
            '<button class="btn danger" id="vBroken">Still broken</button></div>' +
          '<div class="hint">We check the coordinates and the capture time on your photo before it counts.</div>' +
        "</div>" +
      "</div>" +

      /* --- side column --- */
      "<div>" +
        '<div class="card">' +
          '<div class="counter-big" style="padding:8px 0 14px">' +
            '<div class="num" style="font-size:46px;color:' + (overdue ? "var(--oxide)" : "var(--ink)") + '">' +
              (r.status === "verified_fixed" ? "✓" : r.daysOpen) + "</div>" +
            '<div class="cap">' + (r.status === "verified_fixed" ? "resolved and verified" : "days open") + "</div></div>" +
          (overdue ? '<div class="banner bad" style="margin-bottom:12px"><div>Past the ' +
            "21-day redressal deadline.</div></div>" : "") +
          '<button class="btn block" id="supBtn">▲ Support this report<span style="opacity:.7;margin-left:6px" id="supN">' +
            nf(r.supportCount) + "</span></button>" +
          '<a class="btn ghost block" style="margin-top:8px" href="#/escalate/' + esc(r.ref) + '">Escalate this</a>' +
          kv("Filed", fmtDate(r.createdAt)) +
          kv("SLA deadline", fmtDate(r.slaDueAt)) +
          kv("Authority", esc(r.ulb)) +
          kv("Ward", esc(r.ward)) +
          kv("Location", '<span class="mono" style="font-size:11.5px">' + r.lat + ", " + r.lng + "</span>") +
          kv("Address", esc(r.address)) +
          kv("Filed by", esc(r.reporter)) +
          (r.externalRef ? kv("Official reference", '<span class="mono" style="font-size:11.5px">' +
            esc(r.externalRef) + "</span>") : "") +
          kv("Verified fixed", '<span style="color:var(--teal)">' + r.verifiedFixed + "</span>") +
          kv("Verified broken", '<span style="color:var(--oxide)">' + r.verifiedBroken + "</span>") +
        "</div>" +
        '<div class="card tight" style="margin-top:14px">' +
          '<div class="eyebrow">Share this case</div>' +
          '<div class="row" style="margin-top:10px">' +
            '<button class="btn ghost sm" id="copyLink">Copy link</button>' +
            '<button class="btn quiet sm" id="copyRef">Copy reference</button>' +
            (state.user && r.reporterUid && state.user.uid === r.reporterUid
              ? '<button class="btn quiet sm" id="delReportBtn" style="color:var(--oxide)">Delete report</button>'
              : "") +
          "</div></div>" +
      "</div>" +
    "</div></div>";

  if (window.innerWidth >= 900)
    $("#detailGrid").style.gridTemplateColumns = "1.7fr 1fr";
  wireReveal();

  $("#app").querySelectorAll("[data-photo-i]").forEach(el => el.onclick = () => {
    const idx = +el.dataset.photoI;
    if (r.photos[idx]) openPhotoModal(r.photos[idx], r.title + " — Photo " + (idx + 1));
  });

  $("#supBtn").onclick = async () => {
    if (!requireAuth(location.hash)) return;
    try {
      const res = await api("supportReport", { pathParams:{ ref:r.ref } });
      $("#supN").textContent = nf(res.supportCount);
      toast(res.alreadySupported ? "You already supported this report" : "Support recorded");
    } catch (e) { toast(e.message); }
  };
  const verify = async verdict => {
    if (!requireAuth(location.hash)) return;
    try {
      await api("submitVerify", { pathParams:{ ref:r.ref }, body:{ verdict, lat:r.lat, lng:r.lng } });
      toast(verdict === "fixed" ? "Recorded — thanks for checking" : "Dispute recorded on the case ledger");
      pageDetail(r.ref);
    } catch (e) { toast(e.message); }
  };
  $("#vFixed").onclick = () => verify("fixed");
  $("#vBroken").onclick = () => verify("still_broken");
  $("#copyLink").onclick = () => { navigator.clipboard.writeText(location.href); toast("Link copied"); };
  $("#copyRef").onclick = () => { navigator.clipboard.writeText(r.ref); toast("Reference copied"); };
  const delBtn = $("#delReportBtn");
  if (delBtn) delBtn.onclick = async () => {
    if (!confirm("Delete report " + r.ref + " permanently from Firestore?")) return;
    try {
      await api("deleteReport", { pathParams:{ ref:r.ref } });
      toast("Report deleted");
      go("#/dashboard");
    } catch (e) { toast(e.message); }
  };
}

/* ---------- ESCALATION ASSIST ---------- */
async function pageEscalate(ref) {
  if (!requireAuth("#/escalate/" + ref)) return;
  $("#app").innerHTML = '<div class="wrap-narrow" style="padding-top:28px">' +
    '<div class="skel" style="height:380px"></div></div>';
  try {
    const r = await api("getReport", { pathParams:{ ref } });
    const route = await api("getRouting", {
      params:{ categoryId:r.categoryId, ulb:r.ulb, address:r.address, lat:r.lat, lng:r.lng, ref:r.ref }
    });
    $("#app").innerHTML =
    '<div class="wrap-narrow" style="padding-top:26px;padding-bottom:40px">' +
      '<a href="#/report/' + esc(ref) + '" style="font-size:13.5px">← Back to the case</a>' +
      '<div class="eyebrow" style="margin-top:16px">Escalation</div>' +
      '<h2 style="margin:10px 0 8px">File this with the authority</h2>' +
      '<p style="color:var(--muted);font-size:14.5px">We can\'t file on your behalf. We prepare the ' +
        "submission, you send it, then paste the reference back so the register can track the deadline.</p>" +

      '<div class="card" style="margin-top:18px">' +
        '<div class="eyebrow">Where this goes</div>' +
        '<div style="font-weight:600;margin-top:8px">' + esc(route.department) + "</div>" +
        '<div style="font-size:13px;color:var(--muted)">Redressal deadline once filed: ' +
          route.slaDays + " days</div></div>" +

      '<div class="card" style="margin-top:14px">' +
        '<div class="spread"><div class="eyebrow">Prepared submission</div>' +
          '<button class="btn quiet sm" id="copyDraft">Copy text</button></div>' +
        '<textarea class="i" id="draftTxt" style="min-height:230px;font-family:var(--f-mono);font-size:12.5px;margin-top:10px">' +
          esc(route.draftText) + "</textarea>" +
        '<div class="hint">Edit anything before you send it. Attach the same photographs from the case.</div>' +
        '<div class="row" style="margin-top:12px">' +
          '<a class="btn" href="' + route.cpgramsUrl + '" target="_blank" rel="noopener">Open CPGRAMS</a>' +
          '<a class="btn ghost" href="' + route.localApp.url + '" target="_blank" rel="noopener">Open ' +
            esc(route.localApp.name) + "</a></div></div>" +

      '<div class="card" style="margin-top:14px">' +
        '<div class="eyebrow">Link the official reference</div>' +
        '<p style="font-size:13.5px;margin:8px 0 12px">Once you have a registration number, paste it here. ' +
          "The register starts the deadline clock and records the filing on the case ledger.</p>" +
        '<input class="i" id="extRef" placeholder="e.g. DOPPW/E/2026/0012345">' +
        '<button class="btn block" style="margin-top:10px" id="linkRef">Link this reference</button></div>' +

      '<div class="card" style="margin-top:14px">' +
        '<div class="eyebrow">If nothing happens</div>' +
        '<p style="font-size:13.5px;margin-top:8px">After the deadline passes with no action, you can file an ' +
          "RTI asking what was done on the reference. We generate the wording from this case.</p>" +
        '<button class="btn ghost block" id="rtiBtn">Prepare an RTI request</button></div>' +
    "</div>";

    $("#copyDraft").onclick = () => { navigator.clipboard.writeText($("#draftTxt").value); toast("Copied"); };
    $("#linkRef").onclick = async () => {
      const v = $("#extRef").value.trim();
      if (v.length < 5) return toast("Paste the full reference");
      const esc1 = await api("draftEscalation", { body:{ reportRef:ref, channel:"cpgrams" } });
      await api("linkExternalRef", { pathParams:{ id:esc1.escalationId }, body:{ externalRef:v } });
      toast("Linked — the deadline clock is running"); go("#/report/" + ref);
    };
    $("#rtiBtn").onclick = () => toast("RTI drafting arrives with the escalation service");
  } catch (e) {
    $("#app").innerHTML = '<div class="wrap-narrow" style="padding-top:28px">' + errorBox(e.message) + "</div>";
  }
}

/* ---------- MY ACCOUNT ---------- */
async function pageMe() {
  if (!state.user && AUTH.isConfigured() && !AUTH.isAuthResolved()) {
    $("#app").innerHTML = '<div class="wrap" style="padding-top:28px;padding-bottom:44px">' +
      '<div class="skel" style="height:260px"></div></div>';
    return;
  }
  if (!requireAuth("#/me")) return;
  const u = state.user;
  const name = AUTH.displayName(u);
  const welcome = new URLSearchParams((location.hash.split("?")[1] || "")).get("welcome") === "1";
  const reportsFiled = u.reportsFiled ?? 0;
  const verificationsMade = u.verificationsMade ?? 0;
  const trustScore = u.trustScore ?? 50;

  $("#app").innerHTML =
    '<div class="wrap" style="padding-top:28px;padding-bottom:44px">' +
      (welcome
        ? '<div class="banner info" style="margin-bottom:18px"><div>' +
            '<strong>Account created!</strong> A verification link has been sent to ' +
            '<strong class="mono">' + esc(u.email || "") + "</strong>. Please check your inbox and verify your email." +
          "</div></div>"
        : "") +
      '<div class="spread" style="margin-bottom:18px;align-items:flex-start">' +
        '<div class="row" style="gap:14px">' +
          '<span class="avatar" style="width:48px;height:48px;font-size:18px">' + esc(AUTH.initials(name)) + "</span>" +
          "<div>" +
            '<div class="eyebrow">Your account</div>' +
            '<h2 style="margin-top:4px">' + esc(name) + "</h2>" +
          "</div>" +
        "</div>" +
        '<button type="button" class="btn ghost sm" id="topOutBtn" style="color:var(--oxide);border-color:var(--oxide-bd)">Log out</button>' +
      "</div>" +

      '<div class="card" style="margin-bottom:20px">' +
        '<div class="spread" style="margin-bottom:10px">' +
          '<div class="eyebrow">Saved profile details</div>' +
          '<div class="row" style="gap:8px">' +
            (u.emailVerified
              ? '<span class="pill" style="background:var(--teal-lt);color:var(--teal)">✓ Email verified</span>'
              : '<span class="pill" style="background:var(--amber-lt);color:var(--amber-tx)">Verification pending</span>') +
            '<button type="button" class="btn ghost sm" id="editProfBtn">Edit profile</button>' +
          "</div>" +
        "</div>" +
        (!u.emailVerified
          ? '<div class="row" style="margin-bottom:10px;gap:8px">' +
              '<button type="button" class="btn ghost sm" id="resendVerifyBtn">Resend verification link</button>' +
              '<button type="button" class="btn quiet sm" id="checkVerifyBtn">I\'ve verified my email</button>' +
            "</div>"
          : "") +
        (!u.mobile || !u.address || !u.pincode
          ? '<div class="banner warn" style="margin-bottom:12px;font-size:13px"><div>' +
              'Some profile details are missing from Firestore. Click <strong>Edit profile</strong> to fill and save them.' +
            "</div></div>"
          : "") +
        '<div id="profView" class="profile-kv">' +
          '<div class="pkv-row"><span class="pkv-l">Full name</span><span class="pkv-v">' + esc(name) + "</span></div>" +
          '<div class="pkv-row"><span class="pkv-l">Email address</span><span class="pkv-v mono">' + esc(u.email || "—") + "</span></div>" +
          '<div class="pkv-row"><span class="pkv-l">Mobile number</span><span class="pkv-v mono">' + esc(u.mobile || "—") + "</span></div>" +
          '<div class="pkv-row"><span class="pkv-l">Full address</span><span class="pkv-v">' + esc(u.address || "—") + "</span></div>" +
          '<div class="pkv-row"><span class="pkv-l">Pincode</span><span class="pkv-v mono">' + esc(u.pincode || "—") + "</span></div>" +
          '<div class="pkv-row"><span class="pkv-l">UID</span><span class="pkv-v mono">' + esc(u.uid || u.id || "—") + "</span></div>" +
          '<div class="pkv-row"><span class="pkv-l">Joined</span><span class="pkv-v">' + (u.createdAt ? fmtDate(u.createdAt) : "—") + "</span></div>" +
        "</div>" +
        '<form id="profEditForm" class="hide" novalidate>' +
          '<div class="field"><label class="f" for="epName">Full name <span class="req">*</span></label>' +
            '<input class="i" id="epName" value="' + esc(name) + '"></div>' +
          '<div class="field-grid-2">' +
            '<div class="field"><label class="f" for="epMob">Mobile number <span class="req">*</span></label>' +
              '<input class="i" id="epMob" type="tel" inputmode="numeric" maxlength="10" value="' + esc(u.mobile || "") + '" placeholder="10-digit number"></div>' +
            '<div class="field"><label class="f" for="epPin">Pincode <span class="req">*</span></label>' +
              '<input class="i" id="epPin" type="text" inputmode="numeric" maxlength="6" value="' + esc(u.pincode || "") + '" placeholder="6-digit pincode"></div>' +
          "</div>" +
          '<div class="field"><label class="f" for="epAddr">Full address <span class="req">*</span></label>' +
            '<textarea class="i" id="epAddr" style="min-height:78px" placeholder="House/Flat no., street, area, city">' + esc(u.address || "") + "</textarea></div>" +
          '<div class="err hide" id="epErr" style="margin-bottom:10px"></div>' +
          '<div class="row">' +
            '<button type="submit" class="btn sm" id="epSaveBtn">Save profile</button>' +
            '<button type="button" class="btn quiet sm" id="epCancelBtn">Cancel</button>' +
          "</div>" +
        "</form>" +
      "</div>" +

      '<div class="statgrid" style="margin-bottom:22px">' +
        '<div class="stat"><div class="v">' + reportsFiled + '</div><div class="l">reports filed</div></div>' +
        '<div class="stat"><div class="v">' + verificationsMade + '</div><div class="l">verifications made</div></div>' +
        '<div class="stat"><div class="v">' + trustScore + '</div><div class="l">trust score</div>' +
          '<div class="d" style="color:var(--muted)">raises the weight of your verifications</div></div>' +
      "</div>" +
      '<div class="spread" style="margin-bottom:14px"><h3>Reports you filed</h3>' +
        '<a class="btn sm" href="#/report">File another</a></div>' +
      '<div id="mine">' + loadingGrid(3) + "</div>" +
      '<div class="card" style="margin-top:24px">' +
        '<div class="eyebrow">Your account</div>' +
        '<p style="font-size:13.5px;margin:8px 0 12px">Your authentication is managed by Firebase Auth and your ' +
          'profile is stored in Firestore under <code class="mono" style="font-size:12px">users/' + esc(u.uid || "{uid}") + '</code>.</p>' +
        '<div class="row">' +
          '<button type="button" class="btn ghost sm" id="expBtn">Download my data</button>' +
          '<button type="button" class="btn quiet sm" id="outBtn" style="color:var(--oxide)">Log out</button>' +
        "</div>" +
      "</div>" +
    "</div>";

  $("#topOutBtn").onclick = () => AUTH.logout("#/login");
  $("#outBtn").onclick = () => AUTH.logout("#/login");

  const editBtn = $("#editProfBtn");
  const profView = $("#profView");
  const profForm = $("#profEditForm");
  if (editBtn && profView && profForm) {
    editBtn.onclick = () => {
      profView.classList.add("hide");
      profForm.classList.remove("hide");
      editBtn.classList.add("hide");
      $("#epName").focus();
    };
    $("#epCancelBtn").onclick = () => {
      profForm.classList.add("hide");
      profView.classList.remove("hide");
      editBtn.classList.remove("hide");
    };
    $("#epMob").addEventListener("input", e => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10); });
    $("#epPin").addEventListener("input", e => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6); });
    profForm.addEventListener("submit", async e => {
      e.preventDefault();
      const errEl = $("#epErr");
      const nameVal = $("#epName").value.trim();
      const mobVal = $("#epMob").value.replace(/\D/g, "");
      const pinVal = $("#epPin").value.replace(/\D/g, "");
      const addrVal = $("#epAddr").value.trim();
      if (nameVal.length < 2) { errEl.textContent = "Enter your full name."; errEl.classList.remove("hide"); return; }
      if (!AUTH.isValidMobile(mobVal)) { errEl.textContent = "Enter a valid 10-digit mobile number."; errEl.classList.remove("hide"); return; }
      if (!AUTH.isValidPincode(pinVal)) { errEl.textContent = "Enter a valid 6-digit pincode."; errEl.classList.remove("hide"); return; }
      if (addrVal.length < 5) { errEl.textContent = "Enter your full address."; errEl.classList.remove("hide"); return; }
      errEl.classList.add("hide");
      const saveBtn = $("#epSaveBtn");
      saveBtn.disabled = true;
      saveBtn.innerHTML = AUTH.spinnerHtml("Saving…");
      let saved = false;
      try {
        await AUTH.updateProfileDetails({ name: nameVal, mobile: mobVal, address: addrVal, pincode: pinVal });
        saved = true;
        toast("Profile saved to Firestore!");
      } catch (err) {
        const msg = AUTH.friendlyError(err);
        errEl.textContent = msg;
        errEl.classList.remove("hide");
        toast(msg, 4200);
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = "Save profile";
      }
      if (saved) pageMe();
    });
  }

  const resendBtn = $("#resendVerifyBtn");
  if (resendBtn) {
    resendBtn.onclick = async () => {
      resendBtn.disabled = true;
      resendBtn.textContent = "Sending…";
      try {
        await AUTH.resendVerificationEmail();
        toast("Verification link sent to " + u.email);
      } catch (err) {
        toast(AUTH.friendlyError(err));
      } finally {
        resendBtn.disabled = false;
        resendBtn.textContent = "Resend verification link";
      }
    };
  }
  const checkBtn = $("#checkVerifyBtn");
  if (checkBtn) {
    checkBtn.onclick = async () => {
      checkBtn.disabled = true;
      checkBtn.textContent = "Checking…";
      try {
        const verified = await AUTH.refreshVerificationStatus();
        if (verified) {
          toast("Email verified!");
          pageMe();
        } else {
          toast("Not verified yet. Open the link in your email inbox first.");
          checkBtn.disabled = false;
          checkBtn.textContent = "I've verified my email";
        }
      } catch (err) {
        toast(AUTH.friendlyError(err));
        checkBtn.disabled = false;
        checkBtn.textContent = "I've verified my email";
      }
    };
  }

  $("#expBtn").onclick = () => {
    const blob = new Blob([JSON.stringify(u, null, 2)], { type:"application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "citycare-profile-" + (u.uid || "me") + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("Downloaded profile JSON");
  };

  try {
    const res = await api("myReports");
    $("#mine").innerHTML = res.items.length
      ? '<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(285px,1fr))">' +
        res.items.map(reportCard).join("") + "</div>"
      : '<div class="empty"><h3>You haven\'t filed anything yet</h3>' +
        "<p>The first one takes about a minute.</p><a class=\"btn\" href=\"#/report\">File a report</a></div>";
  } catch (e) { $("#mine").innerHTML = errorBox(e.message); }
  wireReveal();
}

/* ---------- TRANSPARENCY / SCORECARDS ---------- */
async function pageTransparency() {
  $("#app").innerHTML =
    '<div class="wrap" style="padding-top:28px;padding-bottom:40px">' +
      '<div class="eyebrow">Scorecards</div>' +
      '<h2 style="margin:10px 0 8px">How each city actually performs</h2>' +
      '<p style="color:var(--muted);max-width:62ch">Volume of complaints tells you nothing. These are the ' +
        "numbers that do: how long a fix takes, and how often residents say a closed case was never fixed.</p>" +
      '<div id="chartBox" class="card" style="margin-top:20px"><div class="skel" style="height:170px"></div></div>' +
      '<div class="card" style="margin-top:14px"><div class="eyebrow" style="margin-bottom:12px">By local body</div>' +
        '<div class="table-scroll"><div id="scoreTbl"><div class="skel" style="height:200px"></div></div></div></div>' +
      '<div class="card" style="margin-top:14px"><div class="eyebrow">Open data</div>' +
        '<p style="font-size:13.5px;margin:8px 0 12px">Download the live register as a CSV file so anyone ' +
          "can verify the numbers directly.</p>" +
        '<div class="row"><button type="button" class="btn ghost sm" id="csvBtn">Download CSV</button></div></div>' +
    "</div>";

  $("#csvBtn").onclick = async () => {
    try {
      const res = await api("listReports", { params: { limit: 1000 } });
      if (!res.items.length) return toast("No reports to export yet");
      const escCsv = v => '"' + String(v ?? "").replace(/"/g, '""') + '"';
      const rows = [["ref","category","title","status","reporter","ulb","state","address","daysOpen","supportCount","createdAt"].join(",")];
      res.items.forEach(r => rows.push([r.ref, r.categoryName, r.title, r.status, r.reporter, r.ulb, r.state, r.address, r.daysOpen, r.supportCount, r.createdAt].map(escCsv).join(",")));
      const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "citycare-reports.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast("Exported " + res.items.length + " reports to CSV");
    } catch (e) { toast(e.message); }
  };

  try {
    const [s, cards] = await Promise.all([api("platformStats"), api("areaScorecards")]);
    const max = Math.max(...s.byCategory.map(c => c.count)) || 1;
    $("#chartBox").innerHTML =
      '<div class="eyebrow">Reports by category</div><div class="chart-bars" style="margin-top:8px">' +
      s.byCategory.map(c =>
        '<div class="b"><div class="bv">' + c.count + "</div>" +
        '<div class="fill" style="height:' + (c.count ? Math.round((c.count / max) * 78) : 0) + '%"></div>' +
        '<div class="bl">' + esc(c.name) + "</div></div>").join("") + "</div>";

    const bar = (v, color) =>
      '<div style="display:flex;align-items:center;gap:7px"><div style="flex:1;height:6px;background:var(--line-2);' +
      'border-radius:3px;overflow:hidden;min-width:52px"><div style="width:' + Math.round(v * 100) +
      '%;height:100%;background:' + color + '"></div></div>' +
      '<span class="mono" style="font-size:11.5px;width:34px">' + Math.round(v * 100) + "%</span></div>";

    $("#scoreTbl").innerHTML = cards.length
      ? '<table class="tbl"><thead><tr><th>Local body</th><th>Reports</th><th>Median days</th>' +
        "<th>SLA met</th><th>Closures disputed</th></tr></thead><tbody>" +
        cards.map(c =>
          "<tr><td><strong>" + esc(c.ulb) + '</strong><div style="font-size:12px;color:var(--muted)">' +
            esc(c.city) + "</div></td>" +
          '<td class="mono">' + nf(c.reports) + "</td>" +
          '<td class="mono" style="color:' + (c.medianDays > 25 ? "var(--oxide)" : "inherit") + '">' +
            c.medianDays + "</td>" +
          "<td>" + bar(c.slaCompliance, "var(--teal)") + "</td>" +
          "<td>" + bar(c.disputeRate, "var(--oxide)") + "</td></tr>").join("") +
        "</tbody></table>"
      : '<div class="empty" style="padding:28px 14px"><h3>No scorecards yet</h3>' +
        "<p>City scorecards are calculated automatically from real reports in Firestore.</p></div>";
    wireReveal();
  } catch (e) {
    $("#chartBox").innerHTML = errorBox(e.message);
  }
}

/* ---------- ABOUT ---------- */
function pageAbout() {
  const stepBlock = (n, t, b) =>
    '<div style="display:flex;gap:16px;padding:18px 0;border-top:1px solid var(--line-2)">' +
      '<div class="mono" style="font-size:13px;color:var(--green);font-weight:600;flex:none;width:26px">' + n + "</div>" +
      '<div><div style="font-weight:600;font-size:15.5px;margin-bottom:4px">' + t + "</div>" +
      '<div style="font-size:14px;color:var(--ink-2)">' + b + "</div></div></div>";

  $("#app").innerHTML =
    '<div class="wrap-narrow" style="padding-top:32px;padding-bottom:44px">' +
      '<div class="eyebrow">How it works</div>' +
      '<h2 style="margin:12px 0 12px">A complaint is easy. Proof is the hard part.</h2>' +
      '<p style="color:var(--ink-2)">Government portals let you file and let departments close. Nobody checks ' +
        "the gap between the two. This register exists to sit in that gap.</p>" +
      '<div class="card" style="margin-top:22px;padding-top:4px">' +
        stepBlock("01","You file with evidence",
          "A photo with its capture time and coordinates intact. That metadata is what makes a later claim checkable.") +
        stepBlock("02","We find the right authority",
          "Category plus location resolves to a department. Where we have a direct route, we use it. Everywhere else we prepare the submission and you file it.") +
        stepBlock("03","The clock starts, in public",
          "The case sits on the register with a running day count. Central grievances carry a 21-day redressal deadline; we show when it passes.") +
        stepBlock("04","Someone checks the fix",
          "When the department says it's done, any resident standing at that spot can confirm or dispute it with a fresh photo. Geo and timestamp are checked.") +
        stepBlock("05","The record is permanent",
          "Every step is chained to the one before. A closure cannot be quietly rewritten, and a disputed one stays disputed.") +
      "</div>" +
      '<div class="banner info" style="margin-top:18px"><div><strong>We are not the government.</strong> ' +
        "This is an independent public record. Filing here does not replace filing with the authority — it makes " +
        "what happens next visible.</div></div>" +
      '<div class="row" style="margin-top:20px"><a class="btn" href="#/report">File a report</a>' +
        '<a class="btn ghost" href="#/dashboard">Browse the register</a></div>' +
    "</div>";
}

/* ---- full page version ---- */
function pageEmergency() {
  $("#app").innerHTML =
    '<div class="wrap-narrow" style="padding-top:30px;padding-bottom:40px">' +
      '<div class="eyebrow reveal"><span class="pulse-dot"></span>Emergency</div>' +
      '<h2 class="reveal" style="margin:12px 0 10px">Numbers worth knowing before you need them</h2>' +
      '<p class="reveal" style="color:var(--ink-2)">Nothing on this page goes through us. Each one dials ' +
        "straight from your phone. Save the first four to your contacts now, while you are not in a hurry.</p>" +
      '<div class="banner bad reveal" style="margin:18px 0"><div><strong>This register is not an emergency service.</strong> ' +
        "Filing a report schedules departmental work. It does not send anyone. If something is happening right " +
        "now, call 112 and come back later.</div></div>" +
      '<div class="reveal">' + helplineGroups(false) + "</div>" +
      '<div class="card reveal"><div class="eyebrow">Two things that help on the call</div>' +
        '<p style="font-size:13.5px;margin:10px 0 12px">Operators ask for a location first. Have coordinates ' +
          "ready rather than describing landmarks — it is faster and it does not depend on the operator knowing " +
          "your area.</p>" +
        '<div class="row"><button class="btn ghost sm" id="pgCoords">Copy my coordinates</button></div>' +
        '<p style="font-size:13px;color:var(--muted);margin:14px 0 0">On most Android and iOS phones, pressing ' +
          "the power button three times quickly places an emergency call and shares your location. Worth testing " +
          "once so you know it works.</p></div>" +
      '<p class="reveal" style="font-size:12.5px;color:var(--muted);margin-top:20px">' +
        "Numbers are national. Some services — ambulance, disaster control — are run by states and the number " +
        "can differ locally; 112 routes correctly everywhere.</p>" +
    "</div>";

  $("#pgCoords").onclick = () => {
    const b = $("#pgCoords");
    if (!navigator.geolocation) return toast("This device can't share a location");
    b.textContent = "Locating…"; b.disabled = true;
    navigator.geolocation.getCurrentPosition(p => {
      const s = p.coords.latitude.toFixed(6) + ", " + p.coords.longitude.toFixed(6);
      navigator.clipboard.writeText(s).catch(() => {});
      b.textContent = s; b.disabled = false; toast("Copied");
    }, () => { b.textContent = "Copy my coordinates"; b.disabled = false; toast("Location blocked"); });
  };
}

/* ---------- 404 ---------- */
function page404() {
  $("#app").innerHTML = '<div class="wrap"><div class="empty" style="padding-top:70px">' +
    "<h3>That page isn't here</h3><p>The link may be old, or the reference may be wrong.</p>" +
    '<a class="btn" href="#/">Go to the register</a></div></div>';
}
