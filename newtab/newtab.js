(function () {
  const browserApi = window.browser || window.chrome;
  const form = document.getElementById("address-form");
  const input = document.getElementById("address-input");
  const suggestionsEl = document.getElementById("suggestions");
  const suggestionsToggle = document.getElementById("suggestions-toggle");
  const weatherCard = document.getElementById("weather-card");
  const weatherTemp = document.getElementById("weather-temp");
  const weatherDesc = document.getElementById("weather-desc");
  const weatherIcon = document.getElementById("weather-icon");
  const weatherQuery = document.getElementById("weather-query");
  const weatherApply = document.getElementById("weather-apply");
  const weatherRegionLabel = document.getElementById("weather-region-label");
  const clockTime = document.getElementById("clock-time");
  const clockDate = document.getElementById("clock-date");
  const clockDay = document.getElementById("clock-day");
  const hotTabForm = document.getElementById("hot-tab-form");
  const hotTabList = document.getElementById("hot-tab-list");
  const hotAddButton = document.getElementById("hot-add-button");
  const hotModal = document.getElementById("hot-modal");
  const hotModalForm = document.getElementById("hot-modal-form");
  const hotModalUrl = document.getElementById("hot-modal-url");
  const hotModalIcon = document.getElementById("hot-modal-icon");
  const hotModalLabel = document.getElementById("hot-modal-label");
  const hotModalClose = document.getElementById("hot-modal-close");
  const hotModalCancel = document.getElementById("hot-modal-cancel");
  const customizeButton = document.getElementById("customize-button");
  const customizeModal = document.getElementById("customize-modal");
  const customizeForm = document.getElementById("customize-form");
  const customizeClose = document.getElementById("customize-close");
  const customizeCancel = document.getElementById("customize-cancel");
  const customizeClear = document.getElementById("customize-clear");
  const cssListEl = document.getElementById("custom-css-list");
  const cssAddBtn = document.getElementById("custom-css-add");
  const cssExportBtn = document.getElementById("custom-css-export");
  const cssImportInput = document.getElementById("custom-css-import");
  let editingHotTabId = null;
  let draggingHotTabId = null;
  let dropIndex = null;

  function insertionIndexFromPoint(x, y) {
    if (!hotTabList) return 0;
    const children = Array.from(hotTabList.children);
    if (!children.length) return 0;
    let best = children.length;
    let bestDist = Infinity;
    children.forEach((child, idx) => {
      const r = child.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const dist = Math.abs(x - cx);
      if (dist < bestDist) {
        bestDist = dist;
        best = x < cx ? idx : idx + 1;
      }
    });
    return Math.max(0, Math.min(best, children.length));
  }
  const todoForm = document.getElementById("todo-form");
  const todoInput = document.getElementById("todo-input");
  const todoList = document.getElementById("todo-list");
  const completedList = document.getElementById("completed-list");
  const toggleCompletedBtn = document.getElementById("toggle-completed");

  const SUGGEST_ENDPOINT = "https://suggestqueries.google.com/complete/search?client=firefox&q=%s";
  const STORAGE_KEYS = {
    todos: "firetab.todos",
    completedVisible: "firetab.todos.completedVisible",
    region: "firetab.weather.region",
    hotTabs: "firetab.hottabs",
    customStyles: "firetab.customStyles",
  };
  let suggestTimer = null;
  let suggestions = [];
  let highlightIndex = -1;
  let clearTimer = null;
  let renderTimers = [];
  let isClearing = false;
  let todos = [];
  let showCompleted = false;
  let hotTabs = [];
  let customStyles = [];

  function focusSearch() {
    if (!input) return;
    const attempts = [0, 80, 180, 320, 600];
    attempts.forEach((delay) => {
      setTimeout(() => {
        if (document.visibilityState === "visible") {
          input.focus({ preventScroll: true });
          input.select();
        }
      }, delay);
    });
  }

  window.addEventListener("focus", focusSearch);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") focusSearch();
  });

  // --- Clock ---
  function updateClock() {
    const now = new Date();
    const time = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const date = now.toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" });
    const day = now.toLocaleDateString([], { weekday: "long" });
    if (clockTime) clockTime.textContent = time;
    if (clockDate) clockDate.textContent = date;
    if (clockDay) clockDay.textContent = day;
  }

  // --- Weather ---
  function weatherThemeFromCode(code) {
    if (code === 0) return "clear";
    if ([1, 2, 3].includes(code)) return "clouds";
    if ([45, 48].includes(code)) return "fog";
    if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67].includes(code)) return "rain";
    if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
    if ([95, 96, 99].includes(code)) return "storm";
    return "clouds";
  }

  function weatherIconFromCode(code) {
    if (code === 0) return "☀️";
    if ([1, 2, 3].includes(code)) return "🌤️";
    if ([45, 48].includes(code)) return "🌫️";
    if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67].includes(code)) return "🌧️";
    if ([71, 73, 75, 77, 85, 86].includes(code)) return "❄️";
    if ([95, 96, 99].includes(code)) return "⛈️";
    return "☁️";
  }

  function applyWeatherTheme(theme) {
    if (!weatherCard) return;
    const classes = ["weather-clear", "weather-clouds", "weather-rain", "weather-snow", "weather-fog", "weather-storm"];
    weatherCard.classList.remove(...classes);
    weatherCard.classList.add(`weather-${theme}`);
  }

  async function fetchLocationSuggestion(query) {
    try {
      const url = `https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(query)}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`Suggest HTTP ${res.status}`);
      const data = await res.json();
      const items = Array.isArray(data) && Array.isArray(data[1]) ? data[1] : [];
      return items[0] || null;
    } catch (err) {
      console.warn("Location suggestion failed", err);
      return null;
    }
  }

  async function fetchWeather(region) {
    if (!weatherTemp || !weatherDesc) return;
    const target = region;
    weatherTemp.textContent = "…";
    weatherDesc.textContent = "Loading...";
    if (weatherIcon) weatherIcon.textContent = "-";
    if (weatherRegionLabel) weatherRegionLabel.textContent = target?.label || "--";

    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${target.lat}&longitude=${target.lon}&current_weather=true`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`Weather HTTP ${res.status}`);
      const data = await res.json();
      const cw = data.current_weather;
      if (!cw) throw new Error("No current weather");
      const temp = Math.round(cw.temperature);
      const descMap = {
        clear: "Clear",
        clouds: "Clouds",
        fog: "Fog",
        rain: "Rain",
        snow: "Snow",
        storm: "Storm",
      };
      const theme = weatherThemeFromCode(cw.weathercode);
      weatherTemp.textContent = `${temp}°C`;
      weatherDesc.textContent = `${descMap[theme] || "Weather"} • ${cw.windspeed.toFixed(0)} km/h wind`;
      if (weatherIcon) weatherIcon.textContent = weatherIconFromCode(cw.weathercode);
      if (weatherRegionLabel) weatherRegionLabel.textContent = target.label || "--";
      applyWeatherTheme(theme);
      localStorage.setItem(STORAGE_KEYS.region, JSON.stringify(target));
    } catch (err) {
      console.warn("Weather fetch failed", err);
      weatherTemp.textContent = "--";
      weatherDesc.textContent = "Weather unavailable";
      if (weatherIcon) weatherIcon.textContent = "☁️";
      if (weatherRegionLabel) weatherRegionLabel.textContent = "--";
      applyWeatherTheme("clouds");
    }
  }

  async function geocodePlace(query) {
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en&format=json`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`Geocode HTTP ${res.status}`);
      const data = await res.json();
      if (!data.results || !data.results.length) throw new Error("No geocode results");
      const place = data.results[0];
      return {
        id: `custom-${place.id || `${place.latitude},${place.longitude}`}`,
        label: `${place.name}${place.country ? `, ${place.country}` : ""}`,
        lat: place.latitude,
        lon: place.longitude,
      };
    } catch (err) {
      console.warn("Geocode failed", err, "for query", query);
      return null;
    }
  }

  // --- Todos ---
  function loadTodos() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.todos);
      todos = raw ? JSON.parse(raw) : [];
    } catch (e) {
      todos = [];
    }
    try {
      const vis = localStorage.getItem(STORAGE_KEYS.completedVisible);
      showCompleted = vis === "true";
    } catch (e) {
      showCompleted = false;
    }
  }

  function saveTodos() {
    localStorage.setItem(STORAGE_KEYS.todos, JSON.stringify(todos));
    localStorage.setItem(STORAGE_KEYS.completedVisible, String(showCompleted));
  }

  // --- Hot Tabs ---
  function loadHotTabs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.hotTabs);
      hotTabs = raw ? JSON.parse(raw) : [];
    } catch (e) {
      hotTabs = [];
    }
    let mutated = false;
    hotTabs = hotTabs.map((t) => {
      if (!t.id) {
        mutated = true;
        const gen = crypto.randomUUID ? crypto.randomUUID() : `hot-${Date.now()}-${Math.random().toString(16).slice(2)}`;
        return { ...t, id: gen };
      }
      return t;
    });
    if (mutated) saveHotTabs();
  }

  function saveHotTabs() {
    localStorage.setItem(STORAGE_KEYS.hotTabs, JSON.stringify(hotTabs));
  }

  function loadCustomBg() {
    try {
    } catch (e) {
    // ignore
    }
  }

  function loadCustomStyles() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.customStyles);
      if (raw) customStyles = JSON.parse(raw);
    } catch (e) {
      // ignore
    }
    if (!Array.isArray(customStyles)) customStyles = [];
    if (!customStyles.length) {
      customStyles.push({ enabled: true, css: "", name: "Block 1" });
    }
  }

  function saveCustomStyles() {
    localStorage.setItem(STORAGE_KEYS.customStyles, JSON.stringify(customStyles));
  }

  function applyCustomStyles() {
    let css = "";
    customStyles.forEach((entry) => {
      if (entry && entry.enabled && entry.css && entry.css.trim()) {
        css += `${entry.css}\n`;
      }
    });
    let styleEl = document.getElementById("custom-style-block");
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "custom-style-block";
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = css;
  }

  function renderCustomCssList() {
    if (!customizeModal || !cssListEl) return;
    if (!Array.isArray(customStyles)) customStyles = [];
    if (!customStyles.length) customStyles.push({ enabled: true, css: "", name: "Block 1" });
    cssListEl.innerHTML = "";
    customStyles.forEach((entry, idx) => {
      if (!entry.name) entry.name = `Block ${idx + 1}`;
      const wrapper = document.createElement("div");
      wrapper.className = "custom-css-item";

      const head = document.createElement("div");
      head.className = "item-head";

      const nameSpan = document.createElement("span");
      nameSpan.className = "item-name";
      nameSpan.textContent = entry.name || `CSS block ${idx + 1}`;

      const nameEditWrap = document.createElement("div");
      nameEditWrap.className = "name-edit";
      nameEditWrap.style.display = "none";

      const nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.className = "name-input";
      nameInput.value = entry.name || `CSS block ${idx + 1}`;

      const nameSave = document.createElement("button");
      nameSave.type = "button";
      nameSave.className = "name-save";
      nameSave.textContent = "✓";

      const enterEdit = () => {
        nameEditWrap.style.display = "flex";
        nameSpan.style.display = "none";
        nameInput.focus();
        nameInput.select();
      };

      const exitEdit = (save) => {
        if (save) {
          entry.name = nameInput.value || entry.name || `CSS block ${idx + 1}`;
          nameSpan.textContent = entry.name;
        }
        nameEditWrap.style.display = "none";
        nameSpan.style.display = "";
      };

      nameSpan.addEventListener("dblclick", enterEdit);
      nameSave.addEventListener("click", () => exitEdit(true));
      nameInput.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          exitEdit(true);
        } else if (ev.key === "Escape") {
          ev.preventDefault();
          exitEdit(false);
        }
      });

      nameEditWrap.appendChild(nameInput);
      nameEditWrap.appendChild(nameSave);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove-css";
      remove.textContent = "Remove";
      remove.addEventListener("click", () => {
        customStyles.splice(idx, 1);
        renderCustomCssList();
      });
      head.appendChild(nameSpan);
      head.appendChild(nameEditWrap);
      head.appendChild(remove);

      const toggleRow = document.createElement("label");
      toggleRow.className = "field-row";
      const label = document.createElement("span");
      label.textContent = "Enabled";
      const toggle = document.createElement("label");
      toggle.className = "toggle mini-toggle";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = !!entry.enabled;
      input.addEventListener("change", () => {
        entry.enabled = input.checked;
      });
      const slider = document.createElement("span");
      slider.className = "slider";
      toggle.appendChild(input);
      toggle.appendChild(slider);
      toggleRow.appendChild(label);
      toggleRow.appendChild(toggle);

      const textarea = document.createElement("textarea");
      textarea.className = "custom-css-textarea";
      textarea.value = entry.css || "";
      textarea.rows = 3;
      const syncHeight = () => {
        textarea.style.height = "auto";
        textarea.style.height = `${textarea.scrollHeight}px`;
      };
      textarea.addEventListener("keydown", (ev) => {
        if (ev.key === "Tab") {
          ev.preventDefault();
          const start = textarea.selectionStart;
          const end = textarea.selectionEnd;
          const val = textarea.value;
          textarea.value = `${val.substring(0, start)}  ${val.substring(end)}`;
          textarea.selectionStart = textarea.selectionEnd = start + 2;
          entry.css = textarea.value;
          syncHeight();
        }
      });
      textarea.addEventListener("input", () => {
        entry.css = textarea.value;
        syncHeight();
      });

      wrapper.appendChild(head);
      wrapper.appendChild(toggleRow);
      wrapper.appendChild(textarea);
      cssListEl.appendChild(wrapper);
      // Defer to ensure layout is ready before measuring
      requestAnimationFrame(syncHeight);
    });
  }

  function faviconCandidates(rawUrl) {
    try {
      const u = new URL(rawUrl.includes("://") ? rawUrl : `https://${rawUrl}`);
      const host = u.hostname;
      const parts = host.split(".");
      const registrable = parts.length >= 2 ? parts.slice(-2).join(".") : host;
      return [
        `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(host)}`,
        `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(registrable)}`,
        "https://www.google.com/s2/favicons?sz=64&domain=example.com",
      ];
    } catch (e) {
      return ["https://www.google.com/s2/favicons?sz=64&domain=example.com"];
    }
  }

  function attachFavicon(imgEl, url) {
    const attempts = faviconCandidates(url);
    let idx = 0;

    const fallback = () => {
      if (!imgEl.isConnected) return;
      const skull = document.createElement("div");
      skull.textContent = "💀";
      skull.style.fontSize = "1.4rem";
      skull.style.lineHeight = "1";
      skull.style.width = imgEl.width ? `${imgEl.width}px` : "36px";
      skull.style.height = imgEl.height ? `${imgEl.height}px` : "36px";
      skull.style.display = "flex";
      skull.style.alignItems = "center";
      skull.style.justifyContent = "center";
      skull.style.borderRadius = "50%";
      imgEl.replaceWith(skull);
    };

    const tryNext = () => {
      if (idx >= attempts.length) {
        fallback();
        return;
      }
      imgEl.src = attempts[idx++];
    };

    let timer = null;
    const startTimer = () => {
      timer = setTimeout(() => {
        tryNext();
      }, 2500);
    };

    imgEl.onload = () => {
      if (timer) clearTimeout(timer);
      if (imgEl.naturalWidth === 0) {
        tryNext();
      }
    };

    imgEl.onerror = () => {
      if (timer) clearTimeout(timer);
      tryNext();
    };

    tryNext();
    startTimer();
  }

  function renderHotTabs() {
    if (!hotTabList) return;
    const prevRects = new Map();
    Array.from(hotTabList.children).forEach((node) => {
      const key = node.dataset.key;
      if (key) prevRects.set(key, node.getBoundingClientRect());
    });

    hotTabList.innerHTML = "";
    hotTabs.forEach((tab, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hot-tab";
      btn.classList.add("hot-enter");
      setTimeout(() => btn.classList.remove("hot-enter"), 200);
      btn.dataset.key = tab.id;
      btn.draggable = true;
      btn.style.opacity = "1";
      btn.style.transform = "translate(0,0)";

      const label = document.createElement("div");
      label.className = "hot-label";
      label.textContent = tab.label || tab.url.replace(/^https?:\/\//, "");

      const img = document.createElement("img");
      img.alt = tab.label || tab.url;
      if (tab.icon) {
        img.src = tab.icon;
        img.onerror = () => attachFavicon(img, tab.url);
        img.onload = () => {
          if (img.naturalWidth === 0) attachFavicon(img, tab.url);
        };
      } else {
        attachFavicon(img, tab.url);
      }

      btn.addEventListener("click", () => {
        browserApi.tabs.update({ url: tab.url });
      });
      btn.addEventListener("auxclick", (ev) => {
        if (ev.button === 1 && browserApi.tabs.create) {
          ev.preventDefault();
          browserApi.tabs.create({ url: tab.url });
        }
      });

      // Drag events
      btn.addEventListener("dragstart", (e) => {
        draggingHotTabId = tab.id;
        btn.classList.add("dragging");
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", tab.id);
          e.dataTransfer.setDragImage(btn, btn.clientWidth / 2, btn.clientHeight / 2);
        }
      });

      btn.addEventListener("dragend", () => {
        draggingHotTabId = null;
        btn.classList.remove("dragging");
        Array.from(hotTabList.children).forEach((el) => el.classList.remove("drop-target"));
      });

      btn.addEventListener("dragover", (e) => {
        e.preventDefault();
        if (!draggingHotTabId || draggingHotTabId === tab.id) return;
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        const children = Array.from(hotTabList.children);
        const targetIdx = children.indexOf(btn);
        dropIndex = targetIdx;
        children.forEach((el) => el.classList.remove("drop-target"));
        btn.classList.add("drop-target");
      });

      btn.addEventListener("dragleave", () => {
        btn.classList.remove("drop-target");
      });

      btn.addEventListener("drop", (e) => {
        e.preventDefault();
        btn.classList.remove("drop-target");
        if (!draggingHotTabId || dropIndex === null) return;
        const from = hotTabs.findIndex((t) => t.id === draggingHotTabId);
        let to = dropIndex;
        if (from >= 0 && to >= 0) {
          const [item] = hotTabs.splice(from, 1);
          if (from < to) to -= 1;
          hotTabs.splice(to, 0, item);
          saveHotTabs();
          renderHotTabs();
        }
        dropIndex = null;
      });

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "hot-remove";
      removeBtn.textContent = "×";
      removeBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        btn.classList.add("hot-leave");
        setTimeout(() => {
          hotTabs = hotTabs.filter((t) => t.id !== tab.id);
          saveHotTabs();
          renderHotTabs();
        }, 180);
      });

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "hot-edit";
      editBtn.setAttribute("aria-label", "Edit hot tab");
      editBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm2.92 1.33h-.85v-.85l8.32-8.32.85.85-8.32 8.32zM20.71 7.04a1.003 1.003 0 000-1.42l-2.34-2.34a1.003 1.003 0 00-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z"></path>
      </svg>`;
      editBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        editingHotTabId = tab.id;
        if (hotModalUrl) hotModalUrl.value = tab.url;
        if (hotModalLabel) hotModalLabel.value = tab.label || "";
        if (hotModalIcon) hotModalIcon.value = tab.icon || "";
        if (hotModal) hotModal.hidden = false;
        if (hotModalUrl) {
          hotModalUrl.focus();
          hotModalUrl.select();
        }
      });

      btn.appendChild(img);
      btn.appendChild(label);
      btn.appendChild(editBtn);
      btn.appendChild(removeBtn);
      hotTabList.appendChild(btn);

      const prev = prevRects.get(tab.id);
      if (prev) {
        const next = btn.getBoundingClientRect();
        const dx = prev.left - next.left;
        const dy = prev.top - next.top;
        if (dx !== 0 || dy !== 0) {
          btn.style.transform = `translate(${dx}px, ${dy}px)`;
          requestAnimationFrame(() => {
            btn.style.transition = "transform 260ms ease, opacity 180ms ease";
            btn.style.transform = "translate(0, 0)";
          });
        }
      }
    });
  }

  function addHotTab(url, label, icon) {
    const trimmed = (url || "").trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    } catch (err) {
      return;
    }
    const cleanUrl = parsed.toString();
    const entry = {
      id: crypto.randomUUID ? crypto.randomUUID() : `hot-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      url: cleanUrl,
      label: label && label.trim() ? label.trim() : parsed.hostname,
      createdAt: Date.now(),
      icon: icon && icon.trim() ? icon.trim() : null,
    };
    if (editingHotTabId) {
      hotTabs = hotTabs.map((t) => (t.id === editingHotTabId ? { ...entry, id: editingHotTabId, createdAt: t.createdAt } : t));
      editingHotTabId = null;
    } else {
      hotTabs.unshift(entry);
    }
    saveHotTabs();
    renderHotTabs();
  }

  function openHotModal() {
    if (!hotModal) return;
    hotModal.hidden = false;
    editingHotTabId = null;
    if (hotModalUrl) hotModalUrl.value = "";
    if (hotModalIcon) hotModalIcon.value = "";
    if (hotModalLabel) hotModalLabel.value = "";
    if (hotModalUrl) {
      hotModalUrl.focus();
      hotModalUrl.select();
    }
  }

  function closeHotModal() {
    if (!hotModal) return;
    hotModal.hidden = true;
  }

  function renderTodos() {
    if (!todoList || !completedList) return;
    todoList.innerHTML = "";
    completedList.innerHTML = "";

    const active = todos.filter((t) => t.status === "active");
    const done = todos.filter((t) => t.status === "done");

    active.forEach((task) => {
      const li = document.createElement("li");
      li.className = "todo-item";
      const head = document.createElement("div");
      head.className = "todo-head";
      const text = document.createElement("div");
      text.className = "todo-text";
      text.textContent = task.text;
      const action = document.createElement("button");
      action.className = "todo-action";
      action.textContent = "Done";
      action.addEventListener("click", () => completeTask(task.id));
      head.appendChild(text);
      head.appendChild(action);
      const meta = document.createElement("div");
      meta.className = "todo-meta";
      meta.textContent = new Date(task.createdAt).toLocaleString();
      li.appendChild(head);
      li.appendChild(meta);
      todoList.appendChild(li);
    });

    done.forEach((task) => {
      const li = document.createElement("li");
      li.className = "todo-item";
      const head = document.createElement("div");
      head.className = "todo-head";
      const text = document.createElement("div");
      text.className = "todo-text";
      text.textContent = task.text;
      const action = document.createElement("button");
      action.className = "todo-action";
      action.textContent = "Undo";
      action.addEventListener("click", () => undoTask(task.id));
      head.appendChild(text);
      head.appendChild(action);
      const meta = document.createElement("div");
      meta.className = "todo-meta";
      const created = new Date(task.createdAt).toLocaleString();
      const completed = task.completedAt ? new Date(task.completedAt).toLocaleString() : "";
      meta.textContent = `${created}${completed ? ` → ${completed}` : ""}`;
      li.appendChild(head);
      li.appendChild(meta);
      completedList.appendChild(li);
    });

    completedList.hidden = !showCompleted;
    completedList.style.display = showCompleted ? "flex" : "none";
    if (toggleCompletedBtn) {
      toggleCompletedBtn.textContent = showCompleted ? "Hide completed" : "Show completed";
    }
  }

  function addTask(text) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const task = {
      id: crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      text: trimmed,
      status: "active",
      createdAt: Date.now(),
      completedAt: null,
    };
    todos.unshift(task);
    saveTodos();
    renderTodos();
  }

  function completeTask(id) {
    todos = todos.map((t) => (t.id === id ? { ...t, status: "done", completedAt: Date.now() } : t));
    saveTodos();
    renderTodos();
  }

  function undoTask(id) {
    todos = todos.map((t) => (t.id === id ? { ...t, status: "active", completedAt: null } : t));
    saveTodos();
    renderTodos();
  }

  function isProbablyUrl(value) {
    if (!value) return false;
    if (/\s/.test(value)) return false; // spaces → search

    // Treat as URL if it has a scheme or a dot (domain or TLD)
    const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value);
    const hasDot = value.includes(".");
    return hasScheme || hasDot;
  }

  async function handleNavigation(rawValue, openInNewTab = false) {
    const value = rawValue.trim();
    if (!value) return;

    try {
      if (isProbablyUrl(value)) {
        const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value);
        const url = hasScheme ? value : `https://${value}`;
        if (openInNewTab && browserApi.tabs.create) {
          await browserApi.tabs.create({ url });
        } else {
          await browserApi.tabs.update({ url });
        }
      } else {
        const encoded = encodeURIComponent(value);
        const url = `https://www.google.com/search?q=${encoded}`;
        if (openInNewTab && browserApi.tabs.create) {
          await browserApi.tabs.create({ url });
        } else {
          await browserApi.tabs.update({ url });
        }
      }
      clearSuggestions();
    } catch (err) {
      console.error("Navigation failed", err);
    }
  }

  function clearSuggestions(animated = true, onDone) {
    highlightIndex = -1;
    suggestions = [];
    if (!suggestionsEl) return;

    if (renderTimers.length) {
      renderTimers.forEach((id) => clearTimeout(id));
      renderTimers = [];
    }

    if (clearTimer) {
      clearTimeout(clearTimer);
      clearTimer = null;
    }

    const children = Array.from(suggestionsEl.children);
    if (animated && children.length) {
      isClearing = true;
      children.forEach((el, idx) => {
        const delay = (children.length - 1 - idx) * 25; // bottom-to-top
        el.classList.remove("is-entering");
        el.classList.add("is-leaving");
        el.style.animationDelay = `${delay}ms`;
      });
      const duration = 140;
      const total = duration + (children.length - 1) * 25 + 60;
      clearTimer = setTimeout(() => {
        suggestionsEl.innerHTML = "";
        suggestionsEl.hidden = true;
        isClearing = false;
        if (onDone) onDone();
      }, total);
    } else {
      suggestionsEl.innerHTML = "";
      suggestionsEl.hidden = true;
      isClearing = false;
      if (onDone) onDone();
    }
  }

  function renderSuggestions(items) {
    if (!suggestionsEl) return;
    if (!items.length) {
      clearSuggestions();
      return;
    }

    const nextItems = items.slice(0, 8);
    const render = () => {
      highlightIndex = -1;
      suggestions = nextItems;
      if (renderTimers.length) {
        renderTimers.forEach((id) => clearTimeout(id));
        renderTimers = [];
      }

      suggestionsEl.innerHTML = "";
      suggestionsEl.hidden = true;

      nextItems.forEach((text, idx) => {
        const timerId = setTimeout(() => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "suggestion is-entering";
          button.textContent = text;
          button.style.animationDelay = `${idx * 25}ms`; // top-to-bottom stagger
          button.addEventListener("mouseenter", () => setActive(idx));
          button.addEventListener("click", (ev) => {
            if (input) {
              input.value = text;
              const openNew = ev.shiftKey;
              clearSuggestions();
              handleNavigation(text, openNew);
            }
          });
          button.addEventListener("auxclick", (ev) => {
            if (ev.button === 1) {
              if (input) input.value = text;
              clearSuggestions();
              handleNavigation(text, true);
            }
          });
          suggestionsEl.appendChild(button);
          suggestionsEl.hidden = false;
        }, idx * 70);
        renderTimers.push(timerId);
      });
    };

    if (isClearing || suggestionsEl.children.length) {
      clearSuggestions(true, render);
    } else {
      render();
    }
  }

  function setActive(index) {
    if (!suggestionsEl) return;
    const children = Array.from(suggestionsEl.children);
    children.forEach((el, idx) => {
      if (idx === index) {
        el.classList.add("is-active");
      } else {
        el.classList.remove("is-active");
      }
    });
    highlightIndex = index;
  }

  async function fetchSuggestions(query) {
    try {
      const url = SUGGEST_ENDPOINT.replace("%s", encodeURIComponent(query));
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`Suggest HTTP ${res.status}`);
      const data = await res.json();
      // Google suggest (client=firefox) returns: [query, [suggestions...], ...]
      const items = Array.isArray(data) && Array.isArray(data[1]) ? data[1] : [];
      renderSuggestions(items);
    } catch (err) {
      console.warn("Suggestion fetch failed", err);
      clearSuggestions();
    }
  }

  if (form && input) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const openNew = event.shiftKey;
      handleNavigation(input.value, openNew);
    });

    const goButton = form.querySelector(".go-button");
    if (goButton) {
      goButton.addEventListener("auxclick", (ev) => {
        if (ev.button === 1) {
          ev.preventDefault();
          handleNavigation(input.value, true);
        }
      });
      goButton.addEventListener("click", (ev) => {
        const openNew = ev.shiftKey;
        handleNavigation(input.value, openNew);
      });
    }

    input.addEventListener("input", () => {
      const value = input.value.trim();
      if (!value) {
        clearSuggestions();
        return;
      }

      if (suggestionsToggle && !suggestionsToggle.checked) {
        clearSuggestions();
        return;
      }

      if (suggestTimer) clearTimeout(suggestTimer);
      suggestTimer = setTimeout(() => {
        fetchSuggestions(value);
      }, 150);
    });

    input.addEventListener("focus", () => {
      const value = input.value.trim();
      if (!value) return;
      if (suggestionsToggle && !suggestionsToggle.checked) return;
      if (suggestTimer) clearTimeout(suggestTimer);
      suggestTimer = setTimeout(() => {
        fetchSuggestions(value);
      }, 120);
    });

    input.addEventListener("keydown", (event) => {
      const hasSuggestions = suggestionsEl && !suggestionsEl.hidden && suggestions.length;

      if (event.key === "ArrowDown" && hasSuggestions) {
        event.preventDefault();
        const next = (highlightIndex + 1) % suggestions.length;
        setActive(next);
        return;
      }

      if (event.key === "ArrowUp" && hasSuggestions) {
        event.preventDefault();
        const next = (highlightIndex - 1 + suggestions.length) % suggestions.length;
        setActive(next);
        return;
      }

      if (event.key === "Enter") {
        const openNew = event.shiftKey;
        if (hasSuggestions && highlightIndex >= 0 && highlightIndex < suggestions.length) {
          event.preventDefault();
          const choice = suggestions[highlightIndex];
          input.value = choice;
          clearSuggestions();
          handleNavigation(choice, openNew);
        } else {
          event.preventDefault();
          clearSuggestions();
          handleNavigation(input.value, openNew);
        }
        return;
      }

      if (event.key === "Escape") {
        clearSuggestions();
      }
    });

    document.addEventListener("click", (event) => {
      if (!suggestionsEl) return;
      if (!suggestionsEl.contains(event.target) && event.target !== input) {
        clearSuggestions();
      }
    });

    // Weather init
    const storedRegionRaw = localStorage.getItem(STORAGE_KEYS.region);
    let storedRegion = null;
    if (storedRegionRaw) {
      try {
        storedRegion = JSON.parse(storedRegionRaw);
      } catch (e) {
        storedRegion = null;
      }
    }
    const defaultRegion = { label: "New York, USA", lat: 40.7128, lon: -74.006 };
    const initialRegion = storedRegion && storedRegion.lat && storedRegion.lon ? storedRegion : defaultRegion;
    fetchWeather(initialRegion);

    if (weatherApply && weatherQuery) {

      const handleWeatherApply = async () => {
        const raw = weatherQuery.value.trim();
        if (!raw) return;

        const suggestion = await fetchLocationSuggestion(raw);
        const attempts = Array.from(new Set([suggestion, raw].filter(Boolean)));

        let place = null;
        for (const attempt of attempts) {
          place = await geocodePlace(attempt);
          if (place) break;
        }

        if (place) {
          localStorage.setItem(STORAGE_KEYS.region, JSON.stringify(place));
          fetchWeather(place);
        } else if (weatherDesc) {
          weatherDesc.textContent = "Location not found";
          if (weatherRegionLabel) weatherRegionLabel.textContent = "--";
        }
      }
      
      weatherApply.addEventListener("click", handleWeatherApply);
      weatherQuery.addEventListener("input", handleWeatherApply);
    }

    // Clock init
    updateClock();
    setInterval(updateClock, 1000);

    // Todos init
    loadTodos();
    renderTodos();
    if (todoForm && todoInput) {
      todoForm.addEventListener("submit", (event) => {
        event.preventDefault();
        addTask(todoInput.value);
        todoInput.value = "";
        todoInput.focus();
      });
    }
    if (toggleCompletedBtn) {
      toggleCompletedBtn.addEventListener("click", () => {
        showCompleted = !showCompleted;
        saveTodos();
        renderTodos();
      });
    }

    // Hot tabs init
    loadHotTabs();
    renderHotTabs();
    if (hotAddButton) {
      hotAddButton.addEventListener("click", openHotModal);
    }
    if (hotModalClose) hotModalClose.addEventListener("click", closeHotModal);
    if (hotModalCancel) hotModalCancel.addEventListener("click", closeHotModal);
    if (hotModal) {
      hotModal.addEventListener("click", (e) => {
        if (e.target === hotModal || e.target.classList.contains("hot-modal-backdrop")) {
          closeHotModal();
        }
      });
    }
    if (hotModalForm && hotModalUrl) {
      hotModalForm.addEventListener("submit", (event) => {
        event.preventDefault();
        addHotTab(
          hotModalUrl.value,
          hotModalLabel ? hotModalLabel.value : "",
          hotModalIcon ? hotModalIcon.value : ""
        );
        hotModalUrl.value = "";
        if (hotModalIcon) hotModalIcon.value = "";
        if (hotModalLabel) hotModalLabel.value = "";
        closeHotModal();
      });
    }

    if (hotTabList) {
      hotTabList.addEventListener("dragover", (e) => {
        if (!draggingHotTabId) return;
        e.preventDefault();
        const idx = insertionIndexFromPoint(e.clientX, e.clientY);
        dropIndex = idx;
      });

      hotTabList.addEventListener("drop", (e) => {
        if (!draggingHotTabId) return;
        e.preventDefault();
        const from = hotTabs.findIndex((t) => t.id === draggingHotTabId);
        let to = dropIndex !== null ? dropIndex : insertionIndexFromPoint(e.clientX, e.clientY);
        if (from >= 0 && to >= 0) {
          const [item] = hotTabs.splice(from, 1);
          if (from < to) to -= 1;
          hotTabs.splice(to, 0, item);
          saveHotTabs();
          renderHotTabs();
        }
        dropIndex = null;
        draggingHotTabId = null;
      });
    }

    // Customize modal init
    loadCustomStyles();
    applyCustomStyles();
    if (customizeButton) {
      customizeButton.addEventListener("click", () => {
        if (customizeModal) customizeModal.hidden = false;
        renderCustomCssList();
      });
    }
    if (customizeClose) customizeClose.addEventListener("click", () => { if (customizeModal) customizeModal.hidden = true; });
    if (customizeCancel) customizeCancel.addEventListener("click", () => { if (customizeModal) customizeModal.hidden = true; });
    if (customizeModal) {
      customizeModal.addEventListener("click", (e) => {
        if (e.target === customizeModal || e.target.classList.contains("hot-modal-backdrop")) {
          customizeModal.hidden = true;
        }
      });
      customizeModal.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          customizeModal.hidden = true;
        } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          if (customizeForm) customizeForm.requestSubmit();
        }
      });
    }
    if (customizeForm) {
      customizeForm.addEventListener("submit", (event) => {
        event.preventDefault();
        // prune empty entries
        customStyles = customStyles.filter((entry) => entry && entry.css && entry.css.trim());

        saveCustomStyles();
        applyCustomStyles();
        if (customizeModal) customizeModal.hidden = true;
      });
    }

    if (cssAddBtn) {
      cssAddBtn.addEventListener("click", () => {
        customStyles.push({ enabled: true, css: "" });
        renderCustomCssList();
      });
    }

    if (cssExportBtn) {
      cssExportBtn.addEventListener("click", () => {
        const payload = JSON.stringify(customStyles, null, 2);
        const blob = new Blob([payload], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "firetab-css.json";
        a.click();
        URL.revokeObjectURL(url);
      });
    }

    if (cssImportInput) {
      cssImportInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(reader.result);
            if (!Array.isArray(parsed)) throw new Error("Invalid format");
            customStyles = parsed.map((item, idx) => ({
              enabled: !!item.enabled,
              css: item.css || "",
              name: item.name || `Block ${idx + 1}`,
            }));
            saveCustomStyles();
            renderCustomCssList();
            applyCustomStyles();
          } catch (err) {
            console.warn("Import failed", err);
          } finally {
            cssImportInput.value = "";
          }
        };
        reader.readAsText(file);
      });
    }
  }
})();

