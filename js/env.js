/*
 * Picks the Supabase project from the web address. Only the hosts in
 * LIVE_HOSTS use the live database; everything else (Vercel previews,
 * localhost) uses staging, so testing can never touch real data.
 *
 * Classic script (not a module) so index.html and bulk_upload.html share it.
 * Both keys are public browser keys. Never put a secret/service_role key here.
 */
(function () {
  const LIVE_HOSTS = ["catalogue.chemsroot.com", "chemsroot-catalogue.vercel.app"];
  const isLive = LIVE_HOSTS.includes(location.hostname);

  window.CR_ENV = isLive
    ? {
        name: "live",
        supabaseUrl: "https://ernnvnruesxnroquvede.supabase.co",
        supabaseKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVybm52bnJ1ZXN4bnJvcXV2ZWRlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcwMzc2OTYsImV4cCI6MjA5MjYxMzY5Nn0.4wMpVSUPgihN3HwBvNvEk-SOSWFfEhj9Tb0mkeM7qXg",
      }
    : {
        name: "staging",
        supabaseUrl: "https://veaslgcegubnenzvcgro.supabase.co",
        supabaseKey: "sb_publishable_spHZBxwoF0JQUd4ehN5MkA_tLuV0NH_",
      };

  if (isLive) return;
  document.addEventListener("DOMContentLoaded", () => {
    const banner = document.createElement("div");
    banner.id = "staging-banner";
    banner.textContent = "STAGING: test site, changes here do not affect the live catalogue";
    banner.style.cssText =
      "position:relative;z-index:1;background:#b45309;color:#fff;text-align:center;padding:6px 12px;font:600 13px/1.4 sans-serif;";
    document.body.prepend(banner);
    document.title = "[STAGING] " + document.title;
  });
})();
