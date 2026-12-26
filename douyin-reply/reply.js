(() => {
  "use strict";
  if (!/^\/chat\/?$/.test(location.pathname)) return;
  const db = chrome.storage.local,
    sleep = (t) => new Promise((r) => setTimeout(r, t));
  const one = (s, e = document) => e?.querySelector(s),
    all = (s) => [...document.querySelectorAll(s)];
  const clean = (s) =>
    (s || "").normalize("NFKC").replace(/[\s\p{Cf}\uFFF0-\uFFFF]/gu, "");
  let contacts = [];
  const forbidden = (name, pic) =>
    !name ||
    !pic ||
    contacts.some(([n, p]) => clean(n) === clean(name) || p === pic);
  const avatar = (e) =>
    one(".commonIMAvataravatarContainer img", e)
      ?.src.split("?")[0]
      .split("/")
      .pop()
      .split("~")[0];
  const title = (e) =>
    clean(one(".conversationConversationItemtitle", e)?.textContent);
  const rows = () => all('[data-e2e="conversation-item"]');
  const editor = () => one(".messageEditorinputArea[contenteditable=true]");
  const value = (e) => e?.textContent.replace(/[\u200B\uFEFF]/g, "");
  const messages = () =>
    all(".messageMessageListlist [data-message-server-id]")
      .filter(
        (e) =>
          one(".messageMessageBoxcontentBox", e) &&
          /^[1-9]\d+$/.test(e.dataset.messageServerId),
      )
      .map((e) => ({
        id: e.dataset.messageServerId,
        mine: !!one(".messageMessageBoxisFromMe", e),
        text: one(".TextMessageTextpureText", e)?.textContent,
      }));
  const selected = () => one(".conversationConversationItemcurConversation");
  function matches(n, p) {
    const h = one(".RightPanelHeaderconvHeader"),
      r = selected();
    return (
      !forbidden(n, p) &&
      title(r) === n &&
      avatar(r) === p &&
      clean(one(".RightPanelHeadertitle", h)?.textContent) === n &&
      avatar(h) === p
    );
  }
  let on = false,
    idle = 0,
    total = 0,
    last = "",
    busy = false;
  const panel = document.createElement("button");
  panel.style.cssText =
    "position:fixed;right:14px;top:12px;z-index:2147483646;border:1px solid #ffffff38;background:#12463e;color:white;font:13px system-ui;border-radius:18px;padding:7px 14px;cursor:pointer";
  document.body.append(panel);
  function show(s = "") {
    panel.textContent = on
      ? "已阅 · " + (s || last || "监听中") + " · " + total + " 条 | 暂停"
      : "已暂停 | 恢复";
    panel.style.background = on ? "#12463e" : "#555";
  }
  panel.onclick = (e) => {
    if (e.isTrusted) db.set({ on: !on });
  };
  chrome.storage.onChanged.addListener((c) => {
    if (c.contacts) contacts = c.contacts.newValue || [];
    if (c.on) {
      on = c.on.newValue;
      show();
    }
  });
  for (const event of ["pointerdown", "keydown", "wheel"])
    document.addEventListener(
      event,
      (e) => {
        if (e.isTrusted && e.target !== panel) idle = Date.now() + 4500;
      },
      true,
    );
  const ready = () =>
    on &&
    chrome.runtime.id &&
    Date.now() > idle &&
    /^\/chat\/?$/.test(location.pathname);
  const blocked = new Map();
  async function reply(n, p, m) {
    const key = "msg_" + m.id;
    if ((await db.get(key))[key]) return;
    const valid = () =>
      ready() &&
      matches(n, p) &&
      messages().some((x) => !x.mine && x.id === m.id);
    const e = editor();
    if (!valid() || !e || value(e) || one("img", e)) return false;
    show("正在回复 " + n);
    e.focus();
    if (!valid() || document.activeElement !== e) return false;
    document.execCommand("insertText", false, "已阅");
    await sleep(350);
    if (value(e) !== "已阅" && valid() && !value(e)) {
      const data = new DataTransfer();
      data.setData("text/plain", "已阅");
      e.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      );
      await sleep(350);
    }
    const safe = () =>
      valid() && e === editor() && value(e) === "已阅" && !one("img", e);
    if (!safe()) {
      last = "输入未确认";
      return false;
    }
    const before = new Set(messages().map((x) => x.id));
    await db.set({ [key]: Date.now() });
    if (!safe()) {
      await db.remove(key);
      return false;
    }
    e.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true,
      }),
    );
    for (let i = 0; i < 16; i++) {
      await sleep(300);
      if (!matches(n, p)) break;
      if (
        !value(e) &&
        messages().some(
          (x) => x.mine && !before.has(x.id) && x.text?.trim() === "已阅",
        )
      ) {
        total++;
        last = "已回复 " + n;
        show();
        return true;
      }
    }
    last = "发送待核实 " + n;
    show();
    return false;
  }
  let current = "",
    head = "";
  async function tick() {
    if (!ready() || busy) return;
    busy = true;
    try {
      await navigator.locks.request(
        "dy-reply-v1",
        { ifAvailable: true },
        async (lock) => {
          if (!lock || !ready()) return;
          let r = selected(),
            n = title(r),
            p = avatar(r),
            list = messages(),
            batch = [];
          if (value(editor()) || one("img", editor())) {
            show("草稿保护中");
            return;
          }
          if (matches(n, p) && list.length) {
            if (current === n + p && head) {
              const i = list.findIndex((x) => x.id === head);
              if (i > 0) batch = list.slice(0, i).filter((x) => !x.mine);
            }
            current = n + p;
            head = list[0].id;
          } else {
            current = "";
            head = "";
          }
          if (!batch.length) {
            const target = rows().find(
              (x) =>
                !forbidden(title(x), avatar(x)) &&
                (blocked.get(avatar(x)) || 0) < Date.now() &&
                parseInt(
                  one(".ConversationItemUnReadCountdigitsNumberPop", x)
                    ?.textContent,
                ) > 0,
            );
            if (!target) {
              show();
              return;
            }
            n = title(target);
            p = avatar(target);
            const count = parseInt(
              one(".ConversationItemUnReadCountdigitsNumberPop", target)
                .textContent,
            );
            blocked.set(p, Date.now() + 8000);
            show("核对 " + n);
            const previous = matches(n, p) ? null : list[0]?.id;
            const hit = one(".conversationConversationItemtitle", target);
            const b = hit.getBoundingClientRect();
            for (const type of [
              "pointerdown",
              "mousedown",
              "pointerup",
              "mouseup",
              "click",
            ]) {
              const EventType = type.startsWith("pointer")
                ? PointerEvent
                : MouseEvent;
              hit.dispatchEvent(
                new EventType(type, {
                  view: window,
                  bubbles: true,
                  cancelable: true,
                  button: 0,
                  buttons: type.endsWith("down") ? 1 : 0,
                  clientX: b.x + 3,
                  clientY: b.y + 4,
                  pointerType: "mouse",
                  isPrimary: true,
                  detail: 1,
                }),
              );
            }
            await sleep(1100);
            for (
              let j = 0;
              j < 12 &&
              (!matches(n, p) ||
                !messages().length ||
                messages()[0].id === previous);
              j++
            )
              await sleep(250);
            if (!ready() || !matches(n, p)) {
              last = "无法核对 " + n;
              show();
              return;
            }
            list = messages();
            if (!list.length || list[0].id === previous) return;
            current = n + p;
            head = list[0].id;
            for (const item of list) {
              if (item.mine && item.text?.trim() === "已阅") break;
              if (!item.mine) batch.push(item);
              if (batch.length >= count) break;
            }
          }
          for (const m of batch.reverse()) {
            if ((await reply(n, p, m)) === false) break;
            await sleep(750);
          }
          show();
        },
      );
    } finally {
      busy = false;
    }
  }
  db.get(["on", "contacts"]).then((s) => {
    contacts = s.contacts || [];
    on = s.on === true;
    show();
    const timer = setInterval(() => {
      if (!chrome.runtime?.id) {
        clearInterval(timer);
        panel.remove();
        return;
      }
      tick().catch(() => show("请刷新聊天页"));
    }, 1300);
  });
})();
