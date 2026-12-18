(() => {
  const connectionStatus = document.createElement("p");
  connectionStatus.className = "connection-status";
  connectionStatus.setAttribute("role", "status");
  connectionStatus.setAttribute("aria-live", "polite");
  document.querySelector(".site-header")?.insertAdjacentElement("afterend", connectionStatus);

  let offlineReady = false;
  const updateConnectionStatus = () => {
    connectionStatus.textContent = navigator.onLine
      ? offlineReady
        ? "目前已連線｜離線資料每小時檢查更新。地圖及外部連結仍需網絡。"
        : "目前已連線｜正在準備離線瀏覽。地圖及外部連結仍需網絡。"
      : "目前離線｜已儲存的頁面及旅程資料仍可瀏覽；地圖及外部連結需網絡。";
  };
  updateConnectionStatus();
  window.addEventListener("online", updateConnectionStatus);
  window.addEventListener("offline", updateConnectionStatus);

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js")
      .then((registration) => {
        offlineReady = true;
        updateConnectionStatus();

        const checkForUpdates = () => {
          if (!navigator.onLine) return;
          registration.update().catch((error) => {
            console.warn("無法檢查網站更新。", error);
          });
        };
        window.addEventListener("online", checkForUpdates);
        window.setInterval(checkForUpdates, 60 * 60 * 1000);
      })
      .catch((error) => {
        console.error("無法啟用離線瀏覽。", error);
        connectionStatus.textContent = navigator.onLine
          ? "目前已連線｜離線瀏覽未能啟用，請重新載入頁面。"
          : "目前離線｜離線瀏覽尚未啟用，請連線後重新載入頁面。";
      });
  } else {
    connectionStatus.textContent = navigator.onLine
      ? "目前已連線｜此瀏覽器不支援離線瀏覽。"
      : "目前離線｜此瀏覽器不支援離線瀏覽。";
  }

  const navToggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".primary-nav");
  if (navToggle && nav) {
    navToggle.addEventListener("click", () => {
      const expanded = navToggle.getAttribute("aria-expanded") === "true";
      navToggle.setAttribute("aria-expanded", String(!expanded));
      nav.classList.toggle("open", !expanded);
    });
  }

  const dayFilterButtons = document.querySelectorAll("[data-day-filter]");
  const itineraryDays = document.querySelectorAll("[data-itinerary-day]");
  if (dayFilterButtons.length && itineraryDays.length) {
    const showDay = (dayId) => {
      itineraryDays.forEach((day) => { day.hidden = day.dataset.itineraryDay !== dayId; });
      dayFilterButtons.forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.dayFilter === dayId));
      });
    };
    dayFilterButtons.forEach((button) => {
      button.addEventListener("click", () => showDay(button.dataset.dayFilter));
    });
    showDay(dayFilterButtons[0].dataset.dayFilter);
  }

  const mapPlace = document.querySelector("#map-place");
  const mapFrame = document.querySelector("#google-map");
  if (mapPlace && mapFrame) {
    mapPlace.addEventListener("change", () => {
      mapFrame.src = `https://maps.google.com/maps?q=${encodeURIComponent(mapPlace.value)}&output=embed`;
    });
  }

  const dayMapDialog = document.querySelector("#day-map-dialog");
  const dayMapCanvas = document.querySelector("#day-map-canvas");
  const dayMapTitle = document.querySelector("#day-map-title");
  const dayMapStatus = document.querySelector("#day-map-status");
  const dayMapAttractionList = document.querySelector("#day-map-attraction-list");
  const dayMapButtons = document.querySelectorAll("[data-open-day-map]");
  const attractionPhotos = {
    tainanNightMarket: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/20/The_Garden_Night_Market_in_Tainan_2014-05-29.jpg/960px-The_Garden_Night_Market_in_Tainan_2014-05-29.jpg",
      alt: "台南花園夜市攤位與人潮",
      author: "雲端網",
      source: "https://commons.wikimedia.org/wiki/File:The_Garden_Night_Market_in_Tainan_2014-05-29.jpg",
      license: "CC BY 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by/2.0/"
    },
    literatureMuseum: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/14/Side_view_of_the_National_Museum_of_Taiwan_Literature.jpg/960px-Side_view_of_the_National_Museum_of_Taiwan_Literature.jpg",
      alt: "國立臺灣文學館側面與戶外雕塑",
      author: "Lchung9779",
      source: "https://commons.wikimedia.org/wiki/File:Side_view_of_the_National_Museum_of_Taiwan_Literature.jpg",
      license: "CC0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/"
    },
    hayashiStore: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Hayashi_Department_Store_in_Tainan%2C_Taiwan_%28%E6%9E%97%E7%99%BE%E8%B2%A8%EF%BC%89.jpg/960px-Hayashi_Department_Store_in_Tainan%2C_Taiwan_%28%E6%9E%97%E7%99%BE%E8%B2%A8%EF%BC%89.jpg",
      alt: "台南林百貨歷史建築外觀",
      author: "Lchung9779",
      source: "https://commons.wikimedia.org/wiki/File:Hayashi_Department_Store_in_Tainan,_Taiwan_(林百貨）.jpg",
      license: "CC0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/"
    },
    chimeiMuseum: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/Chimei_museum1.jpg/960px-Chimei_museum1.jpg",
      alt: "奇美博物館戶外阿波羅噴泉",
      author: "E21201",
      source: "https://commons.wikimedia.org/wiki/File:Chimei_museum1.jpg",
      license: "Public domain",
      licenseUrl: "https://commons.wikimedia.org/wiki/Template:PD-self"
    },
    pier2: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c6/Pier-2_Art_Center.jpg/960px-Pier-2_Art_Center.jpg",
      alt: "高雄駁二藝術特區倉庫建築",
      author: "Anav Rin",
      source: "https://commons.wikimedia.org/wiki/File:Pier-2_Art_Center.jpg",
      license: "CC BY 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by/2.0/"
    },
    musicCenter: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bb/Kaohsiung_Music_Center_and_Great_Tiger_Bridge_during_2022_Taiwan_Lantern_Festival.jpg/960px-Kaohsiung_Music_Center_and_Great_Tiger_Bridge_during_2022_Taiwan_Lantern_Festival.jpg",
      alt: "夜間點燈的高雄流行音樂中心與大港橋",
      author: "Y.-C. Tsai (Tiouraren)",
      source: "https://commons.wikimedia.org/wiki/File:Kaohsiung_Music_Center_and_Great_Tiger_Bridge_during_2022_Taiwan_Lantern_Festival.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/"
    },
    cijinOldStreet: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c0/%E6%97%97%E6%B4%A5%E5%8D%80%E6%97%97%E6%B4%A5%E8%80%81%E8%A1%97.jpg/960px-%E6%97%97%E6%B4%A5%E5%8D%80%E6%97%97%E6%B4%A5%E8%80%81%E8%A1%97.jpg",
      alt: "旗津輪渡站前的旗津老街",
      author: "雅婕",
      source: "https://commons.wikimedia.org/wiki/File:旗津區旗津老街.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/"
    },
    kaohsiungLighthouse: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Kaohsiung_Taiwan_Kaohsiung-Lighthouse-01.jpg/960px-Kaohsiung_Taiwan_Kaohsiung-Lighthouse-01.jpg",
      alt: "旗後山上的高雄燈塔",
      author: "CEphoto, Uwe Aranas",
      source: "https://commons.wikimedia.org/wiki/File:Kaohsiung_Taiwan_Kaohsiung-Lighthouse-01.jpg",
      license: "CC BY-SA 3.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/"
    },
    cijinTunnel: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/%E6%97%97%E6%B4%A5%E9%9A%A7%E9%81%93.jpg/960px-%E6%97%97%E6%B4%A5%E9%9A%A7%E9%81%93.jpg",
      alt: "旗津隧道入口及海岸景觀",
      author: "魏琬臻",
      source: "https://commons.wikimedia.org/wiki/File:旗津隧道.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/"
    },
    cijinCoast: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3c/%E6%97%97%E6%B4%A5%E6%B5%B7%E6%B4%8B%E5%85%AC%E5%9C%92_Cijin_Coast_Park_-_panoramio.jpg/960px-%E6%97%97%E6%B4%A5%E6%B5%B7%E6%B4%8B%E5%85%AC%E5%9C%92_Cijin_Coast_Park_-_panoramio.jpg",
      alt: "旗津海洋公園海岸景觀",
      author: "Foxy Who",
      source: "https://commons.wikimedia.org/wiki/File:旗津海洋公園_Cijin_Coast_Park_-_panoramio.jpg",
      license: "CC BY-SA 3.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/"
    },
    cijinRainbowChurch: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/%E3%80%90%E9%AB%98%E9%9B%84%E6%99%AF%E9%BB%9E%E3%80%91%E6%97%97%E6%B4%A5%E5%BD%A9%E8%99%B9%E6%95%99%E5%A0%82_%2831389715851%29.jpg/960px-%E3%80%90%E9%AB%98%E9%9B%84%E6%99%AF%E9%BB%9E%E3%80%91%E6%97%97%E6%B4%A5%E5%BD%A9%E8%99%B9%E6%95%99%E5%A0%82_%2831389715851%29.jpg",
      alt: "旗津彩虹教堂",
      author: "fullfen666",
      source: "https://commons.wikimedia.org/wiki/File:【高雄景點】旗津彩虹教堂_(31389715851).jpg",
      license: "CC BY-SA 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0/"
    },
    cijinView: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/db/Cijin_District_view_from_Mt_QiHou.jpg/960px-Cijin_District_view_from_Mt_QiHou.jpg",
      alt: "從旗後山遠眺旗津夜景",
      author: "Peellden",
      source: "https://commons.wikimedia.org/wiki/File:Cijin_District_view_from_Mt_QiHou.jpg",
      license: "CC BY 3.0",
      licenseUrl: "https://creativecommons.org/licenses/by/3.0/"
    },
    skmPark: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d4/SKM_Park_Outlets_at_night_20231220.jpg/960px-SKM_Park_Outlets_at_night_20231220.jpg",
      alt: "夜間的 SKM Park Outlets 高雄草衙",
      author: "Cypp0847",
      source: "https://commons.wikimedia.org/wiki/File:SKM_Park_Outlets_at_night_20231220.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/"
    }
  };
  const dayMaps = {
    "day-01": {
      title: "Day 1 地圖",
      attractions: [
        { name: "武聖夜市", description: "台南夜市氛圍參考圖；照片拍攝地為花園夜市，並非武聖夜市。", photo: "tainanNightMarket" }
      ],
      stops: [
        { name: "港珠澳大橋澳門口岸", coordinates: [22.2017231, 113.5781264] },
        { name: "香港國際機場", coordinates: [22.3125986, 113.9172999] },
        { name: "高雄國際機場", coordinates: [22.5750233, 120.3518671] },
        { name: "高雄車站", coordinates: [22.6394421, 120.304021] },
        { name: "台南車站", coordinates: [22.9982753, 120.2135435] },
        { name: "台南大飯店", coordinates: [22.9970293, 120.2108357] },
        { name: "阿蓮牛肉湯-台南公園店", coordinates: [22.9948553, 120.205401] },
        { name: "武聖夜市", coordinates: [23.0040409, 120.1905107] }
      ]
    },
    "day-02": {
      title: "Day 2 地圖",
      attractions: [
        { name: "國立臺灣文學館", description: "由日治時期建築改建，館內展出臺灣文學相關典藏與展覽。", photo: "literatureMuseum" },
        { name: "林百貨", description: "台南代表性的歷史百貨建築，現有文創商店與展覽空間。", photo: "hayashiStore" },
        { name: "奇美博物館", description: "以藝術、樂器、兵器與自然史典藏聞名，並有戶外園區。", photo: "chimeiMuseum" }
      ],
      stops: [
        { name: "台南大飯店", coordinates: [22.9970293, 120.2108357] },
        { name: "國立臺灣文學館", coordinates: [22.9918006, 120.2043739] },
        { name: "林百貨", coordinates: [22.9917101, 120.2025267] },
        { name: "奇美博物館", coordinates: [22.9344589, 120.226462] },
        { name: "南紡購物中心", coordinates: [22.9911067, 120.2330381] }
      ]
    },
    "day-03": {
      title: "Day 3 地圖",
      attractions: [
        { name: "駁二藝術特區", description: "由港區倉庫群活化而成，可漫步欣賞展覽與公共藝術。", photo: "pier2" },
        { name: "高雄流行音樂中心", description: "港灣旁的流行音樂場館，夜間建築燈光與水岸景色相映。", photo: "musicCenter" },
      ],
      stops: [
        { name: "台南車站", coordinates: [22.9982753, 120.2135435] },
        { name: "高雄車站", coordinates: [22.6394421, 120.304021] },
        { name: "O4 前金站", coordinates: [22.6289683, 120.2946284] },
        { name: "喜迎旅店", coordinates: [22.6302, 120.298] },
        { name: "駁二藝術特區", coordinates: [22.619526, 120.2816179] },
        { name: "高雄流行音樂中心", coordinates: [22.6183599, 120.2921417] },
        { name: "喜迎旅店", coordinates: [22.6302, 120.298] }
      ]
    },
    "day-04": {
      title: "Day 4 地圖",
      attractions: [
        { name: "旗津海產店・旗津老街", description: "鄰近旗津輪渡站，中午於旗津海產店用餐，並可於老街選購伴手禮。", photo: "cijinOldStreet" },
        { name: "高雄燈塔（旗後燈塔）", description: "旗後山上的白色燈塔，可眺望港口與旗津海岸。", photo: "kaohsiungLighthouse" },
        { name: "旗津星空隧道", description: "由舊軍事隧道整修而成，步行可穿越旗後山至海岸一側。", photo: "cijinTunnel" },
        { name: "旗津海水浴場", description: "預留海邊散步時間；配圖為鄰近的旗津海洋公園海岸景觀。", photo: "cijinCoast" },
        { name: "旗津彩虹教堂", description: "海岸旁的彩色裝置地標，適合停留拍照。", photo: "cijinRainbowChurch" },
        { name: "旗津海珍珠", description: "海岸地標；配圖為從旗後山遠眺的旗津夜景，並非海珍珠特寫。", photo: "cijinView" }
      ],
      stops: [
        { name: "喜迎旅店", coordinates: [22.6302, 120.298] },
        { name: "美麗島站", coordinates: [22.63252, 120.30203] },
        { name: "哈瑪星站", coordinates: [22.6195, 120.274] },
        { name: "鼓山輪渡站", coordinates: [22.6198948, 120.2700121] },
        { name: "旗津輪渡站", coordinates: [22.6139102, 120.2697572] },
        { name: "旗津海產店（旗津老街）", coordinates: [22.6132587, 120.2685789] },
        { name: "高雄燈塔（旗後燈塔）", coordinates: [22.6142256, 120.2671891] },
        { name: "旗津星空隧道", coordinates: [22.6128856, 120.2641397] },
        { name: "旗津海水浴場", coordinates: [22.6071214, 120.2690771] },
        { name: "旗津彩虹教堂", coordinates: [22.6022647, 120.2733979] },
        { name: "旗津海珍珠", coordinates: [22.5996252, 120.2758609] },
        { name: "旗津輪渡站", coordinates: [22.6139102, 120.2697572] },
        { name: "鼓山輪渡站", coordinates: [22.6198948, 120.2700121] },
        { name: "哈瑪星站", coordinates: [22.6195, 120.274] },
        { name: "六合夜市（莊記海產粥）", coordinates: [22.6317, 120.2994] },
        { name: "喜迎旅店", coordinates: [22.6302, 120.298] }
      ]
    },
    "day-05": {
      title: "Day 5 地圖",
      attractions: [
        { name: "SKM Park Outlets 高雄草衙", description: "購物與用餐安排地點，照片呈現園區夜間外觀。", photo: "skmPark" }
      ],
      stops: [
        { name: "喜迎旅店", coordinates: [22.6302, 120.298] },
        { name: "SKM Park Outlets 高雄草衙", coordinates: [22.5829532, 120.329191] },
        { name: "捷運草衙站", coordinates: [22.5805, 120.3335] },
        { name: "高雄國際機場", coordinates: [22.5750233, 120.3518671] },
        { name: "香港國際機場", coordinates: [22.3125986, 113.9172999] },
        { name: "港珠澳大橋澳門口岸", coordinates: [22.2017231, 113.5781264] }
      ]
    }
  };

  const renderDayMapAttractions = (attractions = []) => {
    if (!dayMapAttractionList) return;
    dayMapAttractionList.replaceChildren();
    attractions.forEach((attraction) => {
      const photo = attractionPhotos[attraction.photo];
      if (!photo) {
        console.error(`找不到景點照片資料：${attraction.photo}`);
        return;
      }
      const card = document.createElement("article");
      card.className = "day-map-attraction-card";
      const image = document.createElement("img");
      image.src = photo.src;
      image.alt = photo.alt;
      image.loading = "lazy";
      image.decoding = "async";
      const copy = document.createElement("div");
      copy.className = "day-map-attraction-copy";
      const title = document.createElement("h4");
      title.textContent = attraction.name;
      const description = document.createElement("p");
      description.textContent = attraction.description;
      const attribution = document.createElement("div");
      attribution.className = "day-map-attribution";
      const sourceLink = document.createElement("a");
      sourceLink.href = photo.source;
      sourceLink.target = "_blank";
      sourceLink.rel = "noopener noreferrer";
      sourceLink.textContent = `圖片：${photo.author}`;
      const licenseLink = document.createElement("a");
      licenseLink.href = photo.licenseUrl;
      licenseLink.target = "_blank";
      licenseLink.rel = "noopener noreferrer";
      licenseLink.textContent = photo.license;
      attribution.append(sourceLink, document.createTextNode(" · "), licenseLink);
      copy.append(title, description, attribution);
      card.append(image, copy);
      dayMapAttractionList.append(card);
    });
  };

  if (dayMapDialog && dayMapCanvas && dayMapTitle) {
    const leaflet = window.L;
    if (!leaflet) {
      dayMapButtons.forEach((button) => { button.disabled = true; });
      if (dayMapStatus) dayMapStatus.textContent = "地圖元件無法載入。";
    } else {
      let map;
      let routeLayer;
      let stopLayer;
      dayMapButtons.forEach((button) => {
        button.addEventListener("click", () => {
          const dayMap = dayMaps[button.dataset.openDayMap];
          if (!dayMap) return;
          dayMapTitle.textContent = dayMap.title;
          renderDayMapAttractions(dayMap.attractions);
          if (!dayMapDialog.open) dayMapDialog.showModal();
          if (!map) {
            map = leaflet.map(dayMapCanvas, { scrollWheelZoom: false });
            routeLayer = leaflet.layerGroup().addTo(map);
            stopLayer = leaflet.layerGroup().addTo(map);
            const tiles = leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
              attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
              maxZoom: 19
            });
            tiles.on("load", () => {
              if (dayMapStatus) dayMapStatus.hidden = true;
            });
            tiles.addTo(map);
          }
          routeLayer.clearLayers();
          stopLayer.clearLayers();
          const coordinates = dayMap.stops.map((stop) => stop.coordinates);
          leaflet.polyline(coordinates, { color: "#547a57", opacity: 0.85, weight: 3 }).addTo(routeLayer);
          dayMap.stops.forEach((stop, index) => {
            const marker = leaflet.marker(stop.coordinates, {
              icon: leaflet.divIcon({
                className: "day-map-marker",
                html: `<span>${index + 1}</span>`,
                iconSize: [30, 30],
                iconAnchor: [15, 15]
              })
            });
            const [latitude, longitude] = stop.coordinates;
            marker.bindPopup(
              `<strong>${stop.name}</strong><br><a href="https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}" target="_blank" rel="noopener noreferrer">在 OpenStreetMap 開啟</a>`
            );
            marker.addTo(stopLayer);
          });
          requestAnimationFrame(() => {
            map.invalidateSize();
            map.fitBounds(leaflet.latLngBounds(coordinates), { maxZoom: 13, padding: [24, 24] });
          });
        });
      });
      dayMapDialog.querySelector("[data-close-day-map]")?.addEventListener("click", () => dayMapDialog.close());
      dayMapDialog.addEventListener("click", (event) => {
        if (event.target === dayMapDialog) dayMapDialog.close();
      });
    }
  }

  const guideDialog = document.querySelector("#guide-dialog");
  const guideSections = guideDialog?.querySelectorAll("[data-guide-id]") || [];
  const guideTitle = guideDialog?.querySelector("#guide-title");
  const defaultGuideTitle = guideTitle?.textContent || "";
  const makeMapLink = (place) => {
    const link = document.createElement("a");
    link.className = "itinerary-map-link";
    link.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Maps";
    link.setAttribute("aria-label", `在 Google Maps 開啟${place}`);
    return link;
  };
  guideSections.forEach((section) => {
    if (section.dataset.mapPlace) {
      section.append(makeMapLink(section.dataset.mapPlace));
    }
  });
  document.querySelectorAll(".itinerary-guide-button").forEach((button) => {
    const section = [...guideSections].find((item) => item.dataset.guideId === button.dataset.guideId);
    if (section?.dataset.mapPlace) {
      button.insertAdjacentElement("afterend", makeMapLink(section.dataset.mapPlace));
    }
  });
  document.querySelectorAll(".timeline [data-map-places]").forEach((stop) => {
    const places = stop.dataset.mapPlaces.split("|").map((place) => place.trim()).filter(Boolean);
    const paragraph = stop.querySelector("p");
    if (!places.length || !paragraph || paragraph.querySelector(".itinerary-map-link")) return;
    paragraph.append(document.createElement("br"), makeMapLink(places[places.length - 1]));
  });
  document.querySelectorAll(".timeline [data-tags]").forEach((stop) => {
    const title = stop.querySelector("p strong");
    const tags = stop.dataset.tags.split("|").map((tag) => tag.trim()).filter(Boolean);
    if (!title || !tags.length) return;
    const tagList = document.createElement("span");
    tagList.className = "itinerary-tags";
    tagList.setAttribute("aria-label", "行程類別");
    tags.forEach((tag) => {
      const badge = document.createElement("span");
      badge.className = "itinerary-tag";
      badge.textContent = tag;
      tagList.append(badge);
    });
    title.insertAdjacentElement("afterend", tagList);
  });
  document.querySelectorAll("[data-open-guide]").forEach((button) => {
    button.addEventListener("click", () => {
      const selectedGuide = button.dataset.guideId;
      const selectedSection = [...guideSections].find((section) => section.dataset.guideId === selectedGuide);
      guideSections.forEach((section) => {
        section.hidden = Boolean(selectedGuide && section.dataset.guideId !== selectedGuide);
      });
      if (guideTitle) guideTitle.textContent = selectedSection?.dataset.guideTitle || defaultGuideTitle;
      guideDialog?.showModal();
    });
  });
  document.querySelectorAll("[data-close-guide]").forEach((button) => {
    button.addEventListener("click", () => guideDialog?.close());
  });
  guideDialog?.addEventListener("click", (event) => {
    if (event.target === guideDialog) guideDialog.close();
  });
  guideDialog?.addEventListener("close", () => {
    guideSections.forEach((section) => { section.hidden = false; });
    if (guideTitle) guideTitle.textContent = defaultGuideTitle;
  });

  const billForm = document.querySelector("#bill-form");
  if (billForm) {
    const storageKey = "trip-261219-bills-v1";
    const travelers = ["Kelvin", "Oscar", "Tommy", "Cyrus"];
    const billName = document.querySelector("#bill-name");
    const billTotal = document.querySelector("#bill-total");
    const customShares = document.querySelector("#custom-shares");
    const splitFeedback = document.querySelector("#split-feedback");
    const billStatus = document.querySelector("#bill-status");
    const billRecords = document.querySelector("#bill-records");
    const billPhotos = new Map();
    let records = [];
    let storageReady = true;
    const formatMoney = (cents) => `NT$ ${(cents / 100).toLocaleString("en-US", {
      minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2
    })}`;
    const toCents = (value) => {
      const amount = Number(value);
      if (!Number.isFinite(amount) || amount < 0 || amount > Number.MAX_SAFE_INTEGER / 100) return null;
      const cents = Math.round(amount * 100);
      return Number.isSafeInteger(cents) ? cents : null;
    };
    const isSavedBill = (bill) => Boolean(
      bill && typeof bill.id === "string" && typeof bill.name === "string" &&
      typeof bill.category === "string" && travelers.includes(bill.payer) &&
      Number.isSafeInteger(bill.totalCents) && bill.totalCents > 0 &&
      (bill.splitMode === "equal" || bill.splitMode === "custom") &&
      typeof bill.createdAt === "string" && Array.isArray(bill.shares) &&
      bill.shares.length > 0 && new Set(bill.shares.map((share) => share?.name)).size === bill.shares.length &&
      bill.shares.every((share) =>
        share && travelers.includes(share.name) &&
        Number.isSafeInteger(share.amountCents) && share.amountCents >= 0) &&
      bill.shares.reduce((sum, share) => sum + share.amountCents, 0) === bill.totalCents
    );
    const setStatus = (message) => { billStatus.textContent = message; };
    const persist = (nextRecords) => {
      if (!storageReady) return false;
      try {
        localStorage.setItem(storageKey, JSON.stringify(nextRecords));
        records = nextRecords;
        return true;
      } catch (error) {
        console.error("無法儲存本機帳單資料。", error);
        setStatus("無法儲存帳單，請檢查瀏覽器的本機儲存空間。");
        return false;
      }
    };
    const selectedParticipants = () => [
      ...billForm.querySelectorAll('input[name="participant"]:checked')
    ].map((input) => input.value);
    const splitMode = () => billForm.querySelector('input[name="split-mode"]:checked').value;
    const getCustomShareAmounts = () => {
      const inputs = [...customShares.querySelectorAll("input[data-share]")];
      let sumCents = 0;
      let complete = inputs.length > 0;
      const shares = inputs.map((input) => {
        const amountCents = input.value === "" ? null : toCents(input.value);
        if (amountCents === null) complete = false;
        else sumCents += amountCents;
        return { name: input.dataset.share, amountCents };
      });
      return { shares, sumCents, complete };
    };
    const equalShares = (totalCents, participants) => {
      const baseCents = Math.floor(totalCents / participants.length);
      const remainder = totalCents % participants.length;
      return participants.map((name, index) => ({
        name,
        amountCents: baseCents + (index < remainder ? 1 : 0)
      }));
    };
    const updateSplitFeedback = () => {
      const participants = selectedParticipants();
      const totalCents = toCents(billTotal.value);
      if (!participants.length) {
        splitFeedback.textContent = "請至少選擇一位參與者。";
        return;
      }
      if (totalCents === null || totalCents < 1) {
        splitFeedback.textContent = "輸入帳單總額後即可預覽分攤金額。";
        return;
      }
      if (splitMode() === "equal") {
        const amounts = equalShares(totalCents, participants)
          .map((share) => `${share.name} ${formatMoney(share.amountCents)}`);
        splitFeedback.textContent = `平分金額：${amounts.join("、")}。`;
        return;
      }
      const custom = getCustomShareAmounts();
      if (!custom.complete) {
        splitFeedback.textContent = `已輸入 ${formatMoney(custom.sumCents)}；尚需填妥各人金額，並令合計等於 ${formatMoney(totalCents)}。`;
      } else if (custom.sumCents !== totalCents) {
        const difference = Math.abs(totalCents - custom.sumCents);
        splitFeedback.textContent = `分攤合計 ${formatMoney(custom.sumCents)}，${custom.sumCents < totalCents ? "尚差" : "超出"} ${formatMoney(difference)}。`;
      } else {
        splitFeedback.textContent = `各人分攤合計為 ${formatMoney(custom.sumCents)}，金額正確。`;
      }
    };
    const renderCustomShares = () => {
      customShares.hidden = splitMode() !== "custom";
      if (!customShares.hidden) {
        const previousAmounts = new Map(
          [...customShares.querySelectorAll("input[data-share]")]
            .map((input) => [input.dataset.share, input.value])
        );
        customShares.replaceChildren();
        selectedParticipants().forEach((name) => {
          const label = document.createElement("label");
          label.className = "custom-share-field";
          label.append(document.createTextNode(`${name} 分攤金額`));
          const input = document.createElement("input");
          input.type = "number";
          input.min = "0";
          input.step = "0.01";
          input.inputMode = "decimal";
          input.required = true;
          input.disabled = !storageReady;
          input.dataset.share = name;
          input.value = previousAmounts.get(name) || "";
          input.setAttribute("aria-label", `${name} 分攤金額`);
          input.addEventListener("input", updateSplitFeedback);
          label.append(input);
          customShares.append(label);
        });
      }
      updateSplitFeedback();
    };
    const formatDate = (date) => new Intl.DateTimeFormat("zh-TW", {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(new Date(date));
    const makeElement = (tag, className, text) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== undefined) element.textContent = text;
      return element;
    };
    const saveBlob = (blob, filename) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const renderRecords = () => {
      billRecords.replaceChildren();
      document.querySelector("#bill-count").textContent = String(records.length);
      document.querySelector("#bill-empty").hidden = records.length > 0;
      document.querySelector("#export-bills").disabled = records.length === 0;
      document.querySelector("#clear-bills").disabled = records.length === 0 || !storageReady;
      records.forEach((bill) => {
        const card = makeElement("article", "bill-record-card");
        const header = makeElement("div", "bill-record-header");
        const heading = makeElement("h3", "", bill.name);
        const total = makeElement("strong", "bill-record-total", formatMoney(bill.totalCents));
        header.append(heading, total);
        card.append(header);
        card.append(makeElement("p", "bill-record-meta", `${bill.category} · ${formatDate(bill.createdAt)}`));
        card.append(makeElement("p", "bill-record-payer", `${bill.payer} 付款 ${formatMoney(bill.totalCents)}`));
        const shareList = makeElement("ul", "bill-share-list");
        bill.shares.forEach((share) => {
          shareList.append(makeElement("li", "", `${share.name}：${formatMoney(share.amountCents)}`));
        });
        card.append(shareList);
        const actions = makeElement("div", "bill-record-actions");
        const imageButton = makeElement("button", "button button-small button-dark", "下載相片／明細圖");
        imageButton.type = "button";
        imageButton.addEventListener("click", () => { void downloadBillImage(bill); });
        const removeButton = makeElement("button", "button button-small button-muted", "刪除");
        removeButton.type = "button";
        removeButton.addEventListener("click", () => {
          const nextRecords = records.filter((record) => record.id !== bill.id);
          if (persist(nextRecords)) {
            billPhotos.delete(bill.id);
            renderRecords();
            setStatus(`已刪除「${bill.name}」。`);
          }
        });
        actions.append(imageButton, removeButton);
        if (billPhotos.has(bill.id)) {
          actions.append(makeElement("span", "bill-photo-tag", "已附帳單照片"));
        }
        card.append(actions);
        billRecords.append(card);
      });
    };
    const csvCell = (value) => {
      let text = String(value);
      if (/^\s*[=+\-@]/.test(text)) text = `'${text}`;
      return `"${text.replaceAll('"', '""')}"`;
    };
    const exportCsv = () => {
      const header = ["日期", "帳單名稱", "類別", "帳單總額(TWD)", "付款人", "付款金額(TWD)", "分攤方式", "參與者", "分攤金額(TWD)"];
      const lines = [header, ...records.flatMap((bill) => bill.shares.map((share) => [
        bill.createdAt,
        bill.name,
        bill.category,
        (bill.totalCents / 100).toFixed(2),
        bill.payer,
        (bill.totalCents / 100).toFixed(2),
        bill.splitMode === "equal" ? "平分" : "自訂",
        share.name,
        (share.amountCents / 100).toFixed(2)
      ]))];
      const csv = `\uFEFF${lines.map((line) => line.map(csvCell).join(",")).join("\r\n")}`;
      saveBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), "trip-bills.csv");
      setStatus("已下載帳單 CSV。");
    };
    const loadReceipt = (file) => new Promise((resolve, reject) => {
      const source = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(source);
        resolve(image);
      };
      image.onerror = () => {
        URL.revokeObjectURL(source);
        reject(new Error("無法讀取這張帳單照片。"));
      };
      image.src = source;
    });
    const drawBillImage = async (bill, photo) => {
      const width = 1200;
      const image = photo ? await loadReceipt(photo) : null;
      const scale = image ? Math.min(width / image.naturalWidth, 1500 / image.naturalHeight, 1) : 1;
      const imageWidth = image ? image.naturalWidth * scale : 0;
      const imageHeight = image ? image.naturalHeight * scale : 190;
      const panelHeight = 390 + bill.shares.length * 52;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = imageHeight + panelHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("瀏覽器無法建立圖片畫布。");
      context.fillStyle = image ? "#dce8df" : "#164b42";
      context.fillRect(0, 0, width, imageHeight);
      if (image) {
        context.drawImage(image, (width - imageWidth) / 2, 0, imageWidth, imageHeight);
      } else {
        context.fillStyle = "#ffffff";
        context.font = "700 48px sans-serif";
        context.fillText("帳單明細", 72, 92);
        context.font = "28px sans-serif";
        context.fillText("未附帳單照片", 72, 142);
      }
      context.fillStyle = "#f7f5ef";
      context.fillRect(0, imageHeight, width, panelHeight);
      context.fillStyle = "#ffffff";
      context.fillRect(48, imageHeight + 28, width - 96, panelHeight - 56);
      context.fillStyle = "#62706c";
      context.font = "24px sans-serif";
      context.fillText(`${bill.category}　·　${formatDate(bill.createdAt)}`, 82, imageHeight + 92);
      context.fillStyle = "#164b42";
      context.font = "700 46px sans-serif";
      context.fillText(bill.name, 82, imageHeight + 158, width - 164);
      context.font = "30px sans-serif";
      context.fillText(`總額 ${formatMoney(bill.totalCents)}　·　付款人 ${bill.payer}`, 82, imageHeight + 218);
      context.font = "700 27px sans-serif";
      context.fillText(`分攤明細（${bill.splitMode === "equal" ? "平分" : "自訂"}）`, 82, imageHeight + 278);
      context.font = "27px sans-serif";
      bill.shares.forEach((share, index) => {
        context.fillText(`${share.name}　${formatMoney(share.amountCents)}`, 82, imageHeight + 328 + index * 52);
      });
      return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error("瀏覽器無法產生帳單圖片。"));
        }, "image/png");
      });
    };
    async function downloadBillImage(bill) {
      setStatus(`正在製作「${bill.name}」的帳單圖片…`);
      try {
        const blob = await drawBillImage(bill, billPhotos.get(bill.id));
        saveBlob(blob, `bill-${bill.createdAt.slice(0, 10)}.png`);
        setStatus(`已下載「${bill.name}」的帳單圖片。`);
      } catch (error) {
        console.error("無法製作帳單圖片。", error);
        setStatus(error instanceof Error ? error.message : "無法製作帳單圖片。");
      }
    }

    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (!Array.isArray(saved) || saved.some((bill) => !isSavedBill(bill))) {
        throw new Error("本機帳單資料格式無效。");
      }
      records = saved;
    } catch (error) {
      storageReady = false;
      console.error("無法讀取本機帳單資料。", error);
      setStatus("無法讀取本機帳單資料；為避免覆蓋原有資料，請檢查瀏覽器儲存設定。");
      billForm.querySelectorAll("input, select, button").forEach((input) => { input.disabled = true; });
    }

    billForm.querySelectorAll('input[name="participant"]').forEach((input) => {
      input.addEventListener("change", renderCustomShares);
    });
    billForm.querySelectorAll('input[name="split-mode"]').forEach((input) => {
      input.addEventListener("change", renderCustomShares);
    });
    billTotal.addEventListener("input", updateSplitFeedback);
    document.querySelector("#export-bills").addEventListener("click", exportCsv);
    document.querySelector("#clear-bills").addEventListener("click", () => {
      if (persist([])) {
        billPhotos.clear();
        renderRecords();
        setStatus("已清除所有帳單。");
      }
    });
    billForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!storageReady) return;
      const totalCents = toCents(billTotal.value);
      const participants = selectedParticipants();
      if (!participants.length) {
        setStatus("請至少選擇一位參與者。");
        return;
      }
      if (totalCents === null || totalCents < 1) {
        setStatus("請輸入有效的帳單總額。");
        return;
      }
      let shares;
      if (splitMode() === "equal") {
        shares = equalShares(totalCents, participants);
      } else {
        const custom = getCustomShareAmounts();
        if (!custom.complete || custom.sumCents !== totalCents) {
          setStatus(`各人分攤金額必須完整填寫，且合計等於 ${formatMoney(totalCents)}。`);
          return;
        }
        shares = custom.shares.map(({ name, amountCents }) => ({ name, amountCents }));
      }
      const photo = document.querySelector("#bill-photo").files[0];
      if (photo && (!photo.type.startsWith("image/") || photo.size > 15 * 1024 * 1024)) {
        setStatus("請選擇有效圖片，且檔案大小不可超過 15 MB。");
        return;
      }
      const bill = {
        id: crypto.randomUUID(),
        name: billName.value.trim(),
        category: document.querySelector("#bill-category").value,
        totalCents,
        payer: document.querySelector("#bill-payer").value,
        splitMode: splitMode(),
        shares,
        createdAt: new Date().toISOString()
      };
      if (!bill.name) {
        setStatus("請輸入帳單名稱。");
        return;
      }
      if (persist([bill, ...records])) {
        if (photo) billPhotos.set(bill.id, photo);
        billForm.reset();
        renderCustomShares();
        renderRecords();
        setStatus(`已記錄「${bill.name}」。`);
      }
    });
    renderCustomShares();
    renderRecords();
  }

  const checklist = document.querySelector("#checklist-items");
  if (checklist) {
    const storageKey = "trip-261219-checklist-v1";
    const checkboxes = [...checklist.querySelectorAll('input[type="checkbox"]')];
    const updateProgress = () => {
      const complete = checkboxes.filter((input) => input.checked).length;
      document.querySelector("#checklist-progress").textContent = `${complete} / ${checkboxes.length} 已完成`;
    };
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
      checkboxes.forEach((input) => { input.checked = saved[input.dataset.check] === true; });
    } catch (error) {
      console.error("無法讀取本機清單資料。", error);
    }
    checkboxes.forEach((input) => input.addEventListener("change", () => {
      const values = Object.fromEntries(checkboxes.map((item) => [item.dataset.check, item.checked]));
      localStorage.setItem(storageKey, JSON.stringify(values));
      updateProgress();
    }));
    document.querySelector("#reset-checklist").addEventListener("click", () => {
      localStorage.removeItem(storageKey);
      checkboxes.forEach((input) => { input.checked = false; });
      updateProgress();
    });
    updateProgress();
  }
})();
