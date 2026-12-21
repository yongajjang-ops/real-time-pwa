/**
 * ko-explain.js — 한국어 새 이름 + 위키백과 설명 추가 기능
 * Real Time PWA(BirdNET)의 탐지 카드에 한국어 이름과 "설명 보기" 버튼을 붙입니다.
 * 데이터: bird-ko.json (학명 -> {n: 한국어 이름, w: 한국어 위키백과 문서 제목})
 * 설명 출처: 위키백과 (CC BY-SA). 한국어 문서가 없으면 영어 위키백과로 대신합니다.
 */
(function () {
  "use strict";

  const prefix = window.PATH_PREFIX || "/";
  const list = document.getElementById("detectionsList");
  if (!list) return;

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
    let info = null;
    const attempts = [];
    if (koTitle) attempts.push(() => summaryFrom("ko", koTitle));
    attempts.push(async () => {
      const t = await koSearchTitle(sci);
      if (!t) throw new Error("none");
      return summaryFrom("ko", t);
    });
    attempts.push(() => summaryFrom("en", sci));
    if (enName) attempts.push(() => summaryFrom("en", enName));
    for (const run of attempts) {
      try { info = await run(); break; } catch (e) { /* 다음 방법 시도 */ }
    }
    if (info) cache.set(sci, info);
    return info;
  }

  function enhance(col) {
    const sci = col.dataset.species;
    if (!sci || sci.startsWith("idx-") || col.dataset.koDone) return;
    const body = col.querySelector(".card-body");
    const title = col.querySelector(".card-title");
    if (!body || !title) return; // 카드가 아직 덜 그려짐
    col.dataset.koDone = "1";

    const enName = title.textContent.trim();
    const entry = koData[sci] || {};
    if (entry.n) {
      title.textContent = entry.n;
      title.title = `${entry.n} (${enName})`;
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-sm btn-outline-primary mt-2";
    btn.textContent = "설명 보기";

    const box = document.createElement("div");
    box.className = "small mt-2 d-none";
    box.style.lineHeight = "1.5";

    btn.addEventListener("click", async () => {
      if (!box.classList.contains("d-none")) {
        box.classList.add("d-none");
        btn.textContent = "설명 보기";
        return;
      }
      box.classList.remove("d-none");
      btn.textContent = "설명 닫기";
      if (box.dataset.loaded) return;
      box.textContent = "불러오는 중…";
      await ready;
      const info = await loadInfo(sci, entry.w, enName);
      box.textContent = "";
      if (!info) {
        box.textContent = "설명을 찾지 못했어요. (인터넷 연결이 필요하거나, 위키백과에 문서가 없는 종일 수 있어요.)";
        return;
      }
      const p = document.createElement("p");
      p.className = "mb-1";
      p.textContent = info.text;
      box.appendChild(p);
      const src = document.createElement("div");
      src.className = "text-muted";
      src.style.fontSize = "0.75rem";
      if (info.url) {
        const a = document.createElement("a");
        a.href = info.url;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = info.lang === "ko" ? "위키백과(한국어)" : "위키백과(영어 원문)";
        src.append("출처: ", a);
      }
      box.appendChild(src);
      box.dataset.loaded = "1";
    });

    body.appendChild(btn);
    body.appendChild(box);
  }

  async function scan() {
    await ready;
    Array.from(list.children).forEach(enhance);
  }

  new MutationObserver(scan).observe(list, { childList: true });
  scan();
})();
