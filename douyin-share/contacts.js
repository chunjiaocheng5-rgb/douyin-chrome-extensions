(() => {
  const db = chrome.storage.local;
  const mode = "视频分享";
  const box = document.createElement("details");
  box.style.cssText =
    "position:fixed;bottom:12px;left:148px;z-index:2147483645;background:#192135;color:white;padding:12px;border-radius:12px;max-height:55vh;overflow:auto;font:14px system-ui";
  const summary = document.createElement("summary");
  summary.textContent = mode + "名单";
  summary.style.cursor = "pointer";
  const list = document.createElement("div");
  box.append(summary, list);
  document.body.append(box);
  async function render() {
    const { contacts = [] } = await db.get("contacts");
    const rows = [
      ...document.querySelectorAll('[data-e2e="conversation-item"]'),
    ];
    const visible = rows
      .map((row) => {
        const name = row
          .querySelector(".conversationConversationItemtitle")
          ?.innerText.trim();
        const url = row.querySelector(
          ".commonIMAvataravatarContainer img",
        )?.src;
        return [
          name,
          url &&
            new URL(url).pathname
              .split("/")
              .pop()
              .split("~")[0]
              .replace(/\.(jpeg|webp|png|jpg)$/, ""),
        ];
      })
      .filter(([n, p]) => n && p);
    const choices = new Map(
      [...contacts, ...visible].map((pair) => [JSON.stringify(pair), pair]),
    );
    list.replaceChildren("修改后自动暂停。重新打开名单可刷新。");
    for (const [id, pair] of choices) {
      const checked = contacts.some((item) => JSON.stringify(item) === id);
      const button = document.createElement("button");
      button.style.cssText =
        "display:block;color:white;background:#344568;border:none;margin-top:6px;padding:6px 10px;cursor:pointer";
      button.textContent = (checked ? "移除 " : "添加 ") + pair[0];
      button.onclick = async (event) => {
        if (!event.isTrusted) return;
        const next = checked
          ? contacts.filter((item) => JSON.stringify(item) !== id)
          : [...contacts, pair];
        await db.set({ contacts: next, on: false });
        await render();
      };
      list.append(button);
    }
  }
  box.ontoggle = () => {
    if (box.open) render();
  };
  chrome.storage.onChanged.addListener((c) => {
    if (c.contacts && box.open) render();
  });
})();
