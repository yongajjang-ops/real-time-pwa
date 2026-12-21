/**
 * ko-explain.js — 탐지 카드를 "위: 새 사진 / 아래: 한국어 설명" 모양으로 바꿉니다.
 * - 카드의 사진을 위쪽에 크게 두고, 한국어 이름과 위키백과 설명을 아래에 자동으로 보여줍니다.
 * - 데이터: js/bird-ko.json (학명 -> {n: 한국어 이름, w: 한국어 위키백과 문서 제목})
 * - 설명 출처: 위키백과(CC BY-SA). 한국어 문서가 없으면 영어 위키백과로 대신합니다.
 */
(function () {
  "use strict";

  const prefix = window.PATH_PREFIX || "/";
  const list = document.getElementById("detectionsList");
  if (!list) return;

  // 카드 모양 (사진 높이는 여기서 바꾸면 됩니다)
  const PHOTO_HEIGHT = "220px";

  let koData = {};
  const ready = fetch(prefix + "js/bird-ko.json")
    .then(r => (r.ok ? r.json() : {}))
    .then(d => { koData = d || {}; })
    .catch(() => {});

  const cache = new Map(); // 학명 -> {text, url, lang}

  async function getJson(url) {
    const r = await fetch(url, { headers: { Accept: "application/json" } });
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }

  async function summaryFrom(lang, title) {
    const j = await getJson(
      `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`
    );
    if (!j.extract || j.type === "disambiguation") throw new Error("no extract");
    return {
      text: j.extract,
      url: (j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page) || "",
      lang,
    };
  }

  async function koSearchTitle(query) {
    const j = await getJson(
      "https://ko.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=1&srsearch=" +
        encodeURIComponent(query)
    );
    const hit = j && j.query && j.query.search && j.query.search[0];
    return hit ? hit.title : "";
  }

  async function loadInfo(sci, koTitle, enName) {
    if (cache.has(sci)) return cache.get(sci);
    const attempts = [];
    if (koTitle) attempts.push(() => summaryFrom("ko", koTitle));
    attempts.push(async () => {
      const t = await koSearchTitle(sci);
      if (!t) throw new Error("none");
      return summaryFrom("ko", t);
    });
    attempts.push(() => summaryFrom("en", sci));
    if (enName) attempts.push(() => summaryFrom("en", enName));
    let info = null;
    for (const run of attempts) {
      try { info = await run(); break; } catch (e) { /* 다음 방법 시도 */ }
    }
    if (info) cache.set(sci, info);
    return info;
  }

  function renderInfo(box, info, retry) {
    box.textContent = "";
    if (!info) {
      const msg = document.createElement("span");
      msg.className = "text-muted";
      msg.textContent = "설명을 불러오지 못했어요. 인터넷 연결을 확인해 주세요. ";
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-sm btn-outline-secondary ms-1";
      b.textContent = "다시 시도";
      b.addEventListener("click", retry);
      box.append(msg, b);
      return;
    }
    const p = document.createElement("p");
    p.className = "mb-1";
    p.textContent = info.text;
    box.appendChild(p);
    if (info.url) {
      const src = document.createElement("div");
      src.className = "text-muted";
      src.style.fontSize = "0.75rem";
      const a = document.createElement("a");
      a.href = info.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = info.lang === "ko" ? "위키백과(한국어)" : "위키백과(영어 원문)";
      src.append("출처: ", a);
      box.appendChild(src);
    }
  }

  function enhance(col) {
    const sci = col.dataset.species;
    if (!sci || sci.startsWith("idx-") || col.dataset.koDone) return;
    const row = col.querySelector(".card > .d-flex");
    const body = col.querySelector(".card-body");
    const title = col.querySelector(".card-title");
    if (!row || !body || !title) return; // 카드가 아직 덜 그려짐
    col.dataset.koDone = "1";

    // 1) 사진을 위로, 내용을 아래로 (가로 배치 -> 세로 배치)
    row.style.flexDirection = "column";
    const photoWrap = row.firstElementChild;
    if (photoWrap && photoWrap !== body) {
      photoWrap.style.width = "100%";
      photoWrap.style.height = PHOTO_HEIGHT;
    }
    body.style.width = "100%";

    // 2) 한국어 이름
    const enName = title.textContent.trim();
    const entry = koData[sci] || {};
    if (entry.n) {
      title.textContent = entry.n;
      title.title = `${entry.n} (${enName})`;
    }
    title.classList.remove("text-truncate");

    // 3) 설명(자동으로 불러옴)
    const box = document.createElement("div");
    box.className = "small border-top pt-2 mt-2";
    box.style.lineHeight = "1.55";
    box.textContent = "설명을 불러오는 중…";
    body.appendChild(box);

    const load = async () => {
      box.textContent = "설명을 불러오는 중…";
      await ready;
      renderInfo(box, await loadInfo(sci, (koData[sci] || {}).w, enName), load);
    };
    load();
  }

  async function scan() {
    await ready;
    Array.from(list.children).forEach(enhance);
  }

  new MutationObserver(scan).observe(list, { childList: true });
  scan();
})();
