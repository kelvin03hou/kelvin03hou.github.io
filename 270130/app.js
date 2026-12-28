(() => {
  'use strict';

  const STORAGE_KEY = 'tokyo_2027_trip_state_v1';

  const defaultState = {
    activeView: 'days',
    activeDay: 1,
    selectedMeals: {}, // { "1-晚餐": "d1-dinner-1", ... }
    checkedItems: {},  // { "chk-shibuya-sky": true, ... }
    customChecklist: [], // [{ id, group, text }]
    fxRate: 0.051,
    customHotel: {
      name: 'JR東日本大都會大飯店池袋',
      address: '東京都豊島区西池袋1丁目6-1',
      latestCheckIn: ''
    }
  };

  let tripData = null;
  let state = loadState();
  let swRegistration = null;
  let dataSourceMode = 'json'; // 'json' | 'fallback' | 'cache'

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...defaultState };
      const parsed = JSON.parse(raw);
      const savedHotel = parsed.customHotel || {};
      return {
        ...defaultState,
        ...parsed,
        selectedMeals: parsed.selectedMeals || {},
        checkedItems: parsed.checkedItems || {},
        customChecklist: Array.isArray(parsed.customChecklist) ? parsed.customChecklist : [],
        customHotel: {
          name: String(savedHotel.name || '').trim() || 'JR東日本大都會大飯店池袋',
          address: String(savedHotel.address || '').trim() || '東京都豊島区西池袋1丁目6-1',
          latestCheckIn: String(savedHotel.latestCheckIn || '').trim()
        }
      };
    } catch {
      return { ...defaultState };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* Storage unavailable or full */
    }
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNumber(n) {
    return Math.round(n).toLocaleString('en-US');
  }

  function buildGoogleMapsUrl(query, lat, lng) {
    if (query) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
    }
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }

  function getTimelineIcon(item) {
    const text = `${item.title} ${item.detail || ''}`;
    if (item.type === 'flight' || (!item.type && /航班|起飛/.test(text))) {
      return { emoji: '✈️', label: '航班' };
    }
    if (item.type === 'transport' || !item.type) {
      if (/寄存行李/.test(text)) return { emoji: '🧳', label: '行李寄存' };
      if (/私家車|自駕|租車|的士|計程車|taxi/i.test(text)) return { emoji: '🚗', label: '汽車' };
      if (/渡輪|輪渡|渡船|搭船/.test(text)) return { emoji: '⛴️', label: '渡輪' };
      const hasBus = /機場快線|高速巴士|巴士|Busta|bus/i.test(text);
      const hasRail = /JR|鐵路|地鐵|捷運|電車|列車|N'EX|Skyliner|富士回遊|車站|站|駅/.test(text);
      if (hasBus && hasRail) return { emoji: '🚆🚌', label: '列車或巴士' };
      if (hasBus) return { emoji: '🚌', label: '巴士' };
      if (hasRail) {
        return { emoji: '🚆', label: '列車／鐵路' };
      }
      if (/機場|成田|香港機場/.test(text)) return { emoji: '🛬', label: '機場' };
    }
    const typeIcons = {
      hotel: { emoji: '🏨', label: '住宿' },
      food: { emoji: '🍽️', label: '餐飲' },
      shop: { emoji: '🛍️', label: '購物' },
      walk: { emoji: '🚶', label: '步行' },
      highlight: { emoji: '⭐', label: '重點景點' },
      sight: { emoji: '📍', label: '景點' }
    };
    if (item.type === 'sight' && /車站|站$|駅/.test(item.title)) {
      return { emoji: '🚉', label: '車站' };
    }
    if (/早餐|午餐|晚餐|下午茶/.test(item.title)) return { emoji: '🍽️', label: '餐飲' };
    return typeIcons[item.type] || { emoji: '📍', label: '行程' };
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  async function loadTripData() {
    // 1. Try fetching data/trip-data.json when served over HTTP/HTTPS
    if (location.protocol !== 'file:') {
      try {
        const res = await fetch('./data/trip-data.json', { cache: 'no-cache' });
        if (res.ok) {
          const data = await res.json();
          dataSourceMode = navigator.onLine ? 'json' : 'cache';
          return data;
        }
      } catch {
        // Fallback below if offline or uncached
      }
    }

    // 2. Fallback to embedded JSON inside index.html (works on file:// and offline)
    const fallbackEl = document.getElementById('trip-data-fallback');
    if (fallbackEl && fallbackEl.textContent.trim()) {
      dataSourceMode = 'fallback';
      return JSON.parse(fallbackEl.textContent);
    }

    throw new Error('無法載入行程資料 (data/trip-data.json)');
  }

  function updateOnlineStatus() {
    const pill = document.getElementById('offline-status-pill');
    const label = document.getElementById('offline-status-text');
    const detail = document.getElementById('offline-cache-detail');
    const online = navigator.onLine;

    if (pill && label) {
      pill.classList.toggle('is-offline', !online);
      if (online) {
        label.textContent = swRegistration ? '離線就緒・在線' : '在線模式';
      } else {
        label.textContent = '離線瀏覽中';
      }
    }

    if (detail) {
      const modeText =
        dataSourceMode === 'json'
          ? 'data/trip-data.json（即時載入）'
          : dataSourceMode === 'cache'
            ? 'Service Worker 離線快取'
            : '內置離線 JSON（支援 file:// 直接開啟）';
      const swText =
        location.protocol === 'file:'
          ? '目前以本機檔案開啟，已自動啟用內置離線資料與 localStorage 儲存。若需完整 PWA 安裝功能，請透過 HTTP 伺服器開啟。'
          : swRegistration
            ? 'Service Worker 已啟用，所有 HTML / CSS / JSON 資源已快取，隨時可離線使用。'
            : '正在準備離線快取⋯';
      detail.textContent = `資料來源：${modeText}。${swText}`;
    }
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') {
      updateOnlineStatus();
      return;
    }

    const reloadedForUpdateKey = 'tokyo_270130_sw_reloaded';
    try {
      sessionStorage.removeItem(reloadedForUpdateKey);
    } catch {
      /* Continue without the reload guard if sessionStorage is unavailable */
    }
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      try {
        sessionStorage.setItem(reloadedForUpdateKey, '1');
      } catch {
        /* Reload may still proceed if sessionStorage is unavailable */
      }
      window.location.reload();
    }, { once: true });

    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        swRegistration = reg;
        updateOnlineStatus();

        const checkForUpdates = () => {
          if (navigator.onLine) reg.update();
        };

        checkForUpdates();
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) checkForUpdates();
        });
      })
      .catch(() => {
        updateOnlineStatus();
      });
  }

  function renderHero() {
    const { meta } = tripData;
    document.title = `${meta.title}｜離線行程表`;
    document.getElementById('hero-kicker').textContent = meta.jpLabel;
    document.getElementById('hero-title').textContent = meta.title;
    document.getElementById('hero-subtitle').textContent = meta.subtitle;
    document.getElementById('hero-tagline').textContent = meta.tagline;
  }

  function renderOverview() {
    const basicGrid = document.getElementById('basic-info-grid');
    basicGrid.innerHTML = tripData.basicInfo
      .map(
        (item) => `
        <article class="card info-card">
          <div class="info-card-label">${escapeHtml(item.label)}</div>
          <div class="info-card-value">${escapeHtml(item.value)}</div>
          <div class="info-card-note">${escapeHtml(item.note)}</div>
        </article>`
      )
      .join('');

    const matrixBody = document.getElementById('overview-matrix-body');
    matrixBody.innerHTML = tripData.overviewMatrix
      .map(
        (row) => `
        <tr class="clickable-row" data-jump-day="${row.day}" title="點擊查看 Day ${row.day} 詳細行程">
          <td class="day-cell">
            Day ${row.day}
            <small>${escapeHtml(row.date)}</small>
            ${row.badge ? `<span class="badge badge-vermilion" style="margin-top:4px;">${escapeHtml(row.badge)}</span>` : ''}
          </td>
          <td>${escapeHtml(row.morning)}</td>
          <td>${escapeHtml(row.afternoon)}</td>
          <td>${escapeHtml(row.evening)}</td>
          <td>${escapeHtml(row.foodHighlights)}</td>
        </tr>`
      )
      .join('');

    const quickGrid = document.getElementById('quick-day-grid');
    quickGrid.innerHTML = tripData.days
      .map((d) => {
        const mealCount = d.meals.length;
        const chosenCount = d.meals.filter((m) => state.selectedMeals[`${d.day}-${m.slot}`]).length;
        return `
          <article class="card quick-day-card" data-jump-day="${d.day}">
            <div class="quick-day-top">
              <span class="quick-day-num">Day ${d.day}｜${escapeHtml(d.shortDate)}（${escapeHtml(d.weekday)}）</span>
              <span class="badge ${d.day === 4 ? 'badge-vermilion' : 'badge-indigo'}">${escapeHtml(d.tag)}</span>
            </div>
            <div class="quick-day-theme">${escapeHtml(d.theme)}</div>
            <div class="quick-day-meta">
              <span>${escapeHtml(d.area)}</span>
              <span>已選餐點 ${chosenCount}/${mealCount} →</span>
            </div>
          </article>`;
      })
      .join('');

    document.querySelectorAll('[data-jump-day]').forEach((el) => {
      el.addEventListener('click', () => {
        const dayNum = Number(el.getAttribute('data-jump-day'));
        state.activeDay = dayNum;
        saveState();
        switchView('days');
        renderDayDetail();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    renderHotelInfo();
  }

  function renderHotelInfo() {
    const container = document.getElementById('hotel-info-container');
    if (!container || !tripData.hotelInfo) return;
    const info = tripData.hotelInfo;
    const custom = state.customHotel || {};
    const hotelSearchQuery = custom.name
      ? `${custom.name} ${custom.address || '東京'}`
      : 'JR東日本大都會大飯店池袋 東京都豊島区西池袋1丁目6-1';
    const konbiniNearQuery = custom.name
      ? `convenience store near ${custom.name} Tokyo`
      : 'convenience store near Shinjuku Station West Exit Tokyo';

    const storesHtml = info.nearbyConvenienceStores
      .map(
        (s) => `
        <article class="card konbini-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;">
            <span class="badge badge-matcha">${escapeHtml(s.chain)}</span>
            <a href="${buildGoogleMapsUrl(s.mapQuery)}" target="_blank" rel="noopener noreferrer" class="ig-spot-link">Google Maps ↗</a>
          </div>
          <strong style="color:var(--indigo);font-size:0.95rem;">${escapeHtml(s.name)}</strong>
          <div class="konbini-addr">📍 ${escapeHtml(s.address)}</div>
          <div class="timeline-detail" style="font-size:0.8rem;">${escapeHtml(s.note)}</div>
        </article>`
      )
      .join('');

    container.innerHTML = `
      <div class="hotel-panel-grid">
        <div class="card">
          <h3 class="meal-section-title" style="margin-bottom:0.25rem;">入住／退房與最遲 Check-in 提醒</h3>
          <div class="hotel-kv-row">
            <div class="hotel-kv">
              <small>最早入住時間</small>
              <strong>${escapeHtml(info.checkInTime)}</strong>
            </div>
            <div class="hotel-kv">
              <small>最遲退房時間</small>
              <strong>${escapeHtml(info.checkOutTime)}</strong>
            </div>
            <div class="hotel-kv">
              <small>最遲 Check-in</small>
              <strong style="color:var(--vermilion);">${escapeHtml(custom.latestCheckIn || '待確認（常見 22:00–24:00）')}</strong>
            </div>
          </div>
          <div class="hotel-notice">
            ${escapeHtml(info.latestCheckInNotice)}
          </div>
          <div class="map-ext-links">
            <a href="${buildGoogleMapsUrl(hotelSearchQuery)}" target="_blank" rel="noopener noreferrer">開啟 JR東日本大都會大飯店池袋 Google Maps ↗</a>
            <a href="${buildGoogleMapsUrl(konbiniNearQuery)}" target="_blank" rel="noopener noreferrer">搜尋酒店附近全部便利店 ↗</a>
          </div>
        </div>

        <div class="card">
          <h3 class="meal-section-title" style="margin-bottom:0.2rem;">填入我的實際酒店（離線保存）</h3>
          <p class="section-desc">確定酒店後填寫於此，會自動更新上方「最遲 Check-in」與一鍵便利店搜尋連結。</p>
          <form class="hotel-custom-form" id="hotel-custom-form">
            <input type="text" id="hotel-name-input" placeholder="酒店名稱（例如：JR東日本大都會大飯店池袋）" value="${escapeHtml(custom.name || '')}" />
            <input type="text" id="hotel-addr-input" placeholder="酒店地址（選填）" value="${escapeHtml(custom.address || '')}" />
            <input type="text" id="hotel-latest-input" placeholder="最遲 Check-in 時間（例如：23:00）" value="${escapeHtml(custom.latestCheckIn || '')}" />
            <div>
              <button type="submit" class="btn btn-primary">儲存酒店資料</button>
            </div>
          </form>
        </div>
      </div>

      <p class="section-desc" style="margin-bottom:0.75rem;">${escapeHtml(info.defaultHubNote)}</p>
      <div class="konbini-grid">${storesHtml}</div>
    `;

    const form = document.getElementById('hotel-custom-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        state.customHotel = {
          name: document.getElementById('hotel-name-input').value.trim(),
          address: document.getElementById('hotel-addr-input').value.trim(),
          latestCheckIn: document.getElementById('hotel-latest-input').value.trim()
        };
        saveState();
        renderHotelInfo();
        showToast('已離線儲存你的酒店資料 ✓');
      });
    }
  }

  function renderFujiSpecial() {
    const container = document.getElementById('fuji-special-container');
    if (!container || !tripData.fujiSpecial) return;
    const f = tripData.fujiSpecial;

    const transportsHtml = f.transports
      .map(
        (t) => `
        <article class="card" style="border-top:3px solid var(--indigo);">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;margin-bottom:0.35rem;">
            <strong style="color:var(--indigo);font-size:0.96rem;">${escapeHtml(t.name)}</strong>
            <span class="badge badge-gold">${escapeHtml(t.tag)}</span>
          </div>
          <p class="timeline-detail">${escapeHtml(t.detail)}</p>
        </article>`
      )
      .join('');

    const timelineHtml = f.timeline
      .map((item, idx) => {
        const icon = getTimelineIcon(item);
        return `
        <div class="timeline-item ${item.highlight ? 'is-highlight' : ''}">
          <div class="timeline-dot"></div>
          <div class="timeline-card">
            <div class="timeline-time">${escapeHtml(item.time)}</div>
            <div>
              <div class="timeline-title-row">
                <span class="badge badge-indigo" style="padding:0.08rem 0.45rem;">#${idx + 1}</span>
                <span class="timeline-type-icon" role="img" aria-label="${escapeHtml(icon.label)}" title="${escapeHtml(icon.label)}">${icon.emoji}</span>
                <span class="timeline-title">${escapeHtml(item.title)}</span>
                ${item.highlight ? '<span class="badge badge-vermilion">必拍代表景</span>' : ''}
              </div>
              <p class="timeline-detail">${escapeHtml(item.detail)}</p>
              <a href="${buildGoogleMapsUrl(item.mapQuery)}" target="_blank" rel="noopener noreferrer" class="timeline-gmap-link" style="margin-left:0;">Google Maps ↗</a>
            </div>
          </div>
        </div>`;
      })
      .join('');

    container.innerHTML = `
      <div class="fuji-hero-card">
        <div class="fuji-hero-media">
          <img src="${escapeHtml(f.imageUrl)}" alt="富士山與忠靈塔" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';" />
          <div class="fuji-hero-overlay">
            <span class="badge badge-vermilion" style="align-self:flex-start;">SPECIAL COLUMN · 富士山一日遊方案</span>
            <h3>${escapeHtml(f.title)}</h3>
            <p>${escapeHtml(f.subtitle)}</p>
          </div>
          <span class="landmark-media-credit">${escapeHtml(f.imageCredit)}</span>
        </div>
        <div class="fuji-tips-grid">
          <div class="fuji-tip-box">
            <strong style="color:var(--indigo);display:block;margin-bottom:0.2rem;">冬季能見度黃金貼士</strong>
            ${escapeHtml(f.bestSeasonTip)}
          </div>
          <div class="fuji-tip-box warn">
            <strong style="color:var(--gold);display:block;margin-bottom:0.2rem;">如何融入現有 6 日行程？</strong>
            ${escapeHtml(f.swapAdvice)}
          </div>
        </div>
      </div>

      <h3 class="meal-section-title" style="margin-bottom:0.75rem;">交通方式三選一</h3>
      <div class="fuji-transport-grid">${transportsHtml}</div>

      <h3 class="meal-section-title" style="margin-bottom:0.75rem;">富士山一日遊建議時間表</h3>
      <div class="timeline">${timelineHtml}</div>
    `;
  }

  function renderDaySelector() {
    const container = document.getElementById('day-selector');
    container.innerHTML = tripData.days
      .map(
        (d) => `
        <button class="day-pill ${d.day === state.activeDay ? 'active' : ''}" data-day="${d.day}" type="button">
          <span class="day-pill-num">Day ${d.day}</span>
          <span class="day-pill-date">${escapeHtml(d.shortDate)}（${escapeHtml(d.weekday)}）</span>
        </button>`
      )
      .join('');

    container.querySelectorAll('.day-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeDay = Number(btn.getAttribute('data-day'));
        saveState();
        renderDaySelector();
        renderDayDetail();
      });
    });
  }

  function renderDayDetail() {
    renderDaySelector();
    const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
    const container = document.getElementById('day-detail-container');

    const extrasHtml = dayObj.callout || dayObj.shoppingZones || dayObj.igSpots?.length
      ? `<details class="itinerary-extras">
          <summary>行程備註及備選景點</summary>
          ${dayObj.callout ? `<div class="route-callout">${escapeHtml(dayObj.callout)}</div>` : ''}
          ${dayObj.shoppingZones
            ? `<div class="shopping-zones">
                ${dayObj.shoppingZones.map((z) => `
                  <div class="zone-card">
                    <h4>${escapeHtml(z.zone)}</h4>
                    <ul>${z.stores.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
                  </div>`).join('')}
              </div>`
            : ''}
          ${dayObj.igSpots?.length
            ? `<div class="ig-spots-panel">
                <h4>可選打卡景點</h4>
                ${dayObj.igSpots.map((spot) => `
                  <div class="ig-spot-row">
                    <div>
                      <strong>${escapeHtml(spot.name)}</strong>
                      <span class="badge badge-gold">${escapeHtml(spot.area)}</span>
                      <p class="timeline-detail">${escapeHtml(spot.tip)}</p>
                    </div>
                    <a href="${buildGoogleMapsUrl(spot.mapQuery, spot.lat, spot.lng)}" target="_blank" rel="noopener noreferrer" class="ig-spot-link">Google Maps ↗</a>
                  </div>`).join('')}
              </div>`
            : ''}
        </details>`
      : '';

    const timelineHtml = dayObj.timeline
      .map((item) => {
        const cls = item.highlight
          ? 'is-highlight'
          : item.type === 'hotel'
            ? 'is-hotel'
            : item.type === 'food'
              ? 'is-food'
              : item.type === 'shop'
                ? 'is-shop'
                : '';
        const icon = getTimelineIcon(item);
        const gmapUrl = buildGoogleMapsUrl(item.mapQuery || item.title, item.lat, item.lng);
        return `
          <div class="timeline-item ${cls}">
            <div class="timeline-dot"></div>
            <div class="timeline-card">
              <div class="timeline-time">${escapeHtml(item.time)}</div>
              <div>
                <div class="timeline-title-row">
                  <span class="timeline-type-icon" role="img" aria-label="${escapeHtml(icon.label)}" title="${escapeHtml(icon.label)}">${icon.emoji}</span>
                  <span class="timeline-title">${escapeHtml(item.title)}</span>
                  ${item.booking ? '<span class="badge badge-gold">需預約</span>' : ''}
                </div>
                <p class="timeline-detail">${escapeHtml(item.detail)}</p>
                <div class="timeline-meta">
                  ${item.cost ? `<span class="timeline-cost">${escapeHtml(item.cost)}</span>` : ''}
                  <a href="${gmapUrl}" target="_blank" rel="noopener noreferrer" class="timeline-gmap-link">Google Maps ↗</a>
                </div>
              </div>
            </div>
          </div>`;
      })
      .join('');

    const mealsHtml = dayObj.meals
      .map((meal) => {
        const key = `${dayObj.day}-${meal.slot}`;
        const selectedId = state.selectedMeals[key] || '';
        return `
          <div class="meal-slot-block">
            <div class="meal-slot-header">
              <div class="meal-slot-name">
                <span class="badge badge-gold">${escapeHtml(meal.slot)}</span>
                <span>${escapeHtml(meal.area)}</span>
              </div>
              <span class="section-desc">${selectedId ? '已加入個人預算試算' : '點選其一即可加入預算'}</span>
            </div>
            <div class="meal-options-grid">
              ${meal.options
                .map((opt) => {
                  const isSel = selectedId === opt.id;
    const mealGmapUrl = buildGoogleMapsUrl(`${opt.name} ${meal.area} 東京`);
                  return `
                    <button type="button" class="meal-option ${isSel ? 'selected' : ''}" data-meal-key="${escapeHtml(key)}" data-option-id="${escapeHtml(opt.id)}">
                      <div class="meal-option-top">
                        <span class="meal-option-label">${escapeHtml(opt.label)}</span>
                        ${isSel ? '<span class="meal-check">✓ 已選擇</span>' : ''}
                      </div>
                      <div class="meal-option-style">${escapeHtml(opt.style)}</div>
                      <div class="meal-option-name">${escapeHtml(opt.name)}</div>
                      <div class="meal-option-desc">${escapeHtml(opt.desc)}</div>
                      <div class="meal-option-budget">
                        <span>${escapeHtml(opt.budgetJpy)}</span>
                        <span>${escapeHtml(opt.budgetHkd)}</span>
                      </div>
                      <a href="${mealGmapUrl}" target="_blank" rel="noopener noreferrer" class="ig-spot-link" style="margin-top:0.25rem;align-self:flex-start;" onclick="event.stopPropagation()">在 Google Maps 搜尋 ↗</a>
                    </button>`;
                })
                .join('')}
            </div>
          </div>`;
      })
      .join('');

    container.innerHTML = `
      <div class="day-banner">
        <p class="day-banner-date">Day ${dayObj.day} · ${escapeHtml(dayObj.date)}</p>
        <p class="day-banner-area">${escapeHtml(dayObj.area)}</p>
      </div>

      <h3 class="meal-section-title">行程安排</h3>
      <div class="timeline">${timelineHtml}</div>
      ${extrasHtml}

      <details class="day-meals">
        <summary>用餐選擇與預算</summary>
        <p class="section-desc">選擇餐點後會自動加入預算清單，並儲存在本機。</p>
        ${mealsHtml}
      </details>

      <div class="day-nav-footer">
        <button class="btn" type="button" id="prev-day-btn" ${dayObj.day <= 1 ? 'disabled' : ''}>← 上一日</button>
        <button class="btn btn-primary" type="button" id="next-day-btn" ${dayObj.day >= tripData.days.length ? 'disabled' : ''}>下一日 →</button>
      </div>
    `;

    container.querySelectorAll('.meal-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-meal-key');
        const optId = btn.getAttribute('data-option-id');
        if (state.selectedMeals[key] === optId) {
          delete state.selectedMeals[key];
          showToast('已取消選擇此餐點');
        } else {
          state.selectedMeals[key] = optId;
          showToast('已儲存餐點選擇（離線保存）');
        }
        saveState();
        renderDayDetail();
        renderBudgetMetrics();
      });
    });

    const prevBtn = document.getElementById('prev-day-btn');
    const nextBtn = document.getElementById('next-day-btn');
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        state.activeDay = Math.max(1, state.activeDay - 1);
        saveState();
        renderDayDetail();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        state.activeDay = Math.min(tripData.days.length, state.activeDay + 1);
        saveState();
        renderDayDetail();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

  }

  function getAllMealsFlat() {
    const list = [];
    tripData.days.forEach((d) => {
      d.meals.forEach((m) => {
        m.options.forEach((opt) => {
          list.push({
            day: d.day,
            date: d.shortDate,
            slot: m.slot,
            area: m.area,
            ...opt
          });
        });
      });
    });
    return list;
  }

  function renderFoodGuide() {
    const grid = document.getElementById('food-highlights-grid');
    grid.innerHTML = tripData.signatureFoods
      .map(
        (f) => `
        <article class="card food-cat-card" style="border-top-color:${escapeHtml(f.accent)}">
          <h3>${escapeHtml(f.category)}</h3>
          <p class="timeline-detail">${escapeHtml(f.desc)}</p>
          <span class="food-cat-budget">${escapeHtml(f.budget)}</span>
          <div class="food-cat-schedule">${escapeHtml(f.schedule)}</div>
        </article>`
      )
      .join('');

    const allMeals = getAllMealsFlat();
    const popularTags = ['全部', '燒肉', '文字燒', '拉麵', '蛋包飯', '壽司', '抹茶', '章魚燒', '掃街', '咖啡'];
    let activeTag = '全部';
    const searchInput = document.getElementById('food-search-input');
    const chipsContainer = document.getElementById('food-tag-chips');
    const dirContainer = document.getElementById('food-directory-grid');

    chipsContainer.innerHTML = popularTags
      .map((t) => `<button type="button" class="chip ${t === activeTag ? 'active' : ''}" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`)
      .join('');

    function drawDirectory() {
      const q = (searchInput.value || '').trim().toLowerCase();
      const filtered = allMeals.filter((m) => {
        const tagOk =
          activeTag === '全部' ||
          m.tags.includes(activeTag) ||
          m.style.includes(activeTag) ||
          m.name.includes(activeTag) ||
          m.desc.includes(activeTag);
        const qOk =
          !q ||
          `${m.name} ${m.desc} ${m.style} ${m.area} ${m.tags.join(' ')}`.toLowerCase().includes(q);
        return tagOk && qOk;
      });

      if (!filtered.length) {
        dirContainer.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;color:var(--ink-muted);">找不到符合條件的餐廳，試試其他關鍵字。</div>`;
        return;
      }

      dirContainer.innerHTML = filtered
        .map((m) => {
          const isPicked = state.selectedMeals[`${m.day}-${m.slot}`] === m.id;
          return `
            <article class="card dir-card" style="${isPicked ? 'border-color:var(--vermilion);background:var(--vermilion-soft);' : ''}">
              <div class="dir-card-meta">
                <span><strong>Day ${m.day}</strong>（${escapeHtml(m.date)}）・${escapeHtml(m.slot)}</span>
                <span>${escapeHtml(m.area)}</span>
              </div>
              <div class="meal-option-name">${escapeHtml(m.name)}</div>
              <p class="timeline-detail">${escapeHtml(m.desc)}</p>
              <div class="meal-option-budget">
                <span>${escapeHtml(m.budgetJpy)}</span>
                <span>${isPicked ? '✓ 已選' : escapeHtml(m.budgetHkd)}</span>
              </div>
            </article>`;
        })
        .join('');
    }

    chipsContainer.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        activeTag = chip.getAttribute('data-tag');
        chipsContainer.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        drawDirectory();
      });
    });

    searchInput.addEventListener('input', drawDirectory);
    drawDirectory();
  }

  function renderLandmarks() {
    const grid = document.getElementById('landmarks-grid');
    grid.innerHTML = tripData.landmarks
      .map(
        (lm) => {
          const gmapUrl = buildGoogleMapsUrl(lm.mapQuery || `${lm.name} 東京`, lm.lat, lm.lng);
          const mustSeeHtml = Array.isArray(lm.mustSee) && lm.mustSee.length
            ? `<div class="must-see-box">
                <h4>★ 必去／必拍重點</h4>
                <ul>${lm.mustSee.map((pt) => `<li>${escapeHtml(pt)}</li>`).join('')}</ul>
              </div>`
            : '';
          const mediaHtml = lm.imageUrl
            ? `<div class="landmark-media">
                <div class="landmark-media-fallback">
                  <span>${escapeHtml(lm.name)}</span>
                  <small style="opacity:0.78;margin-top:4px;font-family:var(--font-sans);">${escapeHtml(lm.area)} · 連線後顯示實景圖片</small>
                </div>
                <img src="${escapeHtml(lm.imageUrl)}" alt="${escapeHtml(lm.name)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';" />
                <span class="landmark-media-credit">${escapeHtml(lm.imageCredit || 'Wikimedia Commons')}</span>
              </div>`
            : '';
          return `
        <article class="card landmark-card ${lm.booking ? 'needs-booking' : ''}">
          ${mediaHtml}
          <div class="landmark-body">
            <div class="landmark-head">
              <h3>${escapeHtml(lm.name)}</h3>
              <span class="badge ${lm.scheduled === '備選' ? 'badge-gold' : 'badge-indigo'}">${escapeHtml(lm.scheduled)}</span>
            </div>
            <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
              <span class="badge badge-matcha">${escapeHtml(lm.type)}</span>
              <span class="badge badge-indigo">${escapeHtml(lm.area)}</span>
              ${lm.booking ? '<span class="badge badge-vermilion">需提前購票</span>' : ''}
            </div>
            <p class="timeline-detail">${escapeHtml(lm.note)}</p>
            ${mustSeeHtml}
            <div class="landmark-price">
              <span>門票：${escapeHtml(lm.price)}</span>
              <a href="${gmapUrl}" target="_blank" rel="noopener noreferrer" class="ig-spot-link">Google Maps ↗</a>
            </div>
          </div>
        </article>`;
        }
      )
      .join('');
  }

  function renderBudgetMetrics() {
    const allMeals = getAllMealsFlat();
    let totalMin = 0;
    let totalMax = 0;
    let count = 0;
    const totalSlots = tripData.days.reduce((acc, d) => acc + d.meals.length, 0);

    Object.entries(state.selectedMeals).forEach(([, optId]) => {
      const found = allMeals.find((m) => m.id === optId);
      if (found) {
        totalMin += found.minJpy;
        totalMax += found.maxJpy;
        count += 1;
      }
    });

    const rate = Number(state.fxRate) || tripData.meta.defaultFxRate;
    const jpyText = count ? `¥${formatNumber(totalMin)}–¥${formatNumber(totalMax)}` : '¥0';
    const hkdText = count
      ? `約 HK$${formatNumber(totalMin * rate)}–$${formatNumber(totalMax * rate)}`
      : '尚未在「每日行程」揀選餐點';

    document.getElementById('my-meal-jpy').textContent = jpyText;
    document.getElementById('my-meal-hkd').textContent = hkdText;
    document.getElementById('my-meal-count').textContent = `已選 ${count} / ${totalSlots} 餐`;

    const allChecks = [...tripData.checklist, ...state.customChecklist];
    const doneChecks = allChecks.filter((c) => state.checkedItems[c.id]).length;
    document.getElementById('my-check-count').textContent = `${doneChecks} / ${allChecks.length}`;
    document.getElementById('my-check-pct').textContent = allChecks.length
      ? `完成度 ${Math.round((doneChecks / allChecks.length) * 100)}%`
      : '0%';
  }

  function renderBudgetTable() {
    const body = document.getElementById('budget-summary-body');
    body.innerHTML = tripData.budgetSummary
      .map(
        (b) => `
        <tr class="${b.isTotal ? 'total-row' : ''}">
          <td><strong>${escapeHtml(b.item)}</strong></td>
          <td>${escapeHtml(b.economy)}</td>
          <td>${escapeHtml(b.comfort)}</td>
          <td>${escapeHtml(b.note)}</td>
        </tr>`
      )
      .join('');
    document.getElementById('fx-note-text').textContent = tripData.meta.fxNote;
  }

  function setupConverter() {
    const jpyInput = document.getElementById('conv-jpy');
    const hkdInput = document.getElementById('conv-hkd');
    const rateInput = document.getElementById('conv-rate');
    rateInput.value = Number(state.fxRate).toFixed(3);

    function fromJpy() {
      const rate = parseFloat(rateInput.value) || tripData.meta.defaultFxRate;
      const jpy = parseFloat(jpyInput.value) || 0;
      hkdInput.value = (jpy * rate).toFixed(1);
    }

    function fromHkd() {
      const rate = parseFloat(rateInput.value) || tripData.meta.defaultFxRate;
      const hkd = parseFloat(hkdInput.value) || 0;
      jpyInput.value = Math.round(hkd / rate);
    }

    jpyInput.addEventListener('input', fromJpy);
    hkdInput.addEventListener('input', fromHkd);
    rateInput.addEventListener('input', () => {
      const r = parseFloat(rateInput.value);
      if (r > 0) {
        state.fxRate = r;
        saveState();
        fromJpy();
        renderBudgetMetrics();
      }
    });
    fromJpy();
  }

  function renderChecklist() {
    const container = document.getElementById('checklist-container');
    const bar = document.getElementById('checklist-progress-bar');
    const allChecks = [...tripData.checklist, ...state.customChecklist];
    const doneCount = allChecks.filter((c) => state.checkedItems[c.id]).length;
    bar.style.width = allChecks.length ? `${Math.round((doneCount / allChecks.length) * 100)}%` : '0%';

    const groups = {};
    allChecks.forEach((item) => {
      const g = item.group || '自訂清單';
      if (!groups[g]) groups[g] = [];
      groups[g].push(item);
    });

    container.innerHTML = Object.entries(groups)
      .map(
        ([groupName, items]) => `
        <div class="checklist-group-title">${escapeHtml(groupName)}</div>
        ${items
          .map((item) => {
            const checked = Boolean(state.checkedItems[item.id]);
            const isCustom = item.id.startsWith('custom-');
            return `
              <div class="checklist-item ${checked ? 'done' : ''}">
                <input type="checkbox" id="${escapeHtml(item.id)}" data-chk-id="${escapeHtml(item.id)}" ${checked ? 'checked' : ''} />
                <label for="${escapeHtml(item.id)}">${escapeHtml(item.text)}</label>
                ${isCustom ? `<button type="button" class="checklist-del" data-del-id="${escapeHtml(item.id)}" title="刪除">✕</button>` : ''}
              </div>`;
          })
          .join('')}`
      )
      .join('');

    container.querySelectorAll('input[type="checkbox"]').forEach((box) => {
      box.addEventListener('change', () => {
        const id = box.getAttribute('data-chk-id');
        state.checkedItems[id] = box.checked;
        saveState();
        renderChecklist();
        renderBudgetMetrics();
      });
    });

    container.querySelectorAll('[data-del-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-id');
        state.customChecklist = state.customChecklist.filter((c) => c.id !== id);
        delete state.checkedItems[id];
        saveState();
        renderChecklist();
        renderBudgetMetrics();
      });
    });
  }

  function setupChecklistForm() {
    const form = document.getElementById('add-check-form');
    const input = document.getElementById('add-check-input');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      state.customChecklist.push({
        id: `custom-${Date.now()}`,
        group: '自訂清單',
        text
      });
      input.value = '';
      saveState();
      renderChecklist();
      renderBudgetMetrics();
      showToast('已新增清單項目');
    });
  }

  function setupOfflineBackupActions() {
    const refreshBtn = document.getElementById('btn-refresh-cache');
    const exportBtn = document.getElementById('btn-export-backup');
    const importBtn = document.getElementById('btn-import-backup');
    const importInput = document.getElementById('import-backup-file');
    const resetBtn = document.getElementById('btn-reset-state');

    refreshBtn.addEventListener('click', async () => {
      if ('caches' in window && location.protocol !== 'file:') {
        try {
          const cache = await caches.open('tokyo-2027-offline-v7');
          await cache.addAll([
            './',
            './index.html',
            './styles.css',
            './app.js',
            './manifest.json',
            './data/trip-data.json',
            './icons/icon.svg'
          ]);
          showToast('離線快取已更新完成 ✓');
        } catch {
          showToast('目前離線或無法更新快取，仍保留現有資料');
        }
      } else {
        showToast('已內置完整離線資料，無須網路即可瀏覽');
      }
      updateOnlineStatus();
    });

    exportBtn.addEventListener('click', () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        app: 'tokyo-2027-trip',
        state
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'tokyo-2027-my-selections.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('已匯出個人選擇 JSON 備份');
    });

    importBtn.addEventListener('click', () => importInput.click());

    importInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (parsed && parsed.state) {
            state = { ...defaultState, ...parsed.state };
            saveState();
            renderAll();
            showToast('已還原 JSON 備份 ✓');
          } else {
            showToast('備份檔案格式不正確');
          }
        } catch {
          showToast('讀取 JSON 備份失敗');
        }
      };
      reader.readAsText(file);
      importInput.value = '';
    });

    resetBtn.addEventListener('click', () => {
      if (!confirm('確定要重設所有已選餐廳與清單勾選狀態嗎？')) return;
      state = { ...defaultState };
      saveState();
      renderAll();
      showToast('已重設所有個人紀錄');
    });
  }

  function switchView(viewName) {
    const allowedViews = ['days', 'taxfree', 'food', 'landmarks', 'budget'];
    if (!allowedViews.includes(viewName)) viewName = 'days';
    state.activeView = viewName;
    saveState();

    document.querySelectorAll('.nav-tab').forEach((tab) => {
      tab.classList.toggle('active', tab.getAttribute('data-view') === viewName);
    });
    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });

  }

  function setupNavigation() {
    document.querySelectorAll('.nav-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        switchView(tab.getAttribute('data-view'));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    document.getElementById('brand-home-btn').addEventListener('click', () => {
      switchView('days');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    document.getElementById('offline-status-pill').addEventListener('click', () => {
      switchView('budget');
      const panel = document.getElementById('offline-panel');
      if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function renderAll() {
    renderHero();
    renderDayDetail();
    renderFoodGuide();
    renderLandmarks();
    renderBudgetTable();
    renderBudgetMetrics();
    renderChecklist();
    switchView(state.activeView === 'days' ? 'days' : state.activeView || 'days');
  }

  async function init() {
    try {
      tripData = await loadTripData();
      state.fxRate = state.fxRate || tripData.meta.defaultFxRate;
      setupNavigation();
      setupConverter();
      setupChecklistForm();
      setupOfflineBackupActions();
      renderAll();
      registerServiceWorker();

      window.addEventListener('online', () => {
        updateOnlineStatus();
        showToast('已重新連線');
      });
      window.addEventListener('offline', () => {
        updateOnlineStatus();
        showToast('目前離線，行程仍可瀏覽');
      });
      updateOnlineStatus();
    } catch (err) {
      document.body.innerHTML = `<div style="max-width:600px;margin:4rem auto;padding:2rem;font-family:sans-serif;">
        <h2>載入失敗</h2>
        <p>${escapeHtml(err.message)}</p>
      </div>`;
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
