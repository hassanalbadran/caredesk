// Deployment settings (safe to edit; no secrets here — the clinic API URLs/keys are the CENTERS secret of the Pages project, see README).
window.CC_CONFIG = Object.assign({
  title: 'CareDesk · مركز الاتصال',
  pollMs: 15000,   // how often the dashboard asks the clinics for new bookings
  apiBase: ''      // '' = same site (Cloudflare Pages Functions). Set to another origin only for development.
}, window.CC_CONFIG);
