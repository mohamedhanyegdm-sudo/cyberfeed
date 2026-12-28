/* CyberFeed — renders data/opportunities.json, search, filters, share links. */

(function () {
  "use strict";

  var LEVEL = {
    beginner: "BEGINNER",
    intermediate: "INTERMEDIATE",
    advanced: "ADVANCED",
    all: "ALL LEVELS"
  };

  var PRICE = {
    free: { label: "FREE", cls: "tag--free" },
    paid: { label: "PAID", cls: "tag--paid" },
    unknown: { label: "FEES NOT STATED", cls: "tag--unknown" }
  };

  var REGION = { egypt: "مصر", online: "أونلاين", global: "عالمي" };

  var MONTH = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

  var MONTH_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  var SOON_DAYS = 14;
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>';
  var CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  var LINK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>';

  var state = { q: "", section: "all", price: "all", region: "all", level: "all", closing: false, opening: false, newOnly: false, audience: "all" };
  var data = null;

  var el = {
    sections: document.getElementById("sections"),
    empty: document.getElementById("empty"),
    q: document.getElementById("q"),
    price: document.getElementById("price"),
    region: document.getElementById("region"),
    level: document.getElementById("level"),
    count: document.getElementById("count"),
    announce: document.getElementById("announce"),
    updated: document.getElementById("updated"),
    statTotal: document.getElementById("stat-total"),
    statFree: document.getElementById("stat-free"),
    statSoon: document.getElementById("stat-soon"),
    footCount: document.getElementById("foot-count"),
    footDate: document.getElementById("foot-date"),
    bell: document.getElementById("bell"),
    bellCount: document.getElementById("bell-count"),
    newPanel: document.getElementById("newpanel"),
    newChip: document.getElementById("new-only"),
    newCount: document.getElementById("new-count"),
    filterToggle: document.getElementById("filter-toggle"),
    filterPanel: document.getElementById("filter-panel"),
    filterCount: document.getElementById("filter-count"),
    clearFilters: document.getElementById("clear-filters")
  };

  /* ---------- helpers ---------- */

  function norm(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/\s+/g, " ")
      .trim();
  }

  function daysUntil(iso) {
    if (!iso) return null;
    var p = iso.split("-");
    var target = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.round((target - today) / 86400000);
  }

  /* 2026-12-24 -> 24 DEC */
  function dayStamp(iso) {
    var p = iso.split("-");
    return Number(p[2]) + " " + MONTH[Number(p[1]) - 1];
  }

  /* 2026-12-24 -> 24 ديسمبر */
  function dayStampAr(iso) {
    var p = iso.split("-");
    return Number(p[2]) + " " + MONTH_AR[Number(p[1]) - 1];
  }

  function itemStatus(item) {
    return item.status === "soon" ? "soon" : "open";
  }

  /* a past deadline is dropped on load, before anything renders or counts */
  function isExpired(item) {
    if (item.status === "soon") return false;
    var d = item.deadline ? daysUntil(item.deadline) : null;
    return d !== null && d < 0;
  }

  var AUD_KEY = "cyberfeed.audience.v1";
  var AUD_LABEL = { student: "للطلبة", graduate: "للخريجين", both: "", unstated: "" };
  var WORK_LABEL = { onsite: "مكتبي", remote: "ريموت", hybrid: "هجين" };

  function itemAudience(item) { return item.audience || "unstated"; }

  function audienceMatch(item) {
    if (state.audience === "all") return true;
    var a = itemAudience(item);
    if (a === "both") return true;
    return a === state.audience;
  }

  /* inside a filtered view, the entries made for that audience come first */
  function audienceRank(item) {
    if (state.audience === "all") return 0;
    var a = itemAudience(item);
    if (a === state.audience) return 0;
    return a === "both" ? 1 : 2;
  }

  function audienceItems() {
    return data.items.filter(audienceMatch);
  }

  function leftText(d) {
    if (d === 0) return "بيقفل النهاردة";
    if (d === 1) return "فاضل يوم";
    if (d === 2) return "فاضل يومين";
    if (d <= 10) return "فاضل " + d + " أيام";
    return "فاضل " + d + " يوم";
  }

  function scrollToEl(target, block) {
    if (!target) return;
    target.scrollIntoView({ block: block || "start", behavior: reduceMotion ? "auto" : "smooth" });
  }

  /* ---------- what's new: added dates, seen state, bell ---------- */

  var NEW_DAYS = 7;
  var SEEN_KEY = "cyberfeed.seen.v1";

  /* days since an ISO date; negative means it is in the future */
  function daysSince(iso) {
    var d = daysUntil(iso);
    return d === null ? null : -d;
  }

  function isNew(item) {
    var s = daysSince(item.added);
    return s !== null && s >= 0 && s <= NEW_DAYS;
  }

  function isJustOpened(item) {
    var s = daysSince(item.opened_on);
    return s !== null && s >= 0 && s <= NEW_DAYS && itemStatus(item) === "open";
  }

  function freshItems() {
    var out = [];
    var seen = {};
    data.items.forEach(function (i) {
      if (!(isNew(i) || isJustOpened(i))) return;
      if (seen[i.id]) return;
      seen[i.id] = 1;
      out.push(i);
    });
    return out.sort(function (a, b) {
      return String(b.added || b.opened_on || "").localeCompare(String(a.added || a.opened_on || ""));
    });
  }

  function readSeen() {
    try {
      var raw = window.localStorage.getItem(SEEN_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function writeSeen(ids) {
    try { window.localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(-500))); } catch (e) {}
  }

  function unseenFresh() {
    var seen = readSeen();
    return freshItems().filter(function (i) { return seen.indexOf(i.id) === -1; });
  }

  function badge(n, nodeRef) {
    if (!nodeRef) return;
    nodeRef.textContent = n > 99 ? "99+" : String(n);
    nodeRef.hidden = n === 0;
  }

  function renderBadges() {
    var n = unseenFresh().length;
    badge(n, el.bellCount);
    badge(n, el.newCount);
    if (el.bell) el.bell.classList.toggle("has-new", n > 0);
    if (el.newChip) el.newChip.classList.toggle("has-new", n > 0);
  }

  function renderNewPanel() {
    var box = el.newPanel;
    if (!box) return;
    box.innerHTML = "";

    var head = node("div", "np__head");
    head.appendChild(node("b", null, "الجديد"));
    head.appendChild(node("span", "np__when", (data.site && data.site.updated_label) || ""));
    box.appendChild(head);

    var fresh = freshItems();
    if (!fresh.length) {
      box.appendChild(node("p", "np__empty", "مفيش جديد من آخر مرة."));
      return;
    }

    var groups = [
      ["فرص جديدة", fresh.filter(isNew)],
      ["كانت هتفتح قريب · فتحت", fresh.filter(isJustOpened)]
    ];

    groups.forEach(function (g) {
      var list = g[1];
      if (!list.length) return;
      var sec = node("div", "np__group");
      sec.appendChild(node("div", "np__label", g[0]));
      var ul = node("ul", "np__list");
      list.slice(0, 5).forEach(function (item) {
        var li = node("li");
        var a = node("a", "np__item");
        a.href = "#" + item.id;
        a.appendChild(node("span", "np__name", item.title));
        a.appendChild(node("span", "np__prov", item.provider));
        a.addEventListener("click", function () { closePanel(); });
        li.appendChild(a);
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      if (list.length > 5) sec.appendChild(node("div", "np__more", "و" + (list.length - 5) + " كمان"));
      box.appendChild(sec);
    });

    var all = node("button", "np__all", "شوف كل الجديد");
    all.type = "button";
    all.addEventListener("click", function () {
      state.newOnly = true;
      state.closing = false;
      state.opening = false;
      syncControls();
      render();
      closePanel();
      var board = document.getElementById("board");
      if (board) board.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    });
    box.appendChild(all);
  }

  function markFreshSeen() {
    var seen = readSeen();
    freshItems().forEach(function (i) { if (seen.indexOf(i.id) === -1) seen.push(i.id); });
    writeSeen(seen);
    renderBadges();
  }

  var panelOpen = false;

  function openPanel() {
    if (!el.newPanel) return;
    renderNewPanel();
    el.newPanel.hidden = false;
    panelOpen = true;
    if (el.bell) el.bell.setAttribute("aria-expanded", "true");
    markFreshSeen();
    document.addEventListener("click", onDocClick, true);
    document.addEventListener("keydown", onPanelKey, true);
  }

  function closePanel() {
    if (!el.newPanel || !panelOpen) return;
    el.newPanel.hidden = true;
    panelOpen = false;
    if (el.bell) el.bell.setAttribute("aria-expanded", "false");
    document.removeEventListener("click", onDocClick, true);
    document.removeEventListener("keydown", onPanelKey, true);
  }

  function onDocClick(e) {
    if (el.newPanel.contains(e.target) || (el.bell && el.bell.contains(e.target))) return;
    closePanel();
  }

  function onPanelKey(e) {
    if (e.key === "Escape") { closePanel(); if (el.bell) el.bell.focus(); }
  }

  function bindNew() {
    if (el.bell) {
      el.bell.addEventListener("click", function (e) {
        e.stopPropagation();
        if (panelOpen) closePanel(); else openPanel();
      });
    }
    if (el.newChip) {
      el.newChip.addEventListener("click", function () {
        state.newOnly = !state.newOnly;
        if (state.newOnly) { state.closing = false; state.opening = false; }
        syncControls();
        render();
      });
    }
  }

  function matches(item) {
    if (!audienceMatch(item)) return false;
    if (state.section !== "all" && item.section !== state.section) return false;
    if (state.price !== "all" && (item.section === "job" || item.price !== state.price)) return false;
    if (state.region !== "all" && item.region !== state.region) return false;
    if (state.level !== "all" && item.level !== state.level && item.level !== "all") return false;
    if (state.newOnly && !(isNew(item) || isJustOpened(item))) return false;
    if (state.closing) {
      var ds = item.deadline ? daysUntil(item.deadline) : null;
      if (itemStatus(item) !== "open" || ds === null || ds > SOON_DAYS) return false;
    }
    if (state.opening && itemStatus(item) !== "soon") return false;
    if (state.q) {
      var hay = norm([item.title, item.provider, item.track, item.suits, item.fits, item.gain, item.certificate, item.price_note, item.duration, item.rating_note, item.audience_note, item.workplace_note].join(" "));
      var words = norm(state.q).split(" ").filter(Boolean);
      for (var i = 0; i < words.length; i++) {
        if (hay.indexOf(words[i]) === -1) return false;
      }
    }
    return true;
  }

  function sortItems(items) {
    return items.slice().sort(function (a, b) {
      var rank = { open: 0, soon: 1 };
      var ra = rank[itemStatus(a)], rb = rank[itemStatus(b)];
      if (ra !== rb) return ra - rb;
      var aa = audienceRank(a), ab = audienceRank(b);
      if (aa !== ab) return aa - ab;
      var da = a.deadline ? daysUntil(a.deadline) : null;
      var db = b.deadline ? daysUntil(b.deadline) : null;
      if (da === null && db === null) return 0;
      if (da === null) return 1;
      if (db === null) return -1;
      return da - db;
    });
  }

  function node(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function pad(n) { return n < 10 ? "0" + n : String(n); }

  /* ---------- URL state ---------- */

  function readUrl() {
    try {
      var p = new URLSearchParams(window.location.search);
      var sec = p.get("section");
      if (sec && ["courses", "internships", "ctf", "job"].indexOf(sec) !== -1) state.section = sec;
      var aud = p.get("aud");
      if (aud && ["all", "student", "graduate"].indexOf(aud) !== -1) state.audience = aud;
      var pr = p.get("price");
      if (pr && ["free", "paid", "unknown"].indexOf(pr) !== -1) state.price = pr;
      var rg = p.get("region");
      if (rg && ["egypt", "online", "global"].indexOf(rg) !== -1) state.region = rg;
      var lvl = p.get("level");
      if (lvl && ["beginner", "intermediate", "advanced"].indexOf(lvl) !== -1) state.level = lvl;
      var q = p.get("q");
      if (q) state.q = q;
      if (p.get("closing") === "1") state.closing = true;
      if (p.get("opening") === "1") state.opening = true;
      if (p.get("new") === "1") state.newOnly = true;
    } catch (e) { /* keep defaults */ }
  }

  function writeUrl() {
    try {
      var p = new URLSearchParams();
      if (state.section !== "all") p.set("section", state.section);
      if (state.audience !== "all") p.set("aud", state.audience);
      if (state.price !== "all") p.set("price", state.price);
      if (state.region !== "all") p.set("region", state.region);
      if (state.level !== "all") p.set("level", state.level);
      if (state.q) p.set("q", state.q);
      if (state.closing) p.set("closing", "1");
      if (state.opening) p.set("opening", "1");
      if (state.newOnly) p.set("new", "1");
      var qs = p.toString();
      window.history.replaceState(null, "", (qs ? "?" + qs : window.location.pathname) + (window.location.hash || ""));
    } catch (e) { /* ignore */ }
  }

  function shareUrl(item) {
    return window.location.href.split("#")[0].split("?")[0] + "#" + item.id;
  }

  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
    done();
  }

  /* ---------- card ---------- */

  function card(item, index) {
    var li = node("li", "card");
    li.id = item.id;

    var main = node("div", "card__main");
    var aside = node("div", "card__aside");
    var detailNodes = [];

    var top = node("div", "card__top");
    var tags = node("div", "card__tags");

    var dlDays = item.deadline ? daysUntil(item.deadline) : null;
    var status = itemStatus(item);
    var opening = status === "soon";

    if (isJustOpened(item)) {
      tags.appendChild(node("span", "tag tag--opened", "فتحت"));
    } else if (isNew(item)) {
      tags.appendChild(node("span", "tag tag--new", "جديد"));
    } else if (opening) {
      li.className += " is-soon-open";
      tags.appendChild(node("span", "tag tag--opening", "هتفتح قريب"));
    } else if (dlDays !== null && dlDays <= 7) {
      tags.appendChild(node("span", "tag tag--soon", "CLOSES SOON"));
    } else if (!item.deadline && item.badge) {
      tags.appendChild(node("span", "tag tag--" + (item.badge.kind || "capacity"), item.badge.text));
    }

    if (item.section === "job") {
      if (item.workplace) tags.appendChild(node("span", "tag tag--ar tag--work", WORK_LABEL[item.workplace] || item.workplace));
    } else {
      var price = PRICE[item.price] || PRICE.unknown;
      tags.appendChild(node("span", "tag " + price.cls, price.label));
    }
    var audLabel = AUD_LABEL[itemAudience(item)];
    if (audLabel) tags.appendChild(node("span", "tag tag--ar tag--aud", audLabel));
    if (item.region && REGION[item.region]) {
      tags.appendChild(node("span", "tag tag--ar tag--region", REGION[item.region]));
    }

    top.appendChild(tags);
    top.appendChild(node("span", "card__idx", pad(index + 1)));
    main.appendChild(top);

    var h3 = node("h3", "card__title");
    var link = node("a", null, item.title);
    link.href = item.apply_url || item.url;
    link.target = "_blank";
    link.rel = "noopener";
    h3.appendChild(link);
    main.appendChild(h3);

    var provider = node("p", "card__provider");
    provider.appendChild(node("b", null, item.provider));
    if (item.price_note) provider.appendChild(document.createTextNode("  ·  " + item.price_note));
    main.appendChild(provider);

    if (item.track) {
      var trackLine = node("p", "card__track");
      trackLine.appendChild(node("span", null, "المسار"));
      trackLine.appendChild(node("b", null, item.track));
      detailNodes.push(trackLine);
    }

    var dlLine = node("p", "card__deadline");
    if (opening) {
      dlLine.className += " is-opening";
      dlLine.appendChild(node("span", "card__deadline-dot"));
      dlLine.appendChild(node("b", null, "هتفتح قريب"));
      dlLine.appendChild(node("span", "card__deadline-left", "· " + (item.soon_note || "الموعد مش معلن")));
    } else if (item.deadline) {
      if (dlDays <= 7) dlLine.className += " is-soon";
      dlLine.appendChild(node("span", "card__deadline-dot"));
      dlLine.appendChild(node("b", null, "بيقفل " + dayStampAr(item.deadline)));
      dlLine.appendChild(node("span", "card__deadline-left", "· " + leftText(dlDays)));
    } else {
      dlLine.className += " is-none";
      dlLine.appendChild(node("span", null, "مش معلن"));
      dlLine.appendChild(node("span", "card__deadline-hint", "· الجهة مش كاتبة تاريخ قفل"));
    }
    main.appendChild(dlLine);

    if (isJustOpened(item)) {
      var openedLine = node("p", "card__opened");
      openedLine.appendChild(node("span", "card__opened-dot"));
      openedLine.appendChild(node("b", null, "كانت هتفتح قريب · فتحت"));
      openedLine.appendChild(node("span", "card__opened-left", "· " + dayStampAr(item.opened_on)));
      main.appendChild(openedLine);
    }

    var copy = node("div", "card__copy");
    [["إيه هي", item.suits], ["تنفع لمين", item.fits]].forEach(function (row) {
      if (!row[1]) return;
      var line = node("p", "card__line");
      line.appendChild(node("span", "card__line-label", row[0]));
      line.appendChild(node("span", "card__line-text", row[1]));
      copy.appendChild(line);
    });
    if (copy.childNodes.length) main.appendChild(copy);

    if (item.rating) {
      var rate = node("div", "card__rating");
      rate.setAttribute("aria-label", "تقييم " + item.rating + " من 5");
      var bars = node("div", "card__bars");
      bars.setAttribute("aria-hidden", "true");
      for (var ri = 1; ri <= 5; ri++) bars.appendChild(node("i", ri <= item.rating ? "on" : null));
      rate.appendChild(bars);
      rate.appendChild(node("span", "card__score", item.rating + "/5"));
      if (item.rating_note) rate.appendChild(node("span", "card__rate-note", item.rating_note));
      aside.appendChild(rate);
    }

    var facts = node("dl", "card__facts");
    var isJob = item.section === "job";
    var rows = isJob
      ? [["WORK", WORK_LABEL[item.workplace] || "مش معلن", false], ["REQUIRES", item.certificate, false], ["LEVEL", LEVEL[item.level] || "—", true]]
      : [["DURATION", item.duration, false], ["CERT", item.certificate, false], ["LEVEL", LEVEL[item.level] || "—", true]];
    rows.forEach(function (row) {
        var box = node("div");
        box.appendChild(node("dt", null, row[0]));
        box.appendChild(node("dd", row[2] ? "is-mono" : null, row[1]));
        facts.appendChild(box);
      });
    detailNodes.push(facts);

    var foot = node("div", "card__foot");

    var side = node("div", "card__side");
    var actions = node("div", "card__actions");

    var open = node("a", "btn btn--line");
    open.href = item.apply_url || item.url;
    open.target = "_blank";
    open.rel = "noopener";
    open.innerHTML = "<span>OPEN</span>" + ARROW;

    var share = node("button", "btn btn--ghost");
    share.type = "button";
    share.innerHTML = LINK_ICON + "<span>COPY LINK</span>";
    share.setAttribute("aria-label", "نسخ لينك " + item.title);
    share.addEventListener("click", function () {
      copyText(shareUrl(item), function () {
        var label = share.querySelector("span");
        label.textContent = "COPIED";
        share.classList.add("is-copied");
        window.setTimeout(function () {
          label.textContent = "COPY LINK";
          share.classList.remove("is-copied");
        }, 1600);
      });
    });

    actions.appendChild(open);
    actions.appendChild(share);
    side.appendChild(actions);

    /* details toggle + collapsed panel: everything a card does not need up front */
    var panelId = "details-" + item.id;
    var toggle = node("button", "card__toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-controls", panelId);
    toggle.setAttribute("aria-label", "التفاصيل — " + item.title);
    toggle.innerHTML = "<span>التفاصيل</span>" + CHEV;

    var panel = node("div", "card__details");
    panel.id = panelId;
    panel.setAttribute("aria-hidden", "true");
    var panelInner = node("div", "card__details-inner");

    if (item.details) {
      item.details.forEach(function (row) {
        var dl = node("p", "card__line");
        dl.appendChild(node("span", "card__line-label", row.k));
        dl.appendChild(node("span", "card__line-text", row.v));
        panelInner.appendChild(dl);
      });
    }
    if (item.gain) {
      var gainLine = node("p", "card__line");
      gainLine.appendChild(node("span", "card__line-label", "بتاخد إيه"));
      gainLine.appendChild(node("span", "card__line-text", item.gain));
      panelInner.appendChild(gainLine);
    }
    detailNodes.forEach(function (n) { panelInner.appendChild(n); });
    panelInner.appendChild(node("div", "card__verified", "VERIFIED " + dayStamp(item.verified)));
    panel.appendChild(panelInner);

    function setExpanded(open) {
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      panel.setAttribute("aria-hidden", open ? "false" : "true");
      if (reduceMotion) {
        panel.classList.toggle("is-open", open);
        panel.style.maxHeight = open ? "none" : "0px";
        return;
      }
      if (open) {
        panel.classList.add("is-open");
        panel.style.maxHeight = panelInner.offsetHeight + "px";
        panel.addEventListener("transitionend", function onOpenEnd(e) {
          if (e.propertyName !== "max-height") return;
          panel.removeEventListener("transitionend", onOpenEnd);
          if (toggle.getAttribute("aria-expanded") === "true") panel.style.maxHeight = "none";
        });
      } else {
        panel.style.maxHeight = panelInner.offsetHeight + "px";
        void panel.offsetHeight;
        panel.classList.remove("is-open");
        panel.style.maxHeight = "0px";
      }
    }

    toggle.addEventListener("click", function () {
      setExpanded(toggle.getAttribute("aria-expanded") !== "true");
    });

    foot.appendChild(toggle);
    foot.appendChild(side);
    li.appendChild(main);
    if (aside.childNodes.length) li.appendChild(aside);
    li.appendChild(foot);
    li.appendChild(panel);
    return li;
  }

  /* ---------- motion ---------- */

  var revealObserver = null;

  function observeReveals() {
    var nodes = document.querySelectorAll(".reveal:not(.in)");
    if (reduceMotion || !("IntersectionObserver" in window)) {
      Array.prototype.forEach.call(nodes, function (n) { n.classList.add("in"); });
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            revealObserver.unobserve(entry.target);
          }
        });
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
    }
    Array.prototype.forEach.call(nodes, function (n) { revealObserver.observe(n); });
  }

  /* ---------- render ---------- */

  function render() {
    el.sections.innerHTML = "";
    var shown = 0;

    var byId = {};
    data.sections.forEach(function (s) { byId[s.id] = s; });
    var order = data.sections.map(function (s) { return s.id; });
    if (state.audience === "graduate" && byId.job) {
      order = ["job"].concat(order.filter(function (id) { return id !== "job"; }));
    }

    order.forEach(function (id, oi) {
      var section = byId[id];
      if (!section) return;
      var items = sortItems(data.items.filter(function (item) {
        return item.section === section.id && matches(item);
      }));
      if (!items.length) return;
      shown += items.length;

      var wrap = node("section", "section reveal");
      var head = node("div", "section__head");
      head.appendChild(node("span", "section__index", pad(oi + 1)));
      head.appendChild(node("h2", "section__title", section.title));
      head.appendChild(node("span", "section__hint", section.hint));
      head.appendChild(node("span", "section__count", pad(items.length) + " ITEMS"));
      wrap.appendChild(head);

      var counter = 0;
      var buildList = function (arr) {
        var list = node("ul", "cards");
        arr.forEach(function (item) {
          var c = card(item, counter);
          c.style.setProperty("--i", Math.min(counter, 8));
          counter++;
          list.appendChild(c);
        });
        return list;
      };

      var openItems = items.filter(function (i) { return itemStatus(i) === "open"; });
      var soonItems = items.filter(function (i) { return itemStatus(i) === "soon"; });

      if (openItems.length) wrap.appendChild(buildList(openItems));
      if (soonItems.length) {
        wrap.appendChild(node("div", "cards__label cards__label--ar", "هتفتح قريب"));
        wrap.appendChild(buildList(soonItems));
      }
      el.sections.appendChild(wrap);
    });

    el.empty.hidden = shown > 0;
    el.count.innerHTML = "SHOWING <b>" + shown + "</b> / " + audienceItems().length;
    el.announce.textContent = shown + " فرصة متاحة ظاهرة";
    syncFilterBadge();
    observeReveals();
    writeUrl();
  }

  function stats() {
    var pool = audienceItems();
    var free = pool.filter(function (i) { return i.price === "free"; }).length;
    var soon = pool.filter(function (i) {
      var d = daysUntil(i.deadline);
      return d !== null && d >= 0 && d <= 14;
    }).length;
    var openCount = pool.filter(function (i) { return itemStatus(i) === "open"; }).length;
    el.statTotal.textContent = openCount;
    el.statFree.textContent = free;
    el.statSoon.textContent = soon;
    el.updated.textContent = "LAST UPDATE " + data.site.updated_at.split("-").reverse().join(".");
    var heroUpd = document.getElementById("hero-updated");
    if (heroUpd) heroUpd.textContent = data.site.updated_label || data.site.updated_at;
    el.footCount.textContent = openCount + " OPEN / " + pool.length + " TOTAL";
    el.footDate.textContent = "VERIFIED " + data.site.updated_at;

    var bySection = {};
    data.sections.forEach(function (s) { bySection[s.id] = 0; });
    pool.forEach(function (i) { if (bySection[i.section] != null) bySection[i.section]++; });
    [["cl-courses", bySection.courses], ["cl-internships", bySection.internships], ["cl-job", bySection.job], ["cl-ctf", bySection.ctf]].forEach(function (pair) {
      var n = document.getElementById(pair[0]);
      var v = pair[1] || 0;
      if (n) n.textContent = (v < 10 ? "0" : "") + v;
    });
  }

  /* ---------- events ---------- */

  function syncControls() {
    el.q.value = state.q;
    el.price.value = state.price;
    el.region.value = state.region;
    el.level.value = state.level;
    Array.prototype.forEach.call(document.querySelectorAll(".chip[data-section]"), function (c) {
      c.setAttribute("aria-pressed", String(c.getAttribute("data-section") === state.section));
    });
    var closingChip = document.getElementById("closing-soon");
    if (closingChip) closingChip.setAttribute("aria-pressed", String(!!state.closing));
    var openingChip = document.getElementById("opening-soon");
    if (openingChip) openingChip.setAttribute("aria-pressed", String(!!state.opening));
    if (el.newChip) el.newChip.setAttribute("aria-pressed", String(!!state.newOnly));
    Array.prototype.forEach.call(document.querySelectorAll(".chip[data-audience]"), function (c) {
      c.setAttribute("aria-pressed", String(c.getAttribute("data-audience") === state.audience));
    });
  }

  /* filters hidden behind one control: badge + slide panel */
  function activeFilterCount() {
    var n = 0;
    if (state.section !== "all") n++;
    if (state.price !== "all") n++;
    if (state.region !== "all") n++;
    if (state.level !== "all") n++;
    if (state.closing) n++;
    if (state.opening) n++;
    if (state.newOnly) n++;
    return n;
  }

  function syncFilterBadge() {
    if (!el.filterToggle) return;
    var n = activeFilterCount();
    el.filterToggle.classList.toggle("is-active", n > 0);
    el.filterToggle.setAttribute("aria-label", n > 0 ? "فلترة — " + n + " فلتر شغال" : "فلترة");
    if (el.filterCount) {
      el.filterCount.textContent = n;
      el.filterCount.hidden = n === 0;
    }
    if (el.clearFilters) el.clearFilters.hidden = n === 0;
  }

  function bindFiltersPanel() {
    if (!el.filterToggle || !el.filterPanel) return;
    var panel = el.filterPanel;
    var inner = panel.querySelector(".filters__panel-inner");

    function setOpen(open) {
      el.filterToggle.setAttribute("aria-expanded", open ? "true" : "false");
      panel.setAttribute("aria-hidden", open ? "false" : "true");
      if (open) panel.removeAttribute("inert"); else panel.setAttribute("inert", "");
      if (reduceMotion) {
        panel.classList.toggle("is-open", open);
        panel.style.maxHeight = open ? "none" : "0px";
        return;
      }
      if (open) {
        panel.classList.add("is-open");
        panel.style.maxHeight = inner.offsetHeight + "px";
        panel.addEventListener("transitionend", function onOpenEnd(e) {
          if (e.propertyName !== "max-height") return;
          panel.removeEventListener("transitionend", onOpenEnd);
          if (el.filterToggle.getAttribute("aria-expanded") === "true") panel.style.maxHeight = "none";
        });
      } else {
        panel.style.maxHeight = inner.offsetHeight + "px";
        void panel.offsetHeight;
        panel.classList.remove("is-open");
        panel.style.maxHeight = "0px";
      }
    }

    el.filterToggle.addEventListener("click", function () {
      setOpen(el.filterToggle.getAttribute("aria-expanded") !== "true");
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && el.filterToggle.getAttribute("aria-expanded") === "true") {
        setOpen(false);
        el.filterToggle.focus();
      }
    });
  }

  function bind() {
    Array.prototype.forEach.call(document.querySelectorAll(".chip[data-audience]"), function (chip) {
      chip.addEventListener("click", function () {
        state.audience = chip.getAttribute("data-audience");
        try { window.localStorage.setItem(AUD_KEY, state.audience); } catch (e) {}
        syncControls();
        stats();
        render();
        renderBadges();
        var label = state.audience === "graduate" ? "فرص الخريجين" : state.audience === "student" ? "فرص الطلبة" : "كل الفرص";
        el.announce.textContent = label + ": " + audienceItems().length + " فرصة";
      });
    });

    el.q.addEventListener("input", function () {
      state.q = el.q.value;
      render();
    });

    el.q.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { el.q.value = ""; state.q = ""; render(); }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "/" && document.activeElement !== el.q) {
        e.preventDefault();
        el.q.focus();
      }
    });

    Array.prototype.forEach.call(document.querySelectorAll(".chip[data-section]"), function (chip) {
      chip.addEventListener("click", function () {
        state.section = chip.getAttribute("data-section");
        syncControls();
        render();
      });
    });

    var closingChip = document.getElementById("closing-soon");
    if (closingChip) {
      closingChip.addEventListener("click", function () {
        state.closing = !state.closing;
        if (state.closing) state.opening = false;
        syncControls();
        render();
      });
    }

    var openingChip = document.getElementById("opening-soon");
    if (openingChip) {
      openingChip.addEventListener("click", function () {
        state.opening = !state.opening;
        if (state.opening) state.closing = false;
        syncControls();
        render();
      });
    }

    el.price.addEventListener("change", function () {
      state.price = el.price.value;
      render();
    });

    el.region.addEventListener("change", function () {
      state.region = el.region.value;
      render();
    });

    el.level.addEventListener("change", function () {
      state.level = el.level.value;
      render();
    });
  }

  function focusHash() {
    var id = window.location.hash.replace("#", "");
    if (!id) return;
    if (!data.items.some(function (i) { return i.id === id; })) return;
    state = { q: "", section: "all", price: "all", region: "all", level: "all", closing: false, opening: false, newOnly: false, audience: state.audience };
    syncControls();
    render();
    var target = document.getElementById(id);
    if (target) window.setTimeout(function () { scrollToEl(target, "center"); }, 60);
  }

  function resetAllFilters() {
    state.q = ""; state.section = "all"; state.price = "all"; state.region = "all"; state.level = "all";
    state.closing = false; state.opening = false; state.newOnly = false; state.audience = "all";
    try { window.localStorage.setItem(AUD_KEY, "all"); } catch (e) {}
    var q = document.getElementById("q"); if (q) q.value = "";
    ["price", "region", "level"].forEach(function (id) {
      var sel = document.getElementById(id); if (sel) sel.value = "all";
    });
    syncControls();
    stats();
    render();
    renderBadges();
    return q;
  }

  var resetBtn = document.getElementById("reset-filters");
  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      var q = resetAllFilters();
      if (q) q.focus();
    });
  }

  var clearBtn = document.getElementById("clear-filters");
  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      resetAllFilters();
    });
  }

  fetch("data/opportunities.json", { cache: "no-store" })
    .then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(function (json) {
      json.items = (json.items || []).filter(function (i) { return !isExpired(i); });
      data = json;
      try {
        var savedAud = window.localStorage.getItem(AUD_KEY);
        if (savedAud && ["all", "student", "graduate"].indexOf(savedAud) !== -1) state.audience = savedAud;
      } catch (e) {}
      stats();
      readUrl();
      syncControls();
      render();
      renderBadges();
      bind();
      bindNew();
      bindFiltersPanel();
      focusHash();
      window.addEventListener("hashchange", focusHash);
    })
    .catch(function (err) {
      el.empty.hidden = false;
      el.empty.innerHTML = "<b>البيانات ما اتحملتش</b><span>افتح الصفحة من لينك منشور أو من سيرفر محلي، مش بالدبل كليك على الملف. (" + err.message + ")</span>";
      el.count.textContent = "—";
    });
})();

/* CyberFeed — hero network sphere: three clusters linked to one centre node. */
(function () {
  "use strict";

  var canvas = document.getElementById("sphere");
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext("2d");
  var root = document.documentElement;
  var cs = getComputedStyle(root);
  var TAU = Math.PI * 2;

  function varColor(name, fallback) {
    var v = cs.getPropertyValue(name).trim();
    return v || fallback;
  }

  var COLORS = [
    varColor("--c-courses", "#7c5cff"),
    varColor("--c-internships", "#e05cc8"),
    varColor("--c-job", "#ffcf6b"),
    varColor("--c-ctf", "#7fd8ff")
  ];
  var CENTER_COLOR = "#f4f5f6";

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var narrow = window.matchMedia("(max-width: 720px)").matches;

  var PER = narrow ? 34 : 54;
  var nodes = [];
  var edges = [];
  var px, py, pd, len;

  function build() {
    nodes.length = 0;
    edges.length = 0;
    var dirs = [[0.96, -0.3, 0.26], [-0.92, 0.16, 0.3], [0.62, 0.72, -0.3], [0.0, -0.99, 0.2]];
    var hubs = [];
    var C = 1.2;   // cluster centre distance from origin
    var R = 0.86;   // cluster blob radius

    dirs.forEach(function (d, ci) {
      var l = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
      var ox = d[0] / l * C, oy = d[1] / l * C, oz = d[2] / l * C;
      var hub = nodes.length;
      hubs.push(hub);
      nodes.push({ x: ox, y: oy, z: oz, c: ci });

      var start = nodes.length;
      var GA = Math.PI * (3 - Math.sqrt(5));
      for (var i = 0; i < PER; i++) {
        var yy = 1 - (i / (PER - 1)) * 2;
        var rad = Math.sqrt(Math.max(0, 1 - yy * yy));
        var th = GA * i;
        var jitter = 0.94 + Math.random() * 0.12;
        nodes.push({
          x: ox + Math.cos(th) * rad * R * jitter,
          y: oy + yy * R * jitter,
          z: oz + Math.sin(th) * rad * R * jitter,
          c: ci
        });
      }

      for (var m = start; m < nodes.length; m++) {
        if (Math.random() < 0.3) edges.push(m, hub);
        var best = -1, second = -1, bd = 1e9, bd2 = 1e9;
        for (var n = start; n < nodes.length; n++) {
          if (n === m) continue;
          var dx = nodes[m].x - nodes[n].x, dy = nodes[m].y - nodes[n].y, dz = nodes[m].z - nodes[n].z;
          var dd = dx * dx + dy * dy + dz * dz;
          if (dd < bd) { bd2 = bd; second = best; bd = dd; best = n; }
          else if (dd < bd2) { bd2 = dd; second = n; }
        }
        if (best > -1) edges.push(m, best);
        if (second > -1) edges.push(m, second);
      }
    });

    var center = nodes.length;
    nodes.push({ x: 0, y: 0, z: 0, c: -1 });
    hubs.forEach(function (h) { edges.push(h, center); });
    edges.push(hubs[0], hubs[1], hubs[1], hubs[2], hubs[2], hubs[0]);

    len = nodes.length;
    px = new Float32Array(len);
    py = new Float32Array(len);
    pd = new Float32Array(len);
  }

  var w = 0, h = 0, cx = 0, cy = 0, scale = 1, dpr = 1;
  var glowGrad = null, coreGrad = null;

  /* the field is sized to the whole hero box, not to a box of its own */
  function resize() {
    var box = canvas.parentNode.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(240, box.width);
    h = Math.max(240, box.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (w <= 720) {
      cx = w * 0.5;
      cy = h * 0.34;
      scale = Math.max(w * 0.5, 180);
    } else {
      cx = w * 0.3;
      cy = h * 0.5;
      scale = Math.max(h * 0.44, w * 0.2);
    }

    glowGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(90, scale * 2.4));
    glowGrad.addColorStop(0, "rgba(124, 92, 255, 0.18)");
    glowGrad.addColorStop(0.55, "rgba(124, 92, 255, 0.05)");
    glowGrad.addColorStop(1, "rgba(124, 92, 255, 0)");

    coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(26, scale * 0.5));
    coreGrad.addColorStop(0, "rgba(244, 245, 246, 0.55)");
    coreGrad.addColorStop(0.35, "rgba(167, 139, 250, 0.22)");
    coreGrad.addColorStop(1, "rgba(167, 139, 250, 0)");
  }

  var focus = -1;
  var angle = 0.6;
  var running = false;
  var rafId = 0;
  var visible = true;

  function draw() {
    ctx.clearRect(0, 0, w, h);

    if (glowGrad) {
      ctx.globalAlpha = focus === -1 ? 1 : 1.25;
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }

    var cosY = Math.cos(angle), sinY = Math.sin(angle);
    var tilt = 0.22 + Math.sin(angle * 0.42) * 0.12;
    var cosX = Math.cos(tilt), sinX = Math.sin(tilt);

    for (var i = 0; i < len; i++) {
      var n = nodes[i];
      var x = n.x * cosY - n.z * sinY;
      var z = n.x * sinY + n.z * cosY;
      var y = n.y * cosX - z * sinX;
      var z2 = n.y * sinX + z * cosX;
      var persp = 6 / (6 + z2);
      px[i] = cx + x * persp * scale;
      py[i] = cy + y * persp * scale;
      pd[i] = persp;
    }

    // edges, three depth buckets per cluster
    var buckets = [[0, 0.16], [1, 0.24], [2, 0.34]];
    for (var b = 0; b < 3; b++) {
      for (var ci = 0; ci < 3; ci++) {
        var alpha = buckets[b][1];
        if (focus === -1) { alpha *= 1; }
        else if (focus === ci) { alpha *= 2.1; }
        else { alpha *= 0.3; }
        ctx.beginPath();
        var any = false;
        for (var e = 0; e < edges.length; e += 2) {
          var a = edges[e], c2 = edges[e + 1];
          if (nodes[a].c !== ci) continue;
          var depth = Math.min(pd[a], pd[c2]);
          var bucket = depth < 0.94 ? 0 : depth < 1.14 ? 1 : 2;
          if (bucket !== b) continue;
          ctx.moveTo(px[a], py[a]);
          ctx.lineTo(px[c2], py[c2]);
          any = true;
        }
        if (!any) continue;
        ctx.strokeStyle = COLORS[ci];
        ctx.globalAlpha = alpha;
        ctx.lineWidth = b === 2 ? 0.85 : 0.6;
        ctx.stroke();
      }
    }

    // nodes: back half then front half, per cluster
    for (var pass = 0; pass < 2; pass++) {
      for (var cj = 0; cj < 3; cj++) {
        var base = pass === 0 ? 0.3 : 0.92;
        if (focus !== -1) base = focus === cj ? (pass === 0 ? 0.55 : 1) : base * 0.28;
        ctx.beginPath();
        var drew = false;
        for (var k = 0; k < len; k++) {
          var nd = nodes[k];
          if (nd.c !== cj) continue;
          var front = pd[k] >= 1.0;
          if ((pass === 1) !== front) continue;
          var r = Math.max(0.9, pd[k] * 1.7);
          ctx.moveTo(px[k] + r, py[k]);
          ctx.arc(px[k], py[k], r, 0, TAU);
          drew = true;
        }
        if (!drew) continue;
        ctx.fillStyle = COLORS[cj];
        ctx.globalAlpha = base;
        ctx.fill();
      }
    }

    // node cores: a small bright centre in every node
    ctx.beginPath();
    for (var q = 0; q < len; q++) {
      if (nodes[q].c === -1) continue;
      var rr = Math.max(0.55, pd[q] * 0.75);
      ctx.moveTo(px[q] + rr, py[q]);
      ctx.arc(px[q], py[q], rr, 0, TAU);
    }
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.globalAlpha = 0.6;
    ctx.fill();

    // centre node: inner light + core
    var ci2 = len - 1;
    if (coreGrad) {
      ctx.save();
      ctx.translate(px[ci2] - cx, py[ci2] - cy);
      ctx.globalAlpha = 1;
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(26, scale * 0.6), 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(px[ci2], py[ci2], Math.max(2.4, pd[ci2] * 3.6), 0, TAU);
    ctx.fillStyle = CENTER_COLOR;
    ctx.globalAlpha = 1;
    ctx.fill();

    ctx.globalAlpha = 1;
    fadeEdges();
  }

  /* dissolve the field in the last stretch before every hero edge, so it never ends on a cut */
  function fadeEdges() {
    var d = Math.max(58, Math.min(scale * 0.36, Math.min(w, h) * 0.22));
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    var ramps = [
      [0, 0, 0, d, 0, 0, w, d],                  /* top */
      [0, h, 0, h - d, 0, h - d, w, d],          /* bottom */
      [0, 0, d, 0, 0, 0, d, h],                  /* left */
      [w, 0, w - d, 0, w - d, 0, d, h]           /* right */
    ];
    for (var i = 0; i < ramps.length; i++) {
      var r = ramps[i];
      var g = ctx.createLinearGradient(r[0], r[1], r[2], r[3]);
      g.addColorStop(0, "rgba(0, 0, 0, 1)");
      g.addColorStop(0.32, "rgba(0, 0, 0, 0.72)");
      g.addColorStop(0.68, "rgba(0, 0, 0, 0.26)");
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(r[4], r[5], r[6], r[7]);
    }
    ctx.restore();
  }

  function loop() {
    if (!running) return;
    angle += 0.0022;
    draw();
    rafId = window.requestAnimationFrame(loop);
  }

  function start() {
    if (running || reduced) return;
    running = true;
    rafId = window.requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function setFocus(next) {
    focus = next;
    labels.forEach(function (lbl) {
      lbl.classList.toggle("is-active", Number(lbl.getAttribute("data-cluster")) === next);
    });
    if (!running) draw();
  }

  var labels = Array.prototype.slice.call(document.querySelectorAll(".clabel"));

  labels.forEach(function (lbl) {
    var idx = Number(lbl.getAttribute("data-cluster"));
    lbl.addEventListener("mouseenter", function () { if (!narrow) setFocus(idx); });
    lbl.addEventListener("focus", function () { setFocus(idx); });
    lbl.addEventListener("click", function () {
      setFocus(focus === idx ? -1 : idx);
    });
  });

  var labelsBox = document.querySelector(".stage__labels");
  if (labelsBox) {
    labelsBox.addEventListener("mouseleave", function () { if (!narrow) setFocus(-1); });
  }

  build();
  resize();
  draw();

  if (window.ResizeObserver) {
    new ResizeObserver(function () { resize(); draw(); }).observe(canvas.parentNode);
  } else {
    window.addEventListener("resize", function () { resize(); draw(); });
  }

  if (!reduced) {
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible && !document.hidden) start(); else stop();
      }, { threshold: 0.05 }).observe(canvas);
    } else {
      start();
    }
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop(); else if (visible) start();
    });
    // slow self-cycle so the sphere explains itself without a pointer
    if (narrow) {
      var step = 0;
      window.setInterval(function () {
        if (!visible || document.hidden) return;
        step = (step + 1) % 4;
        setFocus(step === 3 ? -1 : step);
      }, 3800);
    }
  }
})();

/* CyberFeed — hero utility buttons. */
(function () {
  "use strict";
  var shareBtn = document.getElementById("share-site");
  var jumpSearch = document.getElementById("jump-search");
  var jumpBoard = document.getElementById("jump-board");

  if (shareBtn) {
    shareBtn.addEventListener("click", function () {
      var url = window.location.href.split("#")[0];
      var label = shareBtn.querySelector("span");
      var done = function () {
        if (!label) return;
        label.textContent = "COPIED";
        shareBtn.classList.add("is-copied");
        window.setTimeout(function () {
          label.textContent = "COPY LINK";
          shareBtn.classList.remove("is-copied");
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, done);
      } else {
        done();
      }
    });
  }

  if (jumpSearch) {
    jumpSearch.addEventListener("click", function () {
      var q = document.getElementById("q");
      if (!q) return;
      scrollToEl(q, "center");
      window.setTimeout(function () { q.focus(); }, 220);
    });
  }

  if (jumpBoard) {
    jumpBoard.addEventListener("click", function () {
      var board = document.getElementById("board");
      if (board) scrollToEl(board, "start");
    });
  }
})();


/* CyberFeed — faint drifting monospace fragments behind the page. */
(function () {
  "use strict";
  var cv = document.getElementById("bg-code");
  if (!cv || !cv.getContext) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var ctx = cv.getContext("2d");
  var frags = [
    "0x7f3a9c", "GET /admin 200", "401 Unauthorized", "sha256:9f2c…", "/etc/passwd",
    "nmap -sV", "TLS 1.3", "CVE-2026-1187", "POST /login", "200 OK",
    "ssh -i key.pem", "0xdeadbeef", "/var/log/auth.log", "403 Forbidden", "payload 0x41",
    "SELECT * FROM users", "traceroute", "AES-256-GCM"
  ];
  var items = [];
  var w = 0, h = 0, dpr = 1, timer = 0, running = false;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = window.innerWidth;
    h = window.innerHeight;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  }

  function seed() {
    items.length = 0;
    var count = w < 720 ? 9 : 16;
    for (var i = 0; i < count; i++) {
      items.push({
        t: frags[Math.floor(Math.random() * frags.length)],
        x: Math.random() * w,
        y: Math.random() * h,
        s: 0.10 + Math.random() * 0.16,
        a: 0.05 + Math.random() * 0.05,
        f: 9 + Math.round(Math.random() * 3)
      });
    }
  }

  function tick() {
    if (!running) return;
    ctx.clearRect(0, 0, w, h);
    ctx.textBaseline = "top";
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      it.y -= it.s;
      if (it.y < -14) { it.y = h + 10; it.x = Math.random() * w; }
      ctx.font = it.f + "px " + '"JetBrainsMono", ui-monospace, monospace';
      ctx.fillStyle = "rgba(167, 139, 250, " + it.a + ")";
      ctx.fillText(it.t, it.x, it.y);
    }
  }

  function start() {
    if (running) return;
    running = true;
    timer = window.setInterval(tick, 110);
  }

  function stop() {
    running = false;
    window.clearInterval(timer);
  }

  resize();
  start();
  window.addEventListener("resize", function () { resize(); }, { passive: true });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stop(); else start();
  });
})();
