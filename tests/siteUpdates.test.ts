import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { INITIAL_CONTENT } from "../src/demo/mockApi.ts";
import { renderSiteHtml } from "../src/demo/siteHtml.ts";

function mountedSite() {
  const nodes = {
    headline: { textContent: "" },
    description: { textContent: "" },
    "preview-error": { hidden: true },
  };
  const styles = new Map<string, string>();
  const scroll = { scrollTop: 240 };
  const messages: Record<string, unknown>[] = [];
  const parent = { postMessage: (data: Record<string, unknown>) => messages.push(data) };
  let receive: ((event: unknown) => void) | undefined;
  const html = renderSiteHtml(INITIAL_CONTENT, { updateToken: "frame-session" });
  const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];
  runInNewContext(script, {
    document: {
      getElementById: (id: keyof typeof nodes) => nodes[id],
      documentElement: { style: { setProperty: (name: string, value: string) => styles.set(name, value) } },
      scrollingElement: scroll,
    },
    window: { addEventListener: (_type: string, handler: typeof receive) => { receive = handler; } },
    parent,
  });
  assert.equal(typeof receive, "function", "The mounted page must accept updates without being reloaded");
  const update = {
    type: "tend:site-update", updateToken: "frame-session", updateId: 1,
    revisionId: "revision-1", readyToken: "review-token", renderFailure: false,
    content: { headline: "Updated immediately", description: "No page reload", accent: "#215a7a" },
  };
  return { nodes, styles, scroll, messages, parent, update, send: (data = update, source: unknown = parent) => receive!({ source, data }) };
}

test("successive edits update the mounted page and preserve its nodes and scroll position", () => {
  const site = mountedSite();
  const heading = site.nodes.headline;
  site.send();
  assert.equal(heading.textContent, "Updated immediately");
  assert.equal(site.styles.get("--accent"), "#215a7a");
  site.send({ ...site.update, updateId: 2, content: { ...site.update.content, headline: "<b>Plain text</b>" } });
  assert.strictEqual(site.nodes.headline, heading);
  assert.equal(heading.textContent, "<b>Plain text</b>");
  assert.equal(site.scroll.scrollTop, 240);
  const ready = site.messages.at(-1)!;
  assert.equal(ready.type, "tend:preview-ready");
  assert.equal(ready.token, "review-token");
  assert.equal(ready.revisionId, "revision-1");
  assert.equal(ready.updateId, 2);
});

test("updates from other windows or sessions cannot modify the page", () => {
  const site = mountedSite();
  site.send(site.update, {});
  site.send({ ...site.update, updateToken: "wrong-session" });
  assert.equal(site.nodes.headline.textContent, INITIAL_CONTENT.headline);
  assert.equal(site.messages.filter(message => message.type === "tend:preview-ready").length, 0);
});

test("render failure withholds readiness and a later valid update recovers without reloading", () => {
  const site = mountedSite();
  site.send({ ...site.update, renderFailure: true });
  assert.equal(site.nodes["preview-error"].hidden, false);
  assert.equal(site.messages.filter(message => message.type === "tend:preview-ready").length, 0);
  site.send({ ...site.update, updateId: 2 });
  assert.equal(site.nodes["preview-error"].hidden, true);
  assert.equal(site.messages.at(-1)!.type, "tend:preview-ready");
});
