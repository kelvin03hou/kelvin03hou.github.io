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
    mapOpen: false,
    mapProvider: 'route', // 'route' | 'gmap' | 'offline'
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

  // OpenStreetMap Sidecar State (vanilla Web Mercator slippy map + offline SVG fallback)
  const mapState = {
    centerLat: 35.6812,
    centerLng: 139.7671,
    zoom: 13,
    activeStopId: null,
    tileFailedCount: 0,
    tileLoadedCount: 0,
    useOfflineSvg: !navigator.onLine,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragStartWorldX: 0,
    dragStartWorldY: 0,
    initialized: false
  };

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

  function computeCountdown() {
    const el = document.getElementById('hero-countdown');
    if (!el) return;
    const departure = new Date('2027-01-30T10:50:00+08:00');
    const returnEnd = new Date('2027-02-04T21:20:00+08:00');
    const now = new Date();
    const diffMs = departure - now;

    if (now >= departure && now <= returnEnd) {
      el.textContent = '旅程進行中 🗼';
    } else if (diffMs > 0) {
      const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      el.textContent = `倒數 ${days} 日出發`;
    } else {
      el.textContent = '旅程已圓滿結束';
    }
  }

  function renderHero() {
    const { meta } = tripData;
    document.title = `${meta.title}｜離線行程表`;
    document.getElementById('hero-kicker').textContent = meta.jpLabel;
    document.getElementById('hero-title').textContent = meta.title;
    document.getElementById('hero-subtitle').textContent = meta.subtitle;
    document.getElementById('hero-tagline').textContent = meta.tagline;
    document.getElementById('hero-temp').textContent = meta.seasonTemp;
    document.getElementById('hero-sunset').textContent = meta.sunsetTime;
    computeCountdown();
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
      .map(
        (item, idx) => `
        <div class="timeline-item ${item.highlight ? 'is-highlight' : ''}">
          <div class="timeline-dot"></div>
          <div class="timeline-card">
            <div class="timeline-time">${escapeHtml(item.time)}</div>
            <div>
              <div class="timeline-title-row">
                <span class="badge badge-indigo" style="padding:0.08rem 0.45rem;">#${idx + 1}</span>
                <span class="timeline-title">${escapeHtml(item.title)}</span>
                ${item.highlight ? '<span class="badge badge-vermilion">必拍代表景</span>' : ''}
              </div>
              <p class="timeline-detail">${escapeHtml(item.detail)}</p>
              <a href="${buildGoogleMapsUrl(item.mapQuery)}" target="_blank" rel="noopener noreferrer" class="timeline-gmap-link" style="margin-left:0;">Google Maps ↗</a>
            </div>
          </div>
        </div>`
      )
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
          <span class="day-pill-tag">${escapeHtml(d.tag)}</span>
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

    const zonesHtml = dayObj.shoppingZones
      ? `<div class="shopping-zones">
          ${dayObj.shoppingZones
            .map(
              (z) => `
            <div class="zone-card">
              <h4>${escapeHtml(z.zone)}</h4>
              <ul>${z.stores.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
            </div>`
            )
            .join('')}
        </div>`
      : '';

    const calloutHtml = dayObj.callout
      ? `<div class="route-callout">${escapeHtml(dayObj.callout)}</div>`
      : '';

    const igSpotsHtml = dayObj.igSpots && dayObj.igSpots.length
      ? `<div class="ig-spots-panel">
          <h4>📸 順路 IG Reels 熱門打卡機位（可選加插）</h4>
          ${dayObj.igSpots
            .map(
              (s, idx) => {
                const gmapUrl = buildGoogleMapsUrl(s.mapQuery, s.lat, s.lng);
                return `
            <div class="ig-spot-row">
              <div>
                <strong>${escapeHtml(s.name)}</strong> <span class="badge badge-gold">${escapeHtml(s.area)}</span><br/>
                <span style="color:var(--ink-secondary);">${escapeHtml(s.tip)}</span>
              </div>
              <div class="ig-spot-actions">
                <button type="button" class="ig-spot-btn" data-focus-stop="ig-${idx}">📍 地圖查看</button>
                <a href="${gmapUrl}" target="_blank" rel="noopener noreferrer" class="ig-spot-link">Google Maps ↗</a>
              </div>
            </div>`;
              }
            )
            .join('')}
        </div>`
      : '';

    const timelineHtml = dayObj.timeline
      .map((item, idx) => {
        const stopId = `t-${idx}`;
        const isMapActive = mapState.activeStopId === stopId;
        const cls = item.highlight
          ? 'is-highlight'
          : item.type === 'hotel'
            ? 'is-hotel'
            : item.type === 'food'
              ? 'is-food'
              : item.type === 'shop'
                ? 'is-shop'
                : '';
        const hasCoords = typeof item.lat === 'number' && typeof item.lng === 'number';
        const gmapUrl = hasCoords
          ? buildGoogleMapsUrl(item.mapQuery, item.lat, item.lng)
          : '';
        return `
          <div class="timeline-item ${cls}" data-timeline-stop="${stopId}">
            <div class="timeline-dot"></div>
            <div class="timeline-card ${isMapActive ? 'is-map-active' : ''}">
              <div class="timeline-time">${escapeHtml(item.time)}</div>
              <div>
                <div class="timeline-title-row">
                  <span class="badge badge-indigo" style="padding:0.08rem 0.45rem;">#${idx + 1}</span>
                  <span class="timeline-title">${escapeHtml(item.title)}</span>
                  ${item.type === 'hotel' ? '<span class="badge badge-matcha">酒店行程</span>' : ''}
                  ${item.highlight ? '<span class="badge badge-vermilion">黃昏夜景重點</span>' : ''}
                  ${item.booking ? '<span class="badge badge-gold">需提前預約</span>' : ''}
                </div>
                <p class="timeline-detail">${escapeHtml(item.detail)}</p>
                <div style="display:flex;align-items:center;flex-wrap:wrap;gap:0.25rem;">
                  ${item.cost ? `<span class="timeline-cost">${escapeHtml(item.cost)}</span>` : ''}
                  ${hasCoords ? `<button type="button" class="timeline-pin-btn" data-focus-stop="${stopId}">📍 地圖定位</button>` : ''}
                  ${hasCoords ? `<a href="${gmapUrl}" target="_blank" rel="noopener noreferrer" class="timeline-gmap-link">Google Maps ↗</a>` : ''}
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
        <div class="day-banner-top">
          <span class="badge badge-indigo">Day ${dayObj.day}</span>
          <span class="badge badge-vermilion">${escapeHtml(dayObj.date)}</span>
          <span class="badge badge-matcha">${escapeHtml(dayObj.tag)}</span>
        </div>
        <h3>${escapeHtml(dayObj.theme)}</h3>
        <p class="day-banner-area">主要區域：${escapeHtml(dayObj.area)}</p>
        ${calloutHtml}
        ${zonesHtml}
        ${igSpotsHtml}
      </div>

      <h3 class="meal-section-title">詳細時間表 <span class="badge badge-indigo">${dayObj.timeline.length} 個時段</span></h3>
      <div class="timeline">${timelineHtml}</div>

      <h3 class="meal-section-title">當日美食三選一 <span class="badge badge-vermilion">點擊選擇並自動計數</span></h3>
      <p class="section-desc" style="margin-bottom:1rem;">所有選擇將儲存在本機瀏覽器（離線保留），並自動統計於「預算清單」。</p>
      ${mealsHtml}

      <div class="day-nav-footer">
        <button class="btn" type="button" id="prev-day-btn" ${dayObj.day <= 1 ? 'disabled' : ''}>← 上一日</button>
        <button class="btn btn-primary" type="button" id="next-day-btn" ${dayObj.day >= tripData.days.length ? 'disabled' : ''}>下一日 →</button>
      </div>
    `;

    container.querySelectorAll('[data-focus-stop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stopId = btn.getAttribute('data-focus-stop');
        if (!state.mapOpen) {
          state.mapOpen = true;
          saveState();
          applyMapSidebarState();
        }
        focusMapStop(stopId, false);
        if (window.innerWidth <= 1020) {
          const sidecar = document.getElementById('map-sidecar');
          if (sidecar) sidecar.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    });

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
        renderOverview();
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

    syncSidecarMapForDay(dayObj);
  }

  /* ---------- OpenStreetMap Sidecar Engine ---------- */
  const TILE_SIZE = 256;

  function latLngToWorldPx(lat, lng, zoom) {
    const scale = TILE_SIZE * Math.pow(2, zoom);
    const sinLat = Math.sin((lat * Math.PI) / 180);
    const clamped = Math.max(-0.9999, Math.min(0.9999, sinLat));
    const x = ((lng + 180) / 360) * scale;
    const y = (0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI)) * scale;
    return { x, y };
  }

  function worldPxToLatLng(x, y, zoom) {
    const scale = TILE_SIZE * Math.pow(2, zoom);
    const lng = (x / scale) * 360 - 180;
    const n = Math.PI - (2 * Math.PI * y) / scale;
    const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    return { lat, lng };
  }

  function getDayStops(dayObj) {
    const stops = [];
    dayObj.timeline.forEach((item, idx) => {
      if (typeof item.lat === 'number' && typeof item.lng === 'number') {
        stops.push({
          id: `t-${idx}`,
          order: idx + 1,
          badgeText: String(idx + 1),
          title: item.title,
          mapLabel: item.mapLabel || item.title,
          mapQuery: item.mapQuery || '',
          time: item.time,
          detail: item.detail,
          cost: item.cost || '',
          type: item.highlight ? 'highlight' : item.type || 'sight',
          lat: item.lat,
          lng: item.lng,
          skipFit: Boolean(item.skipFit),
          isIg: false
        });
      }
    });
    if (Array.isArray(dayObj.igSpots)) {
      dayObj.igSpots.forEach((s, idx) => {
        stops.push({
          id: `ig-${idx}`,
          order: null,
          badgeText: 'IG',
          title: s.name,
          mapLabel: s.mapLabel || s.name,
          mapQuery: s.mapQuery || '',
          time: '可選機位',
          detail: s.tip,
          cost: s.area,
          type: 'ig',
          lat: s.lat,
          lng: s.lng,
          skipFit: false,
          isIg: true
        });
      });
    }
    return stops;
  }

  function applyMapSidebarState() {
    const layout = document.getElementById('days-sidecar-layout');
    const toggleBtn = document.getElementById('toggle-map-btn');
    if (!layout || !toggleBtn) return;
    layout.classList.toggle('map-collapsed', !state.mapOpen);
    toggleBtn.textContent = state.mapOpen ? '隱藏地圖邊車' : '🗺 顯示地圖邊車';
  }

  function fitMapToStops(stops) {
    const viewport = document.getElementById('osm-viewport');
    const width = (viewport && viewport.clientWidth) || 400;
    const height = (viewport && viewport.clientHeight) || 400;
    const fitPts = stops.filter((s) => !s.skipFit);
    const pts = fitPts.length ? fitPts : stops;
    if (!pts.length) return;

    let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    pts.forEach((s) => {
      if (s.lat < minLat) minLat = s.lat;
      if (s.lat > maxLat) maxLat = s.lat;
      if (s.lng < minLng) minLng = s.lng;
      if (s.lng > maxLng) maxLng = s.lng;
    });

    mapState.centerLat = (minLat + maxLat) / 2;
    mapState.centerLng = (minLng + maxLng) / 2;

    if (pts.length === 1 || (Math.abs(maxLat - minLat) < 0.0005 && Math.abs(maxLng - minLng) < 0.0005)) {
      mapState.zoom = 15;
      return;
    }

    let bestZoom = 11;
    for (let z = 16; z >= 9; z--) {
      const p1 = latLngToWorldPx(maxLat, minLng, z);
      const p2 = latLngToWorldPx(minLat, maxLng, z);
      const dx = Math.abs(p2.x - p1.x);
      const dy = Math.abs(p2.y - p1.y);
      if (dx <= width * 0.72 && dy <= height * 0.68) {
        bestZoom = z;
        break;
      }
    }
    mapState.zoom = bestZoom;
  }

  function renderMapStopCard(stop) {
    const card = document.getElementById('map-stop-card');
    if (!card) return;
    if (!stop) {
      card.innerHTML = `<div class="map-stop-card-desc">點擊地圖標記或左側行程項目，即可同步查看位置與路線。</div>`;
      return;
    }
    const osmUrl = `https://www.openstreetmap.org/?mlat=${stop.lat}&mlon=${stop.lng}#map=16/${stop.lat}/${stop.lng}`;
    const gmapUrl = buildGoogleMapsUrl(stop.mapQuery, stop.lat, stop.lng);
    card.innerHTML = `
      <div class="map-stop-card-top">
        <span class="map-stop-card-title">${stop.isIg ? '📸 ' : `#${stop.order} `}${escapeHtml(stop.mapLabel)}</span>
        <span class="badge ${stop.isIg ? 'badge-gold' : stop.type === 'highlight' ? 'badge-vermilion' : 'badge-indigo'}">${escapeHtml(stop.time)}</span>
      </div>
      <div class="map-stop-card-meta">${escapeHtml(stop.mapQuery || stop.title)}</div>
      <p class="map-stop-card-desc">${escapeHtml(stop.detail)}</p>
      <div class="map-ext-links">
        <a href="${gmapUrl}" target="_blank" rel="noopener noreferrer">在 Google Maps 開啟 ↗</a>
        <a href="${osmUrl}" target="_blank" rel="noopener noreferrer">在 OpenStreetMap 開啟 ↗</a>
      </div>
    `;
  }

  function updateGoogleMapsEmbed(stop) {
    const iframe = document.getElementById('gmap-iframe');
    if (!iframe) return;
    const z = stop ? 15 : Math.min(15, Math.max(11, mapState.zoom));
    const q = stop && stop.mapQuery
      ? encodeURIComponent(stop.mapQuery)
      : `${(stop ? stop.lat : mapState.centerLat).toFixed(6)},${(stop ? stop.lng : mapState.centerLng).toFixed(6)}`;
    const url = `https://maps.google.com/maps?q=${q}&z=${z}&output=embed&hl=zh-TW`;
    if (iframe.getAttribute('src') !== url) {
      iframe.setAttribute('src', url);
    }
  }

  function syncMapProviderButtons() {
    document.querySelectorAll('.map-provider-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-map-provider') === (state.mapProvider || 'route'));
    });

    const zoomIn = document.getElementById('osm-zoom-in');
    const zoomOut = document.getElementById('osm-zoom-out');
    if (zoomIn) zoomIn.disabled = mapState.zoom >= 18;
    if (zoomOut) zoomOut.disabled = mapState.zoom <= 9;
  }

  function focusMapStop(stopId, scrollTimeline = true) {
    const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
    const stops = getDayStops(dayObj);
    const stop = stops.find((s) => s.id === stopId);
    if (!stop) return;

    mapState.activeStopId = stopId;
    mapState.centerLat = stop.lat;
    mapState.centerLng = stop.lng;
    if (mapState.zoom < 14 && !stop.skipFit) {
      mapState.zoom = 14;
    }
    renderOsmMap(dayObj);
    renderMapStopCard(stop);

    // Sync timeline highlight
    document.querySelectorAll('.timeline-card').forEach((c) => c.classList.remove('is-map-active'));
    const targetItem = document.querySelector(`[data-timeline-stop="${stopId}"]`);
    if (targetItem) {
      const card = targetItem.querySelector('.timeline-card');
      if (card) card.classList.add('is-map-active');
      if (scrollTimeline) {
        targetItem.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }

  function renderOfflineSchematicSvg(svgEl, width, height, pointsWithPos) {
    const gridLines = [];
    for (let x = 0; x < width; x += 48) {
      gridLines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${height}" stroke="#dfd6c5" stroke-width="1" />`);
    }
    for (let y = 0; y < height; y += 48) {
      gridLines.push(`<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="#dfd6c5" stroke-width="1" />`);
    }
    const labels = pointsWithPos
      .filter((p) => !p.stop.skipFit && p.x > 16 && p.x < width - 16 && p.y > 20 && p.y < height - 16)
      .map(
        (p) => `<text x="${p.x}" y="${p.y + 16}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#1d3557">${escapeHtml(p.stop.mapLabel)}</text>`
      )
      .join('');
    svgEl.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svgEl.innerHTML = `
      ${gridLines.join('')}
      <g transform="translate(18, 22)" opacity="0.55">
        <circle cx="0" cy="0" r="11" fill="#ffffff" stroke="#1d3557" stroke-width="1.2"/>
        <text x="0" y="4" text-anchor="middle" font-size="10" font-weight="700" fill="#c84b31">N</text>
      </g>
      <text x="12" y="${height - 10}" font-size="10" font-weight="600" fill="#717b8c">離線路線示意圖（連線後自動切換 OpenStreetMap）</text>
      ${labels}
    `;
  }

  function renderOsmMap(dayObj) {
    const viewport = document.getElementById('osm-viewport');
    const tilesLayer = document.getElementById('osm-tiles-layer');
    const offlineSvg = document.getElementById('osm-offline-svg');
    const routeSvg = document.getElementById('osm-route-svg');
    const markersLayer = document.getElementById('osm-markers-layer');
    const modeBadge = document.getElementById('map-mode-badge');
    const titleEl = document.getElementById('map-day-title');
    if (!viewport || !tilesLayer || !offlineSvg || !routeSvg || !markersLayer) return;

    const width = viewport.clientWidth || 400;
    const height = viewport.clientHeight || 400;
    const zoom = mapState.zoom;
    const centerWorld = latLngToWorldPx(mapState.centerLat, mapState.centerLng, zoom);
    const topLeftX = centerWorld.x - width / 2;
    const topLeftY = centerWorld.y - height / 2;
    const maxTile = Math.pow(2, zoom);

    if (titleEl) titleEl.textContent = `Day ${dayObj.day} 路線地圖（${dayObj.shortDate}）`;

    const stops = getDayStops(dayObj);
    const pointsWithPos = stops.map((stop) => {
      const wp = latLngToWorldPx(stop.lat, stop.lng, zoom);
      return {
        stop,
        x: wp.x - topLeftX,
        y: wp.y - topLeftY
      };
    });

    const provider = state.mapProvider || 'route';
    syncMapProviderButtons();
    viewport.classList.toggle('is-gmap', provider === 'gmap');

    if (provider === 'gmap') {
      const targetStop = stops.find((s) => s.id === mapState.activeStopId) || stops.find((s) => !s.skipFit) || stops[0];
      updateGoogleMapsEmbed(targetStop);
      if (modeBadge) modeBadge.textContent = navigator.onLine ? 'Google Maps 嵌入視窗（可縮放／街景）' : '目前離線，請切換「離線示意圖」';
      return;
    }

    // Tiles vs Offline SVG (standard OpenStreetMap tiles do not require an API key)
    const showOffline = provider === 'offline' || mapState.useOfflineSvg || !navigator.onLine;
    if (showOffline) {
      tilesLayer.innerHTML = '';
      offlineSvg.style.display = 'block';
      renderOfflineSchematicSvg(offlineSvg, width, height, pointsWithPos);
      if (modeBadge) modeBadge.textContent = '離線示意路線圖（按座標精準繪製）';
    } else {
      offlineSvg.style.display = 'none';
      if (modeBadge) modeBadge.textContent = `OpenStreetMap 互動路線圖 · Z${zoom}`;

      const startTileX = Math.floor(topLeftX / TILE_SIZE);
      const endTileX = Math.floor((topLeftX + width) / TILE_SIZE);
      const startTileY = Math.floor(topLeftY / TILE_SIZE);
      const endTileY = Math.floor((topLeftY + height) / TILE_SIZE);

      tilesLayer.innerHTML = '';
      mapState.tileFailedCount = 0;
      mapState.tileLoadedCount = 0;
      for (let tx = startTileX; tx <= endTileX; tx++) {
        for (let ty = startTileY; ty <= endTileY; ty++) {
          if (ty < 0 || ty >= maxTile) continue;
          const wrappedX = ((tx % maxTile) + maxTile) % maxTile;
          const img = document.createElement('img');
          img.alt = '';
          img.decoding = 'async';
          img.style.left = `${Math.round(tx * TILE_SIZE - topLeftX)}px`;
          img.style.top = `${Math.round(ty * TILE_SIZE - topLeftY)}px`;
          img.src = `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`;
          img.addEventListener('load', () => {
            mapState.tileLoadedCount += 1;
          });
          img.addEventListener('error', () => {
            mapState.tileFailedCount += 1;
            img.style.visibility = 'hidden';
            if (mapState.tileLoadedCount === 0 && mapState.tileFailedCount >= 2) {
              mapState.useOfflineSvg = true;
              renderOsmMap(dayObj);
            }
          });
          tilesLayer.appendChild(img);
        }
      }
    }

    // Route Polyline (chronological non-IG stops)
    const routePts = pointsWithPos.filter((p) => !p.stop.isIg);
    const polyPoints = routePts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    routeSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    routeSvg.innerHTML =
      routePts.length > 1
        ? `
          <polyline points="${polyPoints}" fill="none" stroke="#ffffff" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round" opacity="0.88" />
          <polyline points="${polyPoints}" fill="none" stroke="#1d3557" stroke-width="3" stroke-dasharray="6 5" stroke-linejoin="round" stroke-linecap="round" />
        `
        : '';

    // Markers
    markersLayer.innerHTML = pointsWithPos
      .map(({ stop, x, y }) => {
        if (x < -40 || x > width + 40 || y < -40 || y > height + 40) return '';
        const typeCls =
          stop.isIg
            ? 'is-ig'
            : stop.type === 'highlight'
              ? 'is-highlight'
              : stop.type === 'food'
                ? 'is-food'
                : stop.type === 'shop'
                  ? 'is-shop'
                  : '';
        const activeCls = mapState.activeStopId === stop.id ? 'is-active' : '';
        return `
          <button type="button" class="osm-marker ${typeCls} ${activeCls}" data-marker-id="${stop.id}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;" title="${escapeHtml(stop.mapLabel)}">
            <span class="osm-pin-label">${escapeHtml(stop.mapLabel)}</span>
            <span class="osm-pin-bubble">${escapeHtml(stop.badgeText)}</span>
            <span class="osm-pin-stem"></span>
          </button>`;
      })
      .join('');

    markersLayer.querySelectorAll('[data-marker-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        focusMapStop(btn.getAttribute('data-marker-id'), true);
      });
    });
  }

  function syncSidecarMapForDay(dayObj) {
    applyMapSidebarState();
    const stops = getDayStops(dayObj);
    mapState.activeStopId = null;
    mapState.useOfflineSvg = !navigator.onLine;
    // Defer measurement slightly so layout has painted
    requestAnimationFrame(() => {
      fitMapToStops(stops);
      renderOsmMap(dayObj);
      renderMapStopCard(stops.find((s) => !s.skipFit) || stops[0] || null);
    });
  }

  function setupSidecarMapControls() {
    if (mapState.initialized) return;
    mapState.initialized = true;

    const viewport = document.getElementById('osm-viewport');
    const toggleBtn = document.getElementById('toggle-map-btn');
    const closeBtn = document.getElementById('map-close-btn');
    const zoomInBtn = document.getElementById('map-zoom-in');
    const zoomOutBtn = document.getElementById('map-zoom-out');
    const osmZoomInBtn = document.getElementById('osm-zoom-in');
    const osmZoomOutBtn = document.getElementById('osm-zoom-out');
    const fitBtn = document.getElementById('map-fit-btn');

    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        state.mapOpen = !state.mapOpen;
        saveState();
        applyMapSidebarState();
        if (state.mapOpen) {
          const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
          requestAnimationFrame(() => renderOsmMap(dayObj));
        }
      });
    }

    document.querySelectorAll('.map-provider-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const provider = btn.getAttribute('data-map-provider');
        state.mapProvider = provider;
        if (provider === 'route' && navigator.onLine) {
          mapState.useOfflineSvg = false;
        }
        saveState();
        const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
        renderOsmMap(dayObj);
      });
    });

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        state.mapOpen = false;
        saveState();
        applyMapSidebarState();
      });
    }

    if (zoomInBtn) {
      zoomInBtn.addEventListener('click', () => {
        mapState.zoom = Math.min(18, mapState.zoom + 1);
        const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
        renderOsmMap(dayObj);
      });
    }

    if (zoomOutBtn) {
      zoomOutBtn.addEventListener('click', () => {
        mapState.zoom = Math.max(9, mapState.zoom - 1);
        const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
        renderOsmMap(dayObj);
      });
    }

    if (osmZoomInBtn) {
      osmZoomInBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        mapState.zoom = Math.min(18, mapState.zoom + 1);
        const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
        renderOsmMap(dayObj);
      });
    }

    if (osmZoomOutBtn) {
      osmZoomOutBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        mapState.zoom = Math.max(9, mapState.zoom - 1);
        const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
        renderOsmMap(dayObj);
      });
    }

    if (fitBtn) {
      fitBtn.addEventListener('click', () => {
        const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
        const stops = getDayStops(dayObj);
        fitMapToStops(stops);
        renderOsmMap(dayObj);
      });
    }

    if (viewport) {
      viewport.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.osm-marker') || e.target.closest('.osm-attribution') || e.target.closest('.osm-zoom-controls')) return;
        mapState.dragging = true;
        mapState.dragStartX = e.clientX;
        mapState.dragStartY = e.clientY;
        const wp = latLngToWorldPx(mapState.centerLat, mapState.centerLng, mapState.zoom);
        mapState.dragStartWorldX = wp.x;
        mapState.dragStartWorldY = wp.y;
        viewport.setPointerCapture(e.pointerId);
      });

      viewport.addEventListener('pointermove', (e) => {
        if (!mapState.dragging) return;
        const dx = e.clientX - mapState.dragStartX;
        const dy = e.clientY - mapState.dragStartY;
        const next = worldPxToLatLng(mapState.dragStartWorldX - dx, mapState.dragStartWorldY - dy, mapState.zoom);
        mapState.centerLat = Math.max(-85, Math.min(85, next.lat));
        mapState.centerLng = ((next.lng + 540) % 360) - 180;
        const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
        renderOsmMap(dayObj);
      });

      const endDrag = () => { mapState.dragging = false; };
      viewport.addEventListener('pointerup', endDrag);
      viewport.addEventListener('pointercancel', endDrag);

      viewport.addEventListener('wheel', (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 1 : -1;
        const nextZoom = Math.max(9, Math.min(18, mapState.zoom + delta));
        if (nextZoom !== mapState.zoom) {
          mapState.zoom = nextZoom;
          const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
          renderOsmMap(dayObj);
        }
      }, { passive: false });
    }

    window.addEventListener('resize', () => {
      if (state.activeView === 'days' && state.mapOpen) {
        const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
        renderOsmMap(dayObj);
      }
    });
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
    const allowedViews = ['days', 'food', 'landmarks', 'budget'];
    if (!allowedViews.includes(viewName)) viewName = 'days';
    state.activeView = viewName;
    saveState();

    document.querySelectorAll('.nav-tab').forEach((tab) => {
      tab.classList.toggle('active', tab.getAttribute('data-view') === viewName);
    });
    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });

    if (viewName === 'days' && tripData && state.mapOpen) {
      const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
      requestAnimationFrame(() => renderOsmMap(dayObj));
    }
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
      setupSidecarMapControls();
      setupConverter();
      setupChecklistForm();
      setupOfflineBackupActions();
      renderAll();
      registerServiceWorker();

      window.addEventListener('online', () => {
        mapState.useOfflineSvg = false;
        updateOnlineStatus();
        if (state.activeView === 'days' && state.mapOpen) {
          const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
          renderOsmMap(dayObj);
        }
        showToast('已重新連線（地圖已切換至 OpenStreetMap）');
      });
      window.addEventListener('offline', () => {
        mapState.useOfflineSvg = true;
        updateOnlineStatus();
        if (state.activeView === 'days' && state.mapOpen) {
          const dayObj = tripData.days.find((d) => d.day === state.activeDay) || tripData.days[0];
          renderOsmMap(dayObj);
        }
        showToast('已切換至離線模式，地圖改用座標示意圖');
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
