/**
 * ============================================================
 *  3D WebGIS — Kota Tua Jakarta
 *  app.js
 *
 *  Arsitektur data (dua mode, pilih salah satu):
 *
 *  MODE A — Scene Layer langsung via URL service (RECOMMENDED)
 *    → Set CONFIG.sceneLayers dengan array layer yang ingin ditampilkan
 *    → Setiap entry butuh { url, title, ... }
 *    → Cocok untuk Scene Layer yang dipublish di ArcGIS Online / Enterprise
 *
 *  MODE B — WebScene via portalItem ID
 *    → Set CONFIG.webSceneId dengan ID WebScene dari ArcGIS Online
 *    → Set CONFIG.useWebScene = true
 *    → Semua layer dalam WebScene akan otomatis termuat
 *
 *  Jika kedua mode gagal / tidak dikonfigurasi, app masuk DEMO MODE
 *  menggunakan Scene Layer publik dari ArcGIS Living Atlas.
 * ============================================================
 */

require([
  "esri/Map",
  "esri/WebScene",
  "esri/views/SceneView",
  "esri/layers/SceneLayer",
  "esri/widgets/LayerList",
  "esri/core/reactiveUtils",
  "esri/geometry/Point",
  "esri/geometry/SpatialReference",
], function (
  Map,
  WebScene,
  SceneView,
  SceneLayer,
  LayerList,
  reactiveUtils,
  Point,
  SpatialReference
) {
  /* ============================================================
     KONFIGURASI — Sesuaikan bagian ini
  ============================================================ */
  const CONFIG = {
    /* ── MODE B: WebScene portalItem ──────────────────────────
       Jika Anda punya WebScene di ArcGIS Online yang sudah berisi
       Scene Layer Kota Tua, aktifkan mode ini.
       Contoh: CONFIG.webSceneId = "abc123def456..."           */
    useWebScene: false,
    webSceneId: "", // ← isi ID WebScene Anda
    portalUrl: "https://www.arcgis.com",

    /* ── MODE A: Scene Layer langsung via URL ─────────────────
       Daftarkan setiap Scene Layer (3D Object Layer / I3S) di sini.
       URL format: https://<host>/arcgis/rest/services/<name>/SceneServer
       atau        https://<host>/arcgis/rest/services/<name>/SceneServer/layers/<id>

       Contoh URL publik:
         "https://tiles.arcgis.com/tiles/P3ePLMYs2RVChkJx/arcgis/rest/services/Buildings_Philadelphia/SceneServer"

       Field popup disesuaikan ke schema layer Anda.           */
    sceneLayers: [
      {
        // ── Scene Layer Lebak Bulus – ArcGIS Enterprise Jakarta ──
        url: "https://tataruang.jakarta.go.id/server/rest/services/Hosted/Lebak_Bulus_trial/SceneServer",
        title: "Bangunan 3D – Lebak Bulus",

        // Buka browser Console → cari log "[SceneLayer] Fields:" untuk
        // melihat nama field asli, lalu sesuaikan key di bawah ini.
        popupFields: [
          { key: "OBJECTID", label: "Object ID" },
          { key: "Name", label: "Nama Bangunan" },
          { key: "name", label: "Nama Bangunan" },
          { key: "HEIGHT", label: "Ketinggian (m)" },
          { key: "height", label: "Ketinggian (m)" },
          { key: "TINGGI", label: "Tinggi (m)" },
          { key: "FLOORS", label: "Jumlah Lantai" },
          { key: "LANTAI", label: "Jumlah Lantai" },
          { key: "USE_TYPE", label: "Fungsi Bangunan" },
          { key: "FUNGSI", label: "Fungsi Bangunan" },
          { key: "KODE_ZON", label: "Kode Zona" },
          { key: "LUAS", label: "Luas (m²)" },
        ],
      },
    ],

    /* ── Kamera awal: Lebak Bulus, Jakarta Selatan ───────────────────────── */
    camera: {
      position: {
        spatialReference: { wkid: 4326 },
        longitude: 106.7746,
        latitude: -6.2894,
        z: 600,
      },
      heading: 10,
      tilt: 65,
    },

    /* ── Basemap default ─────────────────────────────────────── */
    defaultBasemap: "satellite",

    /* ── Field generik yang dicoba saat popup ─────────────────
       Dipakai ketika layer tidak punya popupFields sendiri.    */
    genericFields: [
      { key: "BLDG_NAME", label: "Nama Bangunan" },
      { key: "NAME", label: "Nama" },
      { key: "BLD_FNAME", label: "Nama Bangunan" },
      { key: "height", label: "Ketinggian (m)" },
      { key: "HEIGHT", label: "Ketinggian (m)" },
      { key: "HEIGHTROOF", label: "Ketinggian Atap (m)" },
      { key: "NUM_FLOORS", label: "Jumlah Lantai" },
      { key: "FLOORS", label: "Jumlah Lantai" },
      { key: "YEAR_BUILT", label: "Tahun Dibangun" },
      { key: "CNSTRCT_YR", label: "Tahun Dibangun" },
      { key: "USE_TYPE", label: "Fungsi Bangunan" },
      { key: "LAND_USE", label: "Penggunaan Lahan" },
      { key: "SHAPE_Area", label: "Luas (m²)" },
      { key: "OBJECTID", label: "Object ID" },
    ],
  };

  /* ============================================================
     DEMO MODE — Scene Layer publik (ArcGIS Living Atlas)
     Aktif jika MODE A dan MODE B tidak dikonfigurasi / gagal.
     Gunakan salah satu URL di bawah sesuai kebutuhan:
  ============================================================ */
  const DEMO_LAYERS = [
    {
      url: "https://tiles.arcgis.com/tiles/P3ePLMYs2RVChkJx/arcgis/rest/services/Buildings_Philadelphia/SceneServer",
      title: "3D Buildings Demo (Philadelphia)",
      note: "Demo publik — ganti dengan Scene Layer Kota Tua Anda",
      camera: {
        position: { longitude: -75.1652, latitude: 39.9526, z: 600 },
        heading: 20,
        tilt: 65,
      },
    },
  ];

  /* ============================================================
     DOM helper
  ============================================================ */
  const $ = (id) => document.getElementById(id);

  /* ============================================================
     Loading & status
  ============================================================ */
  function setProgress(pct) {
    const el = $("loading-fill");
    if (el) el.style.width = Math.min(pct, 100) + "%";
  }

  function hideOverlay() {
    const ol = $("loading-overlay");
    if (!ol) return;
    ol.classList.add("fade-out");
    setTimeout(() => ol.remove(), 600);
  }

  function setStatus(state, text) {
    const dot = $("status-dot");
    const txt = $("status-text");
    if (dot) dot.className = state;
    if (txt) txt.textContent = text;
  }

  function showBanner(type, html) {
    /* type: "warn" | "error" | "info" */
    let b = $("app-banner");
    if (!b) {
      b = document.createElement("div");
      b.id = "app-banner";
      $("main-content").appendChild(b);
    }
    b.className = "banner banner-" + type;
    b.innerHTML =
      html +
      ' <span class="banner-close" onclick="this.parentElement.remove()">✕</span>';
    b.style.display = "flex";
  }

  setStatus("loading", "Menginisialisasi scene…");
  setProgress(8);

  /* ============================================================
     Tentukan mode dan buat map
  ============================================================ */
  let map;
  let demoMode = false;
  let activeLayers = []; // referensi SceneLayer yang aktif
  let activeCamera = CONFIG.camera;

  if (CONFIG.useWebScene && CONFIG.webSceneId) {
    /* ── MODE B: WebScene ──────────────────────────────────── */
    map = new WebScene({
      portalItem: { id: CONFIG.webSceneId, url: CONFIG.portalUrl },
    });
    setStatus("loading", "Memuat WebScene…");
  } else if (CONFIG.sceneLayers.length > 0) {
    /* ── MODE A: Map + SceneLayer langsung ─────────────────── */
    map = new Map({
      basemap: CONFIG.defaultBasemap,
      ground: "world-elevation",
    });

    CONFIG.sceneLayers.forEach((cfg) => {
      const sl = buildSceneLayer(
        cfg.url,
        cfg.title,
        cfg.popupFields || CONFIG.genericFields
      );
      map.add(sl);
      activeLayers.push(sl);
    });

    setStatus("loading", "Memuat Scene Layer…");
  } else {
    /* ── DEMO MODE ─────────────────────────────────────────── */
    demoMode = true;
    map = new Map({
      basemap: CONFIG.defaultBasemap,
      ground: "world-elevation",
    });

    DEMO_LAYERS.forEach((cfg) => {
      const sl = buildSceneLayer(cfg.url, cfg.title, CONFIG.genericFields);
      map.add(sl);
      activeLayers.push({ layer: sl, camera: cfg.camera });
    });

    activeCamera = DEMO_LAYERS[0].camera;
    setStatus("loading", "Demo mode — memuat Scene Layer publik…");
  }

  /* ============================================================
     Fungsi pembuatan SceneLayer (3D Object Layer / I3S)

     Parameter:
       url          — URL SceneServer endpoint
       title        — Judul layer di LayerList
       popupFields  — Array { key, label } field yang ditampilkan

     SceneLayer adalah layer utama untuk menampilkan:
       - 3D Object Layer  (bangunan multipatch/mesh dari CityEngine dsb.)
       - Point Scene Layer (titik 3D)
       - Building Scene Layer (IFC/Revit)
       - Integrated Mesh Layer (reality capture)
  ============================================================ */
  function buildSceneLayer(url, title, popupFields) {
    const fieldInfos = (popupFields || CONFIG.genericFields).map((f) => ({
      fieldName: f.key,
      label: f.label,
      visible: true,
      format: { digitSeparator: true, places: 1 },
    }));

    return new SceneLayer({
      url: url,
      title: title || "3D Object Layer",
      outFields: ["*"], // muat semua field agar popup bisa akses semua atribut

      /* ── Popup template bawaan SceneLayer ────────────────── */
      popupEnabled: true,
      popupTemplate: {
        title: "{" + (popupFields?.[0]?.key || "OBJECTID") + "}",
        outFields: ["*"],
        content: [
          {
            type: "fields",
            fieldInfos: fieldInfos,
          },
        ],
      },

      /* ── Renderer: MeshSymbol3D untuk 3D Object Layer ─────
         Jika layer sudah punya renderer dari service, baris ini
         bisa dihapus. Override hanya jika ingin ubah warna.   */
      // renderer: {
      //   type: "simple",
      //   symbol: {
      //     type: "mesh-3d",
      //     symbolLayers: [{
      //       type:     "fill",
      //       material: { color: [200, 175, 140, 1], colorMixMode: "replace" },
      //       edges:    { type: "solid", color: [80, 60, 40, 0.4], size: 1 }
      //     }]
      //   }
      // },

      /* ── Elevation mode: on-the-ground / relative-to-ground / absolute-height */
      elevationInfo: { mode: "on-the-ground" },
    });
  }

  /* ============================================================
     SceneView
  ============================================================ */
  const view = new SceneView({
    container: "scene-view",
    map: map,
    camera: activeCamera,

    environment: {
      atmosphere: { quality: "high" },
      lighting: {
        date: new Date("2024-06-15T10:00:00"),
        directShadowsEnabled: true,
        ambientOcclusionEnabled: true,
      },
    },

    /* qualityProfile: "high" mengaktifkan:
       - Level-of-detail otomatis
       - Anti-aliasing
       - Ambient occlusion
       - Shadow rendering                                       */
    qualityProfile: "high",

    /* Matikan UI default ArcGIS — kita pakai UI custom */
    ui: { components: [] },

    /* Matikan popup default, kita pakai popup custom sendiri */
    popup: {
      defaultPopupTemplateEnabled: false,
      autoOpenEnabled: false,
    },
  });

  setProgress(25);

  /* ============================================================
     Handler: WebScene gagal load
  ============================================================ */
  if (CONFIG.useWebScene && map.load) {
    map.load().catch((err) => {
      console.warn("[WebScene] Load error:", err);
      showBanner(
        "warn",
        "<strong>WebScene tidak dapat dimuat.</strong> " +
          "Periksa portalItem ID dan izin akses layer. Error: " +
          err.message
      );
      setStatus("error", "WebScene gagal dimuat");
    });
  }

  /* ============================================================
     Handler: SceneLayer load error per-layer
  ============================================================ */
  function watchLayerLoad(sl) {
    sl.load()
      .then(() => {
        console.log("[SceneLayer] Loaded:", sl.title, "| type:", sl.type);
        console.log(
          "[SceneLayer] Fields:",
          sl.fields?.map((f) => f.name).join(", ")
        );

        /* Jika layer punya field yang berbeda dari CONFIG.genericFields,
         update popup title dengan field pertama yang tersedia         */
        if (sl.fields && sl.fields.length > 0) {
          const nameField = sl.fields.find((f) =>
            /name|nama|bldg|building/i.test(f.name)
          );
          if (nameField) {
            sl.popupTemplate.title = "{" + nameField.name + "}";
          }
        }
      })
      .catch((err) => {
        console.error("[SceneLayer] Error loading:", sl.title, err);
        showBanner(
          "error",
          "<strong>Layer gagal dimuat:</strong> " +
            sl.title +
            "<br>" +
            "Periksa URL SceneServer dan pastikan service aktif. " +
            "Detail: " +
            (err.message || err)
        );
      });
  }

  /* ============================================================
     View when() — eksekusi setelah SceneView siap
  ============================================================ */
  view
    .when(() => {
      setProgress(60);
      setStatus("loading", "Merender Scene Layer 3D…");

      /* Pasang load watcher ke semua layer yang ada di map */
      map.layers.forEach((lyr) => {
        if (lyr.type === "scene") {
          watchLayerLoad(lyr);
        }
      });

      /* Untuk Mode B (WebScene): setelah view ready, print semua layer */
      if (CONFIG.useWebScene) {
        console.log("[WebScene] Total layers:", map.layers.length);
        map.layers.forEach((lyr) => {
          console.log(
            " Layer:",
            lyr.type,
            "|",
            lyr.title,
            "| visible:",
            lyr.visible
          );
        });
      }

      /* LayerList widget — ditempatkan di #layerlist-container sidebar */
      new LayerList({
        view,
        container: "layerlist-container",
        listItemCreatedFunction: function (event) {
          /* Tambahkan action visibility toggle di setiap item */
          const item = event.item;
          item.actionsOpen = false;
        },
      });

      /* Demo mode banner */
      if (demoMode) {
        showBanner(
          "warn",
          "<strong>Demo Mode</strong> — Menampilkan Scene Layer publik Philadelphia. " +
            "Untuk Kota Tua Jakarta, isi <code>CONFIG.sceneLayers</code> " +
            "atau <code>CONFIG.webSceneId</code> di <em>app.js</em>."
        );
      }

      /* Watch view.updating: false = semua tile Scene Layer sudah ter-render */
      reactiveUtils.watch(
        () => view.updating,
        (updating) => {
          if (!updating) {
            setProgress(100);
            setStatus(
              "ready",
              demoMode
                ? "Demo siap · Scene Layer 3D"
                : "Scene siap · Lebak Bulus Jakarta"
            );
            hideOverlay();
          }
        },
        { once: true } // cukup trigger sekali saat pertama kali ready
      );
    })
    .catch((err) => {
      console.error("[SceneView] Error:", err);
      setStatus("error", "Gagal inisialisasi SceneView");
      hideOverlay();
      showBanner("error", "SceneView gagal diinisialisasi: " + err.message);
    });

  /* ============================================================
     HitTest — klik bangunan → popup custom
     SceneLayer mendukung hitTest yang mengembalikan graphic
     dengan semua atribut dari outFields yang diminta.
  ============================================================ */
  view.on("click", async function (evt) {
    try {
      const response = await view.hitTest(evt, {
        include: map.layers.filter((l) => l.type === "scene"),
      });

      /* Filter hanya hasil dari SceneLayer (type === "scene") */
      const hits = response.results.filter(
        (r) =>
          r.type === "graphic" &&
          r.graphic?.layer?.type === "scene" &&
          r.graphic?.attributes
      );

      if (hits.length === 0) {
        hidePopup();
        return;
      }

      const graphic = hits[0].graphic;
      showPopup(graphic.layer, graphic.attributes);
    } catch (err) {
      console.warn("[hitTest] Error:", err);
    }
  });

  /* ============================================================
     Popup custom
  ============================================================ */
  function showPopup(layer, attrs) {
    const popup = $("feature-popup");
    if (!popup) return;

    /* Badge: nama layer */
    $("popup-layer-badge").textContent = layer?.title || "3D Object Layer";

    /* Title: cari field name yang paling relevan */
    const nameKeys = [
      "BLDG_NAME",
      "NAME",
      "BLD_FNAME",
      "name",
      "NAMOBJ",
      "REMARK",
    ];
    const titleVal = nameKeys.map((k) => attrs[k]).find((v) => v) || "Bangunan";
    $("popup-title").textContent = titleVal;

    /* Body: tampilkan semua field — prioritaskan CONFIG.genericFields,
       sisanya tampil di bawah secara alphabetical                     */
    const body = $("popup-body");
    body.innerHTML = "";

    /* Kumpulkan field dari layer jika tersedia */
    const layerFields = layer?.fields || [];

    /* Buat label map dari layer fields (lebih akurat dari genericFields) */
    const labelMap = {};
    layerFields.forEach((f) => {
      labelMap[f.name] = f.alias || f.name;
    });
    CONFIG.genericFields.forEach((f) => {
      labelMap[f.key] = f.label;
    });

    /* Urutan: genericFields dulu, lalu sisanya */
    const genericKeys = CONFIG.genericFields.map((f) => f.key);
    const sortedKeys = [
      ...genericKeys.filter(
        (k) => attrs[k] != null && String(attrs[k]).trim() !== ""
      ),
      ...Object.keys(attrs)
        .filter(
          (k) =>
            !genericKeys.includes(k) &&
            attrs[k] != null &&
            String(attrs[k]).trim() !== "" &&
            k !== "Shape" &&
            k !== "SHAPE"
        )
        .sort(),
    ];

    /* Highlight fields */
    const accentKeys = new Set([
      "HEIGHT",
      "height",
      "HEIGHTROOF",
      "FLOORS",
      "NUM_FLOORS",
      "YEAR_BUILT",
      "CNSTRCT_YR",
    ]);

    let rowCount = 0;
    for (const key of sortedKeys) {
      if (rowCount >= 12) break;
      const val = attrs[key];
      const label = labelMap[key] || key;
      const isAccent = accentKeys.has(key);

      const row = document.createElement("div");
      row.className = "popup-row";
      row.innerHTML =
        `<span class="popup-key">${escHtml(label)}</span>` +
        `<span class="popup-val${isAccent ? " accent" : ""}">${escHtml(
          String(val)
        )}</span>`;
      body.appendChild(row);
      rowCount++;
    }

    if (rowCount === 0) {
      body.innerHTML = `<p class="popup-empty">Tidak ada atribut tersedia</p>`;
    }

    popup.classList.remove("popup-hidden");
    popup.classList.add("popup-visible");
  }

  function hidePopup() {
    const popup = $("feature-popup");
    if (!popup) return;
    popup.classList.remove("popup-visible");
    popup.classList.add("popup-hidden");
  }

  function escHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  /* ============================================================
     Koordinat live di toolbar
  ============================================================ */
  let coordThrottle = null;
  view.on("pointer-move", (evt) => {
    if (coordThrottle) return;
    coordThrottle = setTimeout(() => {
      coordThrottle = null;
      try {
        const pt = view.toMap({ x: evt.x, y: evt.y });
        if (pt?.latitude != null) {
          $("coord-text").textContent =
            pt.latitude.toFixed(5) + "°,  " + pt.longitude.toFixed(5) + "°";
        }
      } catch (_) {}
    }, 80);
  });

  /* ============================================================
     Progress bar animasi saat loading
  ============================================================ */
  let fakeProg = 8;
  const progTimer = setInterval(() => {
    if (fakeProg < 55) {
      fakeProg += Math.random() * 6;
      setProgress(fakeProg);
    } else clearInterval(progTimer);
  }, 500);

  /* ============================================================
     UI — Tab sidebar
  ============================================================ */
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", function () {
      document
        .querySelectorAll(".tab")
        .forEach((t) => t.classList.remove("active"));
      document
        .querySelectorAll(".tab-panel")
        .forEach((p) => p.classList.remove("active"));
      this.classList.add("active");
      $("tab-" + this.dataset.tab)?.classList.add("active");
    });
  });

  /* ============================================================
     UI — Sidebar collapse
  ============================================================ */
  $("btn-toggle-sidebar").addEventListener("click", () => {
    $("sidebar").classList.toggle("collapsed");
  });

  /* ============================================================
     UI — Basemap switcher
  ============================================================ */
  document.querySelectorAll(".bm-btn").forEach((btn) => {
    btn.addEventListener("click", function () {
      document
        .querySelectorAll(".bm-btn")
        .forEach((b) => b.classList.remove("active"));
      this.classList.add("active");
      map.basemap = this.dataset.bm;
    });
  });

  /* ============================================================
     UI — Layer visibility toggle (sidebar manual items)
     Toggle ini mencocokkan title layer secara parsial.
  ============================================================ */
  document.querySelectorAll(".tog").forEach((tog) => {
    tog.addEventListener("click", function () {
      this.classList.toggle("on");
      const key = this.dataset.layer;
      map.layers.forEach((lyr) => {
        if (lyr.title?.toLowerCase().includes(key)) {
          lyr.visible = this.classList.contains("on");
        }
      });
    });
  });

  /* ============================================================
     UI — Tool: Reset View
  ============================================================ */
  $("tool-home").addEventListener("click", () => {
    view.goTo(activeCamera, { duration: 1400, easing: "ease-in-out" });
  });

  /* ============================================================
     UI — Tool: Toggle Tilt (2D ↔ 3D)
  ============================================================ */
  $("tool-tilt-up").addEventListener("click", function () {
    const is3D = view.camera.tilt > 5;
    view.goTo({ tilt: is3D ? 0 : 65 }, { duration: 900 });
    this.title = is3D ? "Mode 3D" : "Mode 2D (top-down)";
  });

  /* ============================================================
     UI — Tool: Sun / Shadow study
  ============================================================ */
  $("tool-shadow").addEventListener("click", function () {
    this.classList.toggle("active");
    $("sun-panel").classList.toggle("hidden");
  });

  $("sun-slider").addEventListener("input", function () {
    const val = parseFloat(this.value);
    const hh = Math.floor(val).toString().padStart(2, "0");
    const mm = val % 1 >= 0.5 ? "30" : "00";
    $("sun-time").textContent = hh + ":" + mm;
    if (view.environment?.lighting) {
      view.environment = {
        ...view.environment,
        lighting: {
          ...view.environment.lighting,
          date: new Date("2024-06-15T" + hh + ":" + mm + ":00"),
        },
      };
    }
  });

  /* ============================================================
     UI — Tool: Measure (haversine, dua titik)
  ============================================================ */
  let measureMode = false;
  let pt1 = null;

  $("tool-measure").addEventListener("click", function () {
    this.classList.toggle("active");
    measureMode = this.classList.contains("active");
    $("measure-panel").classList.toggle("hidden", !measureMode);
    pt1 = null;
    if (measureMode) $("measure-result").textContent = "";
  });

  view.on("click", (evt) => {
    if (!measureMode) return;
    const pt = view.toMap({ x: evt.x, y: evt.y });
    if (!pt) return;

    if (!pt1) {
      pt1 = pt;
      $("measure-result").textContent = "Klik titik kedua…";
    } else {
      const R = 6371000;
      const φ1 = (pt1.latitude * Math.PI) / 180;
      const φ2 = (pt.latitude * Math.PI) / 180;
      const dφ = ((pt.latitude - pt1.latitude) * Math.PI) / 180;
      const dλ = ((pt.longitude - pt1.longitude) * Math.PI) / 180;
      const a =
        Math.sin(dφ / 2) ** 2 +
        Math.cos(φ1) * Math.cos(φ2) * Math.sin(dλ / 2) ** 2;
      const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      const label =
        dist > 1000
          ? (dist / 1000).toFixed(3) + " km"
          : Math.round(dist) + " m";
      $("measure-result").textContent = "Jarak: " + label;
      pt1 = null;
    }
  });

  /* ============================================================
     UI — Popup close
  ============================================================ */
  $("btn-close-popup").addEventListener("click", hidePopup);

  /* ============================================================
     UI — Fullscreen
  ============================================================ */
  $("btn-fullscreen").addEventListener("click", () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  });

  /* ============================================================
     Keyboard shortcuts
     Esc   — tutup popup
     S     — toggle sidebar
     R     — reset view
  ============================================================ */
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hidePopup();
    if ((e.key === "s" || e.key === "S") && !e.ctrlKey)
      $("btn-toggle-sidebar").click();
    if ((e.key === "r" || e.key === "R") && !e.ctrlKey) $("tool-home").click();
  });
});
