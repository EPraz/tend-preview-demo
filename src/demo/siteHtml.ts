import type { SiteContent } from "./mockApi.ts";

export type SiteRenderOptions = {
  revisionId?: string;
  readyToken?: string;
  renderFailure?: boolean;
  published?: boolean;
  updateToken?: string;
};

// JSON is embedded as data, and user-authored text only reaches textContent.
function scriptData(value: unknown) {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (character) => (
    `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`
  ));
}

// The published card and draft preview share this exact HTML/CSS renderer.
// Sandboxing and Blob URLs in this local demo are not backend authorization.
export function renderSiteHtml(content: SiteContent, options: SiteRenderOptions = {}) {
  const { revisionId, readyToken, renderFailure, published = false, updateToken } = options;
  const bootstrap = renderFailure
    ? 'document.getElementById("preview-error").hidden = false;'
    : !published && revisionId && readyToken
      ? `parent.postMessage(${scriptData({ type: "tend:preview-ready", revisionId, token: readyToken })}, "*");`
      : "";
  const updates = updateToken ? `
const updateToken = ${scriptData(updateToken)};
window.addEventListener("message", (event) => {
  const data = event.data;
  if (event.source !== parent || !data || data.type !== "tend:site-update" ||
      data.updateToken !== updateToken || !data.content ||
      typeof data.content.headline !== "string" || typeof data.content.description !== "string" ||
      typeof data.content.accent !== "string") return;
  applyContent(data.content);
  document.getElementById("preview-error").hidden = !data.renderFailure;
  if (!data.renderFailure) parent.postMessage({ type: "tend:preview-ready", updateToken,
    updateId: data.updateId, revisionId: data.revisionId, token: data.readyToken }, "*");
});
parent.postMessage({ type: "tend:site-mounted", updateToken }, "*");` : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>${published ? "Published demo site" : "Unpublished website preview"}</title><style>
*{box-sizing:border-box}body{margin:0;background:#f7f5ef;color:#18362d;font-family:system-ui,sans-serif}
main{max-width:68rem;margin:auto;padding:clamp(1rem,4vw,2rem)}nav{font-weight:750;letter-spacing:.08em}
.eyebrow{margin-top:2rem;font-size:.8rem;text-transform:uppercase;letter-spacing:.1em}
h1{font-size:clamp(1.8rem,5vw,3rem);line-height:1.04;margin:.65rem 0 1rem;overflow-wrap:anywhere}
.description{font-size:.95rem;line-height:1.6;max-width:40rem;overflow-wrap:anywhere}
.cta{display:inline-block;background:var(--accent);color:#fff;padding:.65rem 1rem;border-radius:99rem;font-weight:650;margin:.75rem 0 1.25rem}
.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.65rem}.card{border:1px solid #d8ded6;border-radius:.5rem;padding:.85rem;font-size:.85rem;background:#fff}
.card strong{display:block;margin-bottom:.6rem}.card p{line-height:1.5;margin:0}
#preview-error{padding:1rem;background:#ffe5d9;color:#722d13;border:1px solid #e7ac91;border-radius:.5rem}
@media(max-width:28rem){.cards{grid-template-columns:1fr}.eyebrow{margin-top:1.5rem}}
</style></head><body><main><nav>STUDIO NORTH</nav>
<p class="eyebrow">Build something worth sharing</p><h1 id="headline"></h1><p class="description" id="description"></p>
<span class="cta">Explore the possibilities</span><div class="cards">
<section class="card"><strong>A clear starting point</strong><p>Bring your ideas into focus, one thoughtful change at a time.</p></section>
<section class="card"><strong>Space to experiment</strong><p>Try a new direction and see how it feels before making it live.</p></section>
<section class="card"><strong>Your next chapter</strong><p>Keep what works and make room for what comes next.</p></section></div>
<p id="preview-error" role="alert" hidden>Simulated rendering failure. This preview will not report ready.</p>
</main><script>
const content = ${scriptData(content)};
function applyContent(content) {
document.getElementById("headline").textContent = content.headline;
document.getElementById("description").textContent = content.description;
document.documentElement.style.setProperty("--accent", content.accent);
}
applyContent(content);
${bootstrap}
${updates}
</script></body></html>`;
}
