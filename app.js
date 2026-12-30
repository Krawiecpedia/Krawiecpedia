(function () {
  "use strict";

  const pages = Array.isArray(window.WIKI_PAGES) ? window.WIKI_PAGES : [];
  const main = document.getElementById("main-content");
  const search = document.getElementById("site-search");
  const results = document.getElementById("search-results");
  const byTitle = new Map();
  const contentPages = pages.filter(function (page) { return page.ns === 0 || page.ns === 4; });
  const namespaceNames = {
    0: "Artykuł", 2: "Użytkownik", 4: "Krawiecpedia Wiki", 6: "Plik",
    8: "MediaWiki", 10: "Szablon", 14: "Kategoria", 500: "Blog użytkownika",
    502: "Blog", 828: "Moduł"
  };

  function key(title) {
    return String(title || "").replace(/_/g, " ").trim().toLocaleLowerCase("pl");
  }

  pages.forEach(function (page) { byTitle.set(key(page.title), page); });

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (char) {
      return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[char];
    });
  }

  function route(title, section) {
    return "#page=" + encodeURIComponent(title) + (section ? "&section=" + encodeURIComponent(section) : "");
  }

  function sectionId(title) {
    return "section-" + title.toLocaleLowerCase("pl").normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function namespaceOf(page) {
    return namespaceNames[page.ns] || "Przestrzeń " + page.ns;
  }

  function formatDate(timestamp) {
    if (!timestamp) return "";
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return "";
    return "Ostatnia wersja: " + new Intl.DateTimeFormat("pl-PL", {dateStyle: "medium"}).format(date);
  }

  function linkMarkup(target, label) {
    const parts = target.split("#");
    const page = byTitle.get(key(parts[0]));
    const shown = esc(label || target.replace(/_/g, " "));
    const linkTarget = page ? route(page.title, parts[1]) : route(target);
    return '<a class="' + (page ? "wiki-link" : "broken-link") + '" href="' +
      esc(linkTarget) + '">' + shown + '</a>';
  }

  function inline(text) {
    const saved = [];
    function hold(html) {
      const marker = "\u0001" + saved.length + "\u0002";
      saved.push(html);
      return marker;
    }

    function externalLink(url, label) {
      const cleanUrl = url.replace(/[).,;]+$/, "");
      const trailing = url.slice(cleanUrl.length);
      return hold('<a href="' + esc(cleanUrl) + '" target="_blank" rel="noopener noreferrer">' +
        esc(label || "odnośnik") + "</a>" + esc(trailing));
    }

    text = text.replace(/\[(https?:\/\/[^\s\]]+)(?:\s+([^\]]+))?\]/g, function (_, url, label) {
      return externalLink(url, label && label.trim());
    });
    text = text.replace(/\[\[([^\]]+)\]\]/g, function (_, value) {
      const parts = value.split("|");
      const target = parts.shift().trim();
      const label = parts.join("|").trim() || target.split("#")[0].replace(/_/g, " ");
      if (/^(Kategoria|Category):/i.test(target)) return hold("");
      if (/^(Plik|File|Image):/i.test(target)) {
        return hold(mediaPlaceholder(target.replace(/^[^:]+:/, ""), label));
      }
      return hold(linkMarkup(target, label));
    });
    text = text.replace(/https?:\/\/[^\s<>\]]+/g, function (url) {
      return externalLink(url);
    });
    text = esc(text)
      .replace(/(?:&#39;){5}(.*?)(?:&#39;){5}/g, "<strong><em>$1</em></strong>")
      .replace(/(?:&#39;){3}(.*?)(?:&#39;){3}/g, "<strong>$1</strong>")
      .replace(/(?:&#39;){2}(.*?)(?:&#39;){2}/g, "<em>$1</em>")
      .replace(/<nowiki>([\s\S]*?)<\/nowiki>/gi, "$1")
      .replace(/&lt;br\s*\/?&gt;/gi, "<br>")
      .replace(/&lt;(\/?)(b|strong|i|em|u|s|small|big|center|sup|sub|code|h[1-6])\b[^&]*?&gt;/gi, function (tag, closing, name) {
        const mapped = name.toLowerCase() === "big" ? "strong" : name.toLowerCase() === "center" ? "span" : name.toLowerCase();
        return closing ? "</" + mapped + ">" : "<" + mapped + ">";
      })
      .replace(/&lt;\/?(?:div|span|table|tbody|thead|tr|th|td|p|gallery|ref|references|includeonly|noinclude|onlyinclude|mainpage-endcolumn)\b[^&]*?&gt;/gi, "");
    return text
      .replace(/\u0001(\d+)\u0002/g, function (_, index) { return saved[Number(index)] || ""; })
      .replace(/\u0007/g, "|");
  }

  function mediaPlaceholder(name, label) {
    return '<span class="media-placeholder"><span class="media-icon" aria-hidden="true">▧</span><strong>' +
      esc(label || name) + '</strong><span>Plik nie znajduje się w eksporcie XML</span></span>';
  }

  function templateBlock(source) {
    const parts = source.split("|");
    const name = parts.shift().trim().replace(/^#.*$/, "Funkcja wiki");
    const rows = [];
    parts.forEach(function (part) {
      const at = part.indexOf("=");
      if (at > 0) {
        rows.push("<tr><th scope=\"row\">" + esc(part.slice(0, at).trim()) +
          "</th><td>" + inline(part.slice(at + 1).trim()) + "</td></tr>");
      }
    });
    if (!rows.length) return '<div class="wiki-note">' + esc(name) + '</div>';
    return '<aside class="wiki-infobox"><table class="wiki-infobox-table"><caption>' +
      esc(name) + "</caption><tbody>" + rows.join("") + "</tbody></table></aside>";
  }

  function parseInline(text) {
    const templates = [];
    let value = String(text);
    for (let pass = 0; pass < 30 && /\{\{[^{}]*\}\}/.test(value); pass++) {
      value = value.replace(/\{\{([^{}]*)\}\}/g, function (_, source) {
        const trimmed = source.trim();
        if (/^(SITENAME|PAGENAME)$/i.test(trimmed)) {
          return trimmed.toUpperCase() === "SITENAME" ? "Krawiecpedia Wiki" : "";
        }
        if (trimmed === "!") return "\u0007";
        if (trimmed === "=") return "=";
        if (/^-\s*$/.test(trimmed)) return "";
        const token = "\u0003" + templates.length + "\u0004";
        templates.push(templateBlock(source));
        return token;
      });
    }
    let output = inline(value)
      .replace(/&lt;ref\b[^&]*?&gt;[\s\S]*?&lt;\/ref&gt;/gi, "")
      .replace(/&lt;ref\b[^&]*?\/&gt;/gi, "");
    return output.replace(/\u0003(\d+)\u0004/g, function (_, index) { return templates[Number(index)] || ""; });
  }

  function categoriesFor(page) {
    const found = [];
    const re = /\[\[(?:Kategoria|Category):([^\]|]+)(?:\|[^\]]*)?\]\]/gi;
    let match;
    while ((match = re.exec(page.text))) {
      const title = "Kategoria:" + match[1].trim();
      if (!found.some(function (item) { return key(item) === key(title); })) found.push(title);
    }
    return found.filter(function (title) { return byTitle.has(key(title)); });
  }

  function renderGallery(lines) {
    const names = lines.map(function (line) { return line.split("|")[0].trim(); }).filter(Boolean);
    if (!names.length) return "";
    return '<div class="wiki-gallery">' + names.map(function (name) { return mediaPlaceholder(name, name); }).join("") + '</div>';
  }

  function renderTable(lines) {
    let html = '<table class="wiki-table"><tbody>';
    let caption = "";
    let rowOpen = false;
    lines.forEach(function (line) {
      const trim = line.trim();
      if (trim === "|}") {
        return;
      } else if (trim.startsWith("|+")) {
        caption = "<caption>" + parseInline(trim.slice(2).replace(/^[^|]*\|/, "")) + "</caption>";
      } else if (trim.startsWith("|-")) {
        if (rowOpen) html += "</tr>";
        html += "<tr>";
        rowOpen = true;
      } else if (trim.startsWith("!")) {
        if (!rowOpen) { html += "<tr>"; rowOpen = true; }
        html += trim.slice(1).split(/!!/).map(function (cell) { return "<th>" + parseInline(cell.replace(/^[^|]*\|/, "")) + "</th>"; }).join("");
      } else if (trim.startsWith("|")) {
        if (!rowOpen) { html += "<tr>"; rowOpen = true; }
        html += trim.slice(1).split(/\|\|/).map(function (cell) { return "<td>" + parseInline(cell.replace(/^[^|]*\|/, "")) + "</td>"; }).join("");
      }
    });
    if (rowOpen) html += "</tr>";
    return html.replace("<tbody>", caption + "<tbody>") + "</tbody></table>";
  }

  function flattenTemplateLines(source) {
    let output = "";
    let index = 0;
    while (index < source.length) {
      if (source.slice(index, index + 2) !== "{{") {
        output += source[index];
        index++;
        continue;
      }
      let depth = 0;
      let end = index;
      while (end < source.length) {
        if (source.slice(end, end + 2) === "{{") {
          depth++;
          end += 2;
        } else if (source.slice(end, end + 2) === "}}") {
          depth--;
          end += 2;
          if (depth === 0) break;
        } else {
          end++;
        }
      }
      if (depth !== 0) {
        output += source.slice(index);
        break;
      }
      output += source.slice(index, end).replace(/\r?\n[ \t]*/g, " ");
      index = end;
    }
    return output;
  }

  function renderWikitext(source) {
    let text = flattenTemplateLines(String(source || "").replace(/<!--[\s\S]*?-->/g, ""));
    const blockquotes = [];
    text = text.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, function (_, body) {
      const marker = "\u0006QUOTE" + blockquotes.length + "\u0006";
      blockquotes.push(body);
      return "\n" + marker + "\n";
    });
    text = text.replace(/<gallery\b[^>]*>([\s\S]*?)<\/gallery>/gi, function (_, body) {
      return "\n\u0005GALLERY" + btoa(unescape(encodeURIComponent(body))) + "\u0005\n";
    });
    text = text.replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, "").replace(/<ref\b[^>]*\/>/gi, "");
    text = text.replace(/__[A-Z_]+__/g, "");
    const lines = text.split(/\r?\n/);
    const out = [];
    let para = [];
    let list = [];
    let table = [];

    function flushPara() {
      if (para.length) out.push("<p>" + para.map(parseInline).join("<br>") + "</p>");
      para = [];
    }
    function flushList() {
      if (!list.length) return;
      const ordered = /^[#]/.test(list[0].trim());
      const items = list.map(function (line) {
        return "<li>" + parseInline(line.trim().replace(/^[*#:;]+/, "")) + "</li>";
      }).join("");
      out.push("<" + (ordered ? "ol" : "ul") + ">" + items + "</" + (ordered ? "ol" : "ul") + ">");
      list = [];
    }
    function flushTable() {
      if (table.length) out.push(renderTable(table));
      table = [];
    }

    lines.forEach(function (raw) {
      const line = raw.trim();
      if (/^\u0005GALLERY/.test(line)) {
        flushPara(); flushList(); flushTable();
        try {
          const data = line.replace(/^\u0005GALLERY|\u0005$/g, "");
          out.push(renderGallery(decodeURIComponent(escape(atob(data))).split(/\r?\n/)));
        } catch (_) { out.push(""); }
        return;
      }
      const quoteMatch = line.match(/^\u0006QUOTE(\d+)\u0006$/);
      if (quoteMatch) {
        flushPara(); flushList(); flushTable();
        const quote = blockquotes[Number(quoteMatch[1])].replace(/\r?\n\s*/g, " ").trim();
        out.push("<blockquote>" + parseInline(quote) + "</blockquote>");
        return;
      }
      if (line.startsWith("{|")) { flushPara(); flushList(); flushTable(); table.push(line); return; }
      if (table.length) { table.push(line); if (line.startsWith("|}")) flushTable(); return; }
      if (!line || /^<\/?(?:noinclude|includeonly|onlyinclude|div|center|small|big)\b/i.test(line) || /^<mainpage-/i.test(line)) {
        flushPara(); flushList();
        return;
      }
      const heading = line.match(/^(={2,6})\s*(.*?)\s*\1\s*$/);
      if (heading) {
        flushPara(); flushList();
        const level = Math.min(heading[1].length, 4);
        const headingText = heading[2].replace(/'''|''/g, "");
        const id = sectionId(headingText);
        out.push("<h" + level + ' id="' + esc(id) + '">' + parseInline(headingText) + "</h" + level + ">");
        return;
      }
      if (/^[*#;:]+/.test(line)) { flushPara(); list.push(line); return; }
      flushList();
      if (/^----+$/.test(line)) { flushPara(); out.push("<hr>"); return; }
      para.push(line.replace(/^\s*:\s*/, ""));
    });
    flushPara(); flushList(); flushTable();
    return out.join("\n");
  }

  function tocFor(content, pageTitle) {
    const headings = Array.from(content.querySelectorAll("h2[id], h3[id], h4[id]"));
    if (!headings.length) return '<div class="table-of-contents"><strong>O tej stronie</strong><span>Archiwalna treść Krawiecpedii</span></div>';
    return '<nav class="table-of-contents" aria-label="Spis treści"><strong>Spis treści</strong>' +
      headings.map(function (heading) {
        const sub = heading.tagName !== "H2" ? " toc-sub" : "";
        return '<a class="' + sub.trim() + '" href="' + esc(route(pageTitle, heading.textContent)) + '">' + esc(heading.textContent) + '</a>';
      }).join("") + "</nav>";
  }

  function pageCategories(page) {
    const categories = categoriesFor(page);
    if (!categories.length) return "";
    return '<div class="categories" aria-label="Kategorie">' + categories.map(function (category) {
      return '<a class="category-chip" href="' + esc(route(category)) + '">' + esc(category.replace(/^Kategoria:/, "")) + '</a>';
    }).join("") + "</div>";
  }

  function membersOf(category) {
    const target = key(category.title);
    return pages.filter(function (page) {
      return page !== category && categoriesFor(page).some(function (item) { return key(item) === target; });
    });
  }

  function pageBody(page) {
    const redirect = page.text.match(/^\s*#(?:redirect|przekieruj)\s*\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/i);
    if (redirect) {
      return '<div class="wiki-note">Ta strona przekierowuje do ' + linkMarkup(redirect[1].trim(), redirect[1].trim()) + '.</div>';
    }
    if (page.ns === 6) {
      return '<div class="file-view">' + mediaPlaceholder(page.title.replace(/^Plik:/, ""), page.title.replace(/^Plik:/, "")) +
        '<p>Plik graficzny nie został dołączony do eksportu XML. Zachowano stronę pliku i jej nazwę.</p></div>' +
        (page.text ? '<div class="wiki-content">' + renderWikitext(page.text) + '</div>' : "");
    }
    if (page.ns === 14) {
      const members = membersOf(page);
      return renderWikitext(page.text) +
        '<h2>Strony w kategorii</h2>' +
        (members.length ? '<ul class="page-list">' + members.map(function (item) {
          return '<li><a href="' + esc(route(item.title)) + '">' + esc(item.title) + '<small>' + esc(namespaceOf(item)) + '</small></a></li>';
        }).join("") + "</ul>" : '<p>W eksporcie nie znaleziono stron przypisanych do tej kategorii.</p>');
    }
    if (page.ns === 10 || page.ns === 828) {
      return '<div class="wiki-note">To strona źródłowa z przestrzeni ' + esc(namespaceOf(page)) + '. Zawartość zachowano w formie tekstowej z eksportu.</div>' +
        '<pre class="source-code">' + esc(page.text || "(Ta strona nie zawierała tekstu w eksporcie.)") + "</pre>";
    }
    if (page.title === "Krawiecpedia Wiki") {
      const homepage = page.text
        .replace(/^\{\|[^\r\n]*\r?\n?/m, "")
        .replace(/^\|-[^\r\n]*\r?\n?/gm, "")
        .replace(/^!\s*[^|]*\|/gm, "")
        .replace(/^\|\}\s*$/gm, "");
      const renderedHomepage = renderWikitext(homepage);
      const image = '<figure class="homepage-image"><img src="obrazy/oswiadczenie.jpeg" alt="Oświadczenie"><figcaption>Oświadczenie</figcaption></figure>';
      return renderedHomepage.replace("</h1>", "</h1>" + image);
    }
    return renderWikitext(page.text);
  }

  function renderPage(page, section) {
    document.title = page.title + " – Krawiecpedia Wiki";
    const title = page.title.replace(/_/g, " ");
    const content = pageBody(page);
    const pageExistsTalk = byTitle.has(key("Dyskusja:" + page.title));
    const top = '<div class="breadcrumbs"><a href="' + route("Krawiecpedia Wiki") + '">Krawiecpedia Wiki</a><span>›</span><span>' + esc(namespaceOf(page)) + '</span></div>' +
      '<article class="page-card"><div class="page-topline"><span class="namespace-badge">' + esc(namespaceOf(page)) + '</span><span class="page-updated">' + esc(formatDate(page.updated)) + '</span></div>' +
      '<h1 class="page-title">' + esc(title) + '</h1><div class="page-tabs"><a class="current" href="' + esc(route(page.title)) + '">Czytaj</a>' +
      (pageExistsTalk ? '<a href="' + esc(route("Dyskusja:" + page.title)) + '">Dyskusja</a>' : '<span>Archiwum</span>') + '</div>' +
      '<div class="article-layout"><div class="wiki-content">' + content + pageCategories(page) + '</div><div class="toc-slot"></div></div></article>';
    main.innerHTML = top;
    const wikiContent = main.querySelector(".wiki-content");
    main.querySelector(".toc-slot").outerHTML = tocFor(wikiContent, page.title);
    main.focus({preventScroll: true});
    if (section) {
      const target = document.getElementById(sectionId(section));
      if (target) target.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
    }
    updateActive(page.title);
  }

  function renderBrowse() {
    document.title = "Wszystkie strony – Krawiecpedia Wiki";
    main.innerHTML = '<div class="breadcrumbs"><a href="' + route("Krawiecpedia Wiki") + '">Krawiecpedia Wiki</a><span>›</span><span>Wszystkie strony</span></div>' +
      '<section class="browse-card"><span class="namespace-badge">Archiwum</span><h1 class="page-title">Artykuły i inne strony</h1>' +
      '<p class="browse-count"></p><p class="browse-help">Eksport zawiera też techniczne wpisy MediaWiki — szablony, moduły, kategorie i opisy plików. Wybierz „Cały eksport”, aby je przeglądać.</p>' +
      '<div class="browse-toolbar"><input id="browse-filter" type="search" placeholder="Filtruj strony…"><select id="namespace-filter"><option value="content">Artykuły i strony wiki (' + contentPages.length + ')</option><option value="all">Cały eksport (' + pages.length + ')</option><optgroup label="Przestrzenie"></optgroup></select></div>' +
      '<ul id="browse-list" class="page-list"></ul></section>';
    const select = document.getElementById("namespace-filter");
    const groups = Array.from(new Set(pages.map(function (page) { return page.ns; }))).sort(function (a, b) { return a - b; });
    groups.forEach(function (ns) {
      if (ns === 0 || ns === 4) return;
      const option = document.createElement("option");
      option.value = String(ns);
      option.textContent = namespaceNames[ns] || "Przestrzeń " + ns;
      select.querySelector("optgroup").appendChild(option);
    });
    const filter = document.getElementById("browse-filter");
    function updateList() {
      const q = key(filter.value);
      const ns = select.value;
      const filtered = pages.filter(function (page) {
        const inNamespace = ns === "all" ||
          (ns === "content" ? page.ns === 0 || page.ns === 4 : String(page.ns) === ns);
        return inNamespace && (!q || key(page.title).includes(q) || key(page.text).includes(q));
      });
      document.getElementById("browse-list").innerHTML = filtered.map(function (page) {
        return '<li><a href="' + esc(route(page.title)) + '">' + esc(page.title) + '<small>' + esc(namespaceOf(page)) + '</small></a></li>';
      }).join("");
      document.querySelector(".browse-count").textContent = ns === "all"
        ? filtered.length + " z " + pages.length + " stron w eksporcie"
        : ns === "content"
          ? filtered.length + " artykułów i stron wiki"
          : filtered.length + " stron w wybranej przestrzeni";
    }
    filter.addEventListener("input", updateList);
    select.addEventListener("change", updateList);
    updateList();
    updateActive("");
  }

  function updateActive(title) {
    document.querySelectorAll(".side-link").forEach(function (link) {
      link.classList.toggle("active", link.hash === route(title));
    });
  }

  function currentRoute() {
    const hash = location.hash;
    if (hash === "#browse") return {browse: true};
    if (!hash || hash === "#") return {title: "Krawiecpedia Wiki"};
    const match = hash.match(/^#page=([^&]*)(?:&section=(.*))?$/);
    if (!match) return {title: "Krawiecpedia Wiki"};
    try { return {title: decodeURIComponent(match[1]), section: match[2] ? decodeURIComponent(match[2]) : ""}; }
    catch (_) { return {title: "Krawiecpedia Wiki"}; }
  }

  function navigate() {
    const routeInfo = currentRoute();
    if (routeInfo.browse) { renderBrowse(); return; }
    const page = byTitle.get(key(routeInfo.title));
    if (!page) {
      document.title = "Nie znaleziono strony – Krawiecpedia Wiki";
      main.innerHTML = '<div class="not-found"><h1>Nie znaleziono strony</h1><p>Strona „' + esc(routeInfo.title) + '” nie występuje w zapisanym eksporcie.</p><a href="#browse">Przeglądaj wszystkie strony</a></div>';
      return;
    }
    renderPage(page, routeInfo.section);
  }

  function renderSearch(query) {
    const q = key(query);
    if (!q) { results.hidden = true; results.innerHTML = ""; return; }
    const matches = contentPages.map(function (page) {
      const titleMatch = key(page.title).includes(q);
      const bodyMatch = !titleMatch && key(page.text).includes(q);
      return {page: page, score: titleMatch ? 0 : bodyMatch ? 1 : 3};
    }).filter(function (item) { return item.score < 3; })
      .sort(function (a, b) { return a.score - b.score || a.page.title.localeCompare(b.page.title, "pl"); })
      .slice(0, 9);
    results.innerHTML = matches.length ? matches.map(function (item) {
      return '<a class="search-result" role="option" href="' + esc(route(item.page.title)) + '">' + esc(item.page.title) +
        '<small>' + esc(namespaceOf(item.page)) + (item.score ? " · pasuje treść strony" : "") + '</small></a>';
    }).join("") : '<div class="search-empty">Brak pasujących stron w archiwum.</div>';
    results.hidden = false;
  }

  function buildSidebar() {
    const articlePages = pages.filter(function (page) { return page.ns === 0 && page.title !== "Krawiecpedia Wiki"; });
    document.getElementById("page-count").textContent = String(pages.length);
    document.getElementById("article-nav").innerHTML = articlePages.slice(0, 8).map(function (page) {
      return '<a class="side-link" href="' + esc(route(page.title)) + '">' + esc(page.title) + '</a>';
    }).join("");
  }

  if (!pages.length) {
    main.innerHTML = '<div class="not-found"><h1>Nie udało się wczytać archiwum</h1><p>Upewnij się, że plik <code>pages-data.js</code> znajduje się obok tej strony. Możesz go odtworzyć poleceniem <code>python build_site.py</code>.</p></div>';
    return;
  }
  buildSidebar();
  search.addEventListener("input", function () { renderSearch(search.value); });
  search.addEventListener("keydown", function (event) {
    if (event.key === "Escape") { results.hidden = true; search.blur(); }
    if (event.key === "Enter") {
      const first = results.querySelector(".search-result");
      if (first) { location.hash = first.hash; results.hidden = true; }
    }
  });
  document.addEventListener("click", function (event) {
    if (!event.target.closest(".search-wrap")) results.hidden = true;
  });
  window.addEventListener("hashchange", navigate);
  navigate();
}());
