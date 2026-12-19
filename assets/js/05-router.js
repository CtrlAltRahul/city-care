/* =====================================================================
   05-router.js
   Hash router and boot.

   Classic scripts sharing one global scope. Load order is load-bearing:
   01 -> 02 -> 03 -> 04 -> 05. Do not reorder, and do not add defer.
   ===================================================================== */

/* ══════════════════════════════════════════════════════════════════════
   8. ROUTER
   ══════════════════════════════════════════════════════════════════════ */
function route() {
  closeNavUserMenu();

  const raw = (location.hash || "#/").split("?")[0];
  const parts = raw.replace(/^#\//, "").split("/").filter(Boolean);
  renderNav();
  window.scrollTo(0, 0);

  if (parts.length === 0)                    return pageHome();
  if (parts[0] === "login")                  return pageLogin();
  if (parts[0] === "register")               return pageRegister();
  if (parts[0] === "report" && parts[1])     return pageDetail(parts[1]);
  if (parts[0] === "report")                 return pageReport();
  if (parts[0] === "escalate" && parts[1])   return pageEscalate(parts[1]);
  if (parts[0] === "dashboard")              return pageDashboard();
  if (parts[0] === "transparency")           return pageTransparency();
  if (parts[0] === "emergency")              return done(pageEmergency());
  if (parts[0] === "me")                     return pageMe();
  if (parts[0] === "about")                  return done(pageAbout());
  return page404();
}
function done(v) { wireReveal(); return v; }

// Start Firebase Auth persistence listener
AUTH.initListener();

window.addEventListener("hashchange", route);
window.addEventListener("DOMContentLoaded", route);
route();
