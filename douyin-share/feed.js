(() => {
  let people = [];
  const db = chrome.storage.local,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const one = (s, r = document) => r?.querySelector(s),
    all = (s, r) => [...r.querySelectorAll(s)];
  const txt = (e) => e?.innerText?.trim(),
    visible = (e) => e?.isConnected && e.getClientRects().length > 0;
  const active = () => one('[data-e2e="feed-active-video"]');
  const panel = () => one('[data-e2e="video-share-container"]');
  const onFeed = () =>
    location.pathname === "/" &&
    new URLSearchParams(location.search).get("recommend") === "1";
  const ui = document.createElement("button");
  ui.style.cssText =
    "position:fixed;top:74px;left:155px;z-index:2147483600;border:1px solid #ffffff40;border-radius:16px;padding:7px 14px;background:#182d48;color:#fff;font:13px system-ui;cursor:pointer";
  document.body.append(ui);
  let enabled = false,
    busy = false,
    quiet = 0,
    note = "等待推荐页";
  const display = (s) => {
    if (s) note = s;
    ui.hidden = !onFeed();
    ui.textContent = "好片分享 · " + note + (enabled ? " | 暂停" : " | 恢复");
  };
  ui.title = "在私信页设置视频分享名单。时长上限 5 分钟";
  ui.onclick = (e) => {
    if (e.isTrusted) db.set({ on: !enabled });
  };
  chrome.storage.onChanged.addListener((c) => {
    if (c.contacts) {
      people = c.contacts.newValue || [];
      enabled = false;
    }
    if (c.on) {
      enabled = c.on.newValue;
      display(enabled ? "准备筛选" : "已暂停");
    }
  });
  for (const event of ["pointerdown", "wheel", "keydown"])
    document.addEventListener(
      event,
      (e) => {
        if (e.isTrusted && e.target !== ui) quiet = Date.now() + 10000;
      },
      true,
    );
  const ready = () =>
    enabled && chrome.runtime?.id && onFeed() && Date.now() > quiet;
  async function until(fn) {
    for (let i = 0; i < 35; i++) {
      const x = fn();
      if (x) return x;
      await sleep(150);
    }
  }
  function candidate() {
    const root = active(),
      vid = root?.getAttribute("data-e2e-vid"),
      movie = one("video", root);
    if (!vid || !/^\d+$/.test(vid) || !movie || movie.readyState < 1)
      return null;
    const desc = txt(one('[data-e2e="video-desc"]', root));
    return { vid, movie, kind: classify(movie.duration, desc), desc };
  }
  function recipient(person) {
    const p = panel();
    if (!visible(p) || !people.includes(person)) return;
    const names = all("span", p).filter(
      (e) => !e.children.length && visible(e) && txt(e) === person[0],
    );
    if (names.length !== 1) return;
    const row = names[0].parentElement?.parentElement?.parentElement;
    if (!row || !p.contains(row)) return;
    const img = one("img", row);
    if (
      !img ||
      new URL(img.src).pathname
        .split("/")
        .pop()
        .split("~")[0]
        .replace(/\.(jpeg|webp|png|jpg)$/, "") !== person[1]
    )
      return;
    const buttons = all("div,button,span", row).filter(
      (e) => !e.children.length && visible(e) && txt(e) === "分享",
    );
    if (buttons.length === 1) return { row, btn: buttons[0] };
  }
  async function stop(reason) {
    await db.set({ on: false, reason });
    display(reason);
  }
  let sent = 0;
  const advance = () => one('[data-e2e="video-switch-next-arrow"]')?.click();
  async function run() {
    if (!people.length) {
      display("请先在私信页设置分享名单");
      return;
    }
    const { on = false } = await db.get("on");
    if (!ready() || !on) return;
    display("连续筛选 · 三类 ≤ 5 分钟 · 已发 " + sent + " 次");
    const c = candidate();
    const kind = c?.kind;
    const records = kind
      ? await db.get(people.map((person) => recordKey(c.vid, person)))
      : {};
    const due = recipientsFor(c, records, people);
    if (!due.length) {
      if (!c) {
        await sleep(1800);
        if (candidate()) return;
      }
      if (ready() && !visible(panel())) advance();
      return;
    }
    const same = () => {
      const a = candidate();
      return (
        ready() &&
        a?.vid === c.vid &&
        a.kind === kind &&
        a.desc === c.desc &&
        a.movie === c.movie
      );
    };
    if (!same() || visible(panel())) return;
    const wasPlaying = !c.movie.paused;
    c.movie.pause();
    try {
      for (const i of due) {
        const person = people[i],
          name = person[0],
          key = recordKey(c.vid, person);
        if (!same()) return;
        if (!visible(panel()))
          one('[data-e2e="video-player-share"]', active())?.click();
        const target = await until(() => recipient(person));
        if (!same()) return;
        if (!target) {
          display("跳过未核实的 " + name);
          continue;
        }
        display("正在分享给 " + name);
        const time = Date.now();
        const entry = { time, kind, i, state: "pending" };
        await db.set({ [key]: entry });
        if (
          !same() ||
          recipient(person)?.btn !== target.btn ||
          !(await db.get({ on: false })).on
        ) {
          await db.remove(key);
          return;
        }
        if (!same() || recipient(person)?.btn !== target.btn)
          return stop("页面已变化，已暂停");
        target.btn.click();
        const ok = await until(
          () =>
            target.row.isConnected &&
            txt(target.row)?.split("\n").includes(name) &&
            /捎句话|已分享|已发送|分享成功/.test(txt(target.row)),
        );
        if (!ok) {
          display(name + " 回执未确认，跳过本次");
          continue;
        }
        sent++;
        entry.state = "done";
        await db.set({ [key]: entry });
        display("已分享" + kind + "给 " + name);
      }
    } finally {
      if (ready() && active()?.getAttribute("data-e2e-vid") === c.vid) {
        if (visible(panel())) {
          const btn = one('[data-e2e="video-player-share"]', active());
          for (const el of [panel(), btn])
            el?.dispatchEvent(
              new MouseEvent("mouseout", {
                bubbles: true,
                relatedTarget: document.body,
              }),
            );
        }
        if (wasPlaying) c.movie.play().catch(() => {});
        if (ready() && same()) advance();
      }
    }
  }
  db.get({ on: false, reason: "", contacts: [] }).then((s) => {
    people = s.contacts;
    enabled = s.on;
    display(enabled ? "准备筛选" : s.reason || "已暂停");
    const timer = setInterval(async () => {
      if (!chrome.runtime?.id) {
        clearInterval(timer);
        ui.remove();
        return;
      }
      ui.hidden = !onFeed();
      if (!ready() || busy) return;
      busy = true;
      try {
        await navigator.locks.request(
          "douyin-video-share-v1",
          { ifAvailable: true },
          (lock) => lock && run(),
        );
      } catch {
        if (chrome.runtime?.id) await stop("页面异常，请刷新");
      } finally {
        busy = false;
      }
    }, 1800);
  });
})();
