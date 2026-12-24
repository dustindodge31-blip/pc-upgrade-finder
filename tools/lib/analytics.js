// Cloudflare Web Analytics: the only external resource the site may load. Development only.
// Shared by release-check and the browser tests so the exception stays exact: one script URL and one
// beacon origin. Anything else external still fails.

export const ANALYTICS = {
  script: "https://static.cloudflareinsights.com/beacon.min.js",
  scriptOrigin: "https://static.cloudflareinsights.com",
  beaconOrigin: "https://cloudflareinsights.com",
  token: "02309f82fed64c3fabab693078f65e5a"
};

/** The exact snippet every public page carries once, before </body>. */
export const ANALYTICS_SNIPPET = `<!-- Cloudflare Web Analytics --><script type='module' src='${ANALYTICS.script}' data-cf-beacon='{"token": "${ANALYTICS.token}"}'></script><!-- End Cloudflare Web Analytics -->`;

/** True for requests to the analytics script or its beacon endpoint. */
export const isAnalyticsUrl = (u) => String(u).startsWith(ANALYTICS.scriptOrigin + "/") || String(u).startsWith(ANALYTICS.beaconOrigin + "/");

/** Test browsers block the beacon so local and staging test runs never send page views. */
export const BEACON_BLOCK_PATTERNS = ["*cloudflareinsights.com/cdn-cgi/rum*"];
