(function () {
  "use strict";

  // ========== CONFIG ==========
  const FORMSPREE_ID = "VOTRE_FORM_ID";
  const ADMIN_ID = "stephaneopen";
  const ADMIN_PASS = "012345678";

  const STORAGE_TEAM = "csgm_team_v2";
  const STORAGE_GALLERY = "csgm_gallery_v2";
  const STORAGE_TOKEN = "csgm_admin_token";

  const DEFAULT_TEAM = [
    { id: "t1", name: "Tony Elonge", role: "Fondateur · Spécialité à confirmer",
      description: "Profil et qualifications à compléter par la clinique.", photo: "assets/images/tony-elonge.png" },
    { id: "t2", name: "Nathan Lontaga", role: "Fonction à confirmer",
      description: "Profil et qualifications à compléter par la clinique.", photo: "assets/images/nathan-lontaga.jpg" },
    { id: "t3", name: "Leo Mario", role: "Kinésithérapie · Physiothérapie",
      description: "Informations professionnelles à confirmer.", photo: "assets/images/leo-mario.jpg" },
    { id: "t4", name: "Anita Deshai", role: "Pédiatrie",
      description: "Informations professionnelles à confirmer.", photo: "assets/images/anita-deshai.jpg" },
    { id: "t5", name: "Jane Flakis", role: "Gynécologie",
      description: "Informations professionnelles à confirmer.", photo: "assets/images/jane-flakis.jpg" }
  ];

  // Mode: "api" si le backend répond, sinon "local"
  let mode = "local";
  let team = [];
  let gallery = [];
  let lightboxIndex = 0;
  let adminToken = sessionStorage.getItem(STORAGE_TOKEN) || "";
  let isAdminLocal = sessionStorage.getItem("csgm_admin_ok") === "1";

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return JSON.parse(JSON.stringify(fallback));
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : JSON.parse(JSON.stringify(fallback));
    } catch {
      return JSON.parse(JSON.stringify(fallback));
    }
  }
  function saveJSON(key, data) {
    try { localStorage.setItem(key, JSON.stringify(data)); }
    catch (e) {
      alert("Espace navigateur insuffisant. Utilisez des images plus légères (< 500 Ko).");
    }
  }
  function uid() {
    return "id_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function fileToDataURL(file) {
    return new Promise((resolve, reject) => {
      if (file.size > 2.5 * 1024 * 1024) {
        reject(new Error("Fichier trop lourd (max ~2,5 Mo)."));
        return;
      }
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error("Lecture impossible"));
      r.readAsDataURL(file);
    });
  }
  function escapeHtml(str) {
    return String(str).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  }
  function escapeAttr(str) { return escapeHtml(str).replace(/'/g, "&#39;"); }

  // ----- API helpers -----
  async function apiGet(path) {
    const res = await fetch(path);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "Erreur API");
    return data.data;
  }
  async function apiPostJSON(path, body) {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    return res.json();
  }
  async function apiPostForm(path, formData) {
    const res = await fetch(path, {
      method: "POST",
      headers: { "X-Admin-Token": adminToken },
      body: formData
    });
    return res.json();
  }
  async function apiDelete(path) {
    const res = await fetch(path, {
      method: "DELETE",
      headers: { "X-Admin-Token": adminToken }
    });
    return res.json();
  }

  // ========== Render ==========
  function renderTeam() {
    const grid = document.getElementById("team-grid");
    if (!grid) return;
    if (!team.length) {
      grid.innerHTML = '<p class="disclaimer">Aucun membre pour le moment.</p>';
      return;
    }
    grid.innerHTML = team.map((m) => `
      <article class="team-card">
        <img src="${escapeAttr(m.photo)}" alt="Portrait de ${escapeAttr(m.name)}"
             onerror="this.src='assets/images/placeholder-medical.svg'">
        <div>
          <span class="team-role">${escapeHtml(m.role)}</span>
          <h3>${escapeHtml(m.name)}</h3>
          <p>${escapeHtml(m.description || "")}</p>
        </div>
      </article>`).join("");
  }

  function renderGallery() {
    const grid = document.getElementById("gallery-grid");
    const emptyMsg = document.getElementById("gallery-empty-msg");
    if (!grid) return;
    if (!gallery.length) {
      grid.innerHTML = "";
      if (emptyMsg) emptyMsg.style.display = "block";
      return;
    }
    if (emptyMsg) emptyMsg.style.display = "none";
    grid.innerHTML = gallery.map((item, i) => {
      const isVideo = item.type === "video";
      return `
        <div class="gallery-item" data-index="${i}" role="button" tabindex="0" aria-label="${escapeAttr(item.caption)}">
          ${isVideo
            ? `<video src="${escapeAttr(item.src)}" muted preload="metadata"></video><span class="gallery-play">▶</span>`
            : `<img src="${escapeAttr(item.src)}" alt="${escapeAttr(item.caption)}" loading="lazy">`}
          <div class="gallery-caption-preview">${escapeHtml(item.caption)}</div>
        </div>`;
    }).join("");
    grid.querySelectorAll(".gallery-item").forEach((el) => {
      el.addEventListener("click", () => openLightbox(Number(el.dataset.index)));
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openLightbox(Number(el.dataset.index));
        }
      });
    });
  }

  // ========== Lightbox ==========
  const lightbox = document.getElementById("lightbox");
  const lbImg = document.getElementById("lightbox-img");
  const lbVideo = document.getElementById("lightbox-video");
  const lbCaption = document.getElementById("lightbox-caption");

  function openLightbox(index) {
    if (!gallery.length) return;
    lightboxIndex = ((index % gallery.length) + gallery.length) % gallery.length;
    showLightboxItem();
    lightbox.hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeLightbox() {
    lightbox.hidden = true;
    document.body.style.overflow = "";
    if (lbVideo) { lbVideo.pause(); lbVideo.removeAttribute("src"); }
    if (lbImg) lbImg.removeAttribute("src");
  }
  function showLightboxItem() {
    const item = gallery[lightboxIndex];
    if (!item) return;
    lbCaption.textContent = item.caption || "";
    if (item.type === "video") {
      lbImg.hidden = true; lbVideo.hidden = false;
      lbVideo.src = item.src; lbVideo.play().catch(() => {});
    } else {
      lbVideo.hidden = true; lbVideo.pause();
      lbImg.hidden = false; lbImg.src = item.src; lbImg.alt = item.caption || "";
    }
  }
  function nextLightbox(dir) {
    lightboxIndex = (lightboxIndex + dir + gallery.length) % gallery.length;
    showLightboxItem();
  }
  document.querySelector(".lightbox-close")?.addEventListener("click", closeLightbox);
  document.querySelector(".lightbox-prev")?.addEventListener("click", () => nextLightbox(-1));
  document.querySelector(".lightbox-next")?.addEventListener("click", () => nextLightbox(1));
  lightbox?.addEventListener("click", (e) => { if (e.target === lightbox) closeLightbox(); });
  document.addEventListener("keydown", (e) => {
    if (lightbox?.hidden) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") nextLightbox(-1);
    if (e.key === "ArrowRight") nextLightbox(1);
  });

  // ========== Formulaire ==========
  const form = document.getElementById("appointment-form");
  const feedback = document.getElementById("form-feedback");
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    if (!FORMSPREE_ID || FORMSPREE_ID === "VOTRE_FORM_ID") {
      feedback.style.color = "#b33";
      feedback.textContent = "Configurez Formspree dans assets/js/main.js. Contactez-nous par WhatsApp en attendant.";
      return;
    }
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalLabel = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = "Envoi en cours…";
    try {
      const response = await fetch(`https://formspree.io/f/${FORMSPREE_ID}`, {
        method: "POST", body: new FormData(form), headers: { Accept: "application/json" }
      });
      if (!response.ok) throw new Error("Erreur");
      feedback.style.color = "#0b766d";
      feedback.textContent = "Merci ! Votre demande a bien été envoyée.";
      form.reset();
    } catch {
      feedback.style.color = "crimson";
      feedback.textContent = "Échec de l’envoi. Contactez-nous par WhatsApp.";
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalLabel;
    }
  });

  // ========== Menu ==========
  const menuToggle = document.querySelector(".menu-toggle");
  const navLinks = document.getElementById("nav-links");
  menuToggle?.addEventListener("click", () => {
    const open = navLinks.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", open ? "true" : "false");
  });
  navLinks?.querySelectorAll("a, button").forEach((el) => {
    el.addEventListener("click", () => {
      navLinks.classList.remove("open");
      menuToggle?.setAttribute("aria-expanded", "false");
    });
  });
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // ========== Admin UI ==========
  const overlay = document.getElementById("admin-overlay");
  const loginView = document.getElementById("admin-login-view");
  const dashboard = document.getElementById("admin-dashboard");
  const loginFeedback = document.getElementById("admin-login-feedback");

  function isAdmin() {
    return mode === "api" ? !!adminToken : isAdminLocal;
  }
  function showAdminDashboard() {
    loginView.hidden = true;
    dashboard.hidden = false;
    refreshAdminLists();
  }
  function showAdminLogin() {
    loginView.hidden = false;
    dashboard.hidden = true;
    loginFeedback.textContent = "";
  }

  document.getElementById("admin-login-btn")?.addEventListener("click", async () => {
    overlay.hidden = false;
    if (mode === "api" && adminToken) {
      try {
        const res = await fetch("/api/auth/check", { headers: { "X-Admin-Token": adminToken } });
        const data = await res.json();
        if (data.ok) { showAdminDashboard(); return; }
      } catch (_) {}
      adminToken = "";
      sessionStorage.removeItem(STORAGE_TOKEN);
    }
    if (mode === "local" && isAdminLocal) {
      showAdminDashboard();
      return;
    }
    showAdminLogin();
  });

  document.getElementById("admin-close")?.addEventListener("click", () => { overlay.hidden = true; });

  document.getElementById("admin-login-submit")?.addEventListener("click", async () => {
    const id = (document.getElementById("admin-id")?.value || "").trim();
    const pass = document.getElementById("admin-pass")?.value || "";
    loginFeedback.textContent = "Connexion…";

    if (mode === "api") {
      try {
        const data = await apiPostJSON("/api/login", { id, password: pass });
        if (data.ok && data.token) {
          adminToken = data.token;
          sessionStorage.setItem(STORAGE_TOKEN, adminToken);
          document.getElementById("admin-id").value = "";
          document.getElementById("admin-pass").value = "";
          showAdminDashboard();
        } else {
          loginFeedback.textContent = data.error || "Identifiant ou mot de passe incorrect.";
        }
      } catch {
        loginFeedback.textContent = "Serveur injoignable.";
      }
      return;
    }

    // mode local
    if (id === ADMIN_ID && pass === ADMIN_PASS) {
      isAdminLocal = true;
      sessionStorage.setItem("csgm_admin_ok", "1");
      document.getElementById("admin-id").value = "";
      document.getElementById("admin-pass").value = "";
      showAdminDashboard();
    } else {
      loginFeedback.textContent = "Identifiant ou mot de passe incorrect.";
    }
  });

  document.getElementById("admin-logout")?.addEventListener("click", () => {
    adminToken = "";
    isAdminLocal = false;
    sessionStorage.removeItem(STORAGE_TOKEN);
    sessionStorage.removeItem("csgm_admin_ok");
    showAdminLogin();
    overlay.hidden = true;
  });

  document.querySelectorAll(".admin-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".admin-tab").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const tab = btn.dataset.tab;
      document.getElementById("tab-team").hidden = tab !== "team";
      document.getElementById("tab-gallery").hidden = tab !== "gallery";
    });
  });

  // Ajout membre
  document.getElementById("add-team-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isAdmin()) return;
    const formEl = e.target;
    const fd = new FormData(formEl);
    const submitBtn = formEl.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = "Enregistrement…";
    try {
      if (mode === "api") {
        const data = await apiPostForm("/api/team", fd);
        if (!data.ok) throw new Error(data.error || "Erreur");
        team.push(data.data);
      } else {
        const name = (fd.get("name") || "").toString().trim();
        const role = (fd.get("role") || "").toString().trim();
        const description = (fd.get("description") || "").toString().trim();
        const file = fd.get("photo");
        let photo = "assets/images/placeholder-medical.svg";
        if (file && file.size) photo = await fileToDataURL(file);
        team.push({ id: uid(), name, role, description, photo });
        saveJSON(STORAGE_TEAM, team);
      }
      renderTeam();
      refreshAdminLists();
      formEl.reset();
    } catch (err) {
      alert("Erreur : " + (err.message || err));
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Ajouter le membre";
    }
  });

  // Ajout galerie
  document.getElementById("add-gallery-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isAdmin()) return;
    const formEl = e.target;
    const fd = new FormData(formEl);
    const submitBtn = formEl.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = "Enregistrement…";
    try {
      if (mode === "api") {
        const data = await apiPostForm("/api/gallery", fd);
        if (!data.ok) throw new Error(data.error || "Erreur");
        gallery.push(data.data);
      } else {
        const caption = (fd.get("caption") || "").toString().trim();
        const type = (fd.get("type") || "image").toString();
        const file = fd.get("media");
        if (!file || !file.size) throw new Error("Choisissez un fichier.");
        const src = await fileToDataURL(file);
        gallery.push({ id: uid(), type, caption, src });
        saveJSON(STORAGE_GALLERY, gallery);
      }
      renderGallery();
      refreshAdminLists();
      formEl.reset();
    } catch (err) {
      alert("Erreur : " + (err.message || err));
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Ajouter à la galerie";
    }
  });

  function refreshAdminLists() {
    const teamList = document.getElementById("admin-team-list");
    const galList = document.getElementById("admin-gallery-list");
    if (teamList) {
      teamList.innerHTML = team.map((m) =>
        `<li><span><strong>${escapeHtml(m.name)}</strong> — ${escapeHtml(m.role)}</span>
         <button type="button" data-del-team="${m.id}">Supprimer</button></li>`
      ).join("");
      teamList.querySelectorAll("[data-del-team]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Supprimer ce membre ?")) return;
          try {
            if (mode === "api") {
              const data = await apiDelete("/api/team/" + btn.dataset.delTeam);
              if (!data.ok) throw new Error(data.error);
            }
            team = team.filter((x) => x.id !== btn.dataset.delTeam);
            if (mode === "local") saveJSON(STORAGE_TEAM, team);
            renderTeam();
            refreshAdminLists();
          } catch (err) { alert("Erreur : " + err.message); }
        });
      });
    }
    if (galList) {
      galList.innerHTML = gallery.map((g) =>
        `<li><span>${escapeHtml(g.caption)} <em>(${g.type})</em></span>
         <button type="button" data-del-gal="${g.id}">Supprimer</button></li>`
      ).join("");
      galList.querySelectorAll("[data-del-gal]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Supprimer cet élément ?")) return;
          try {
            if (mode === "api") {
              const data = await apiDelete("/api/gallery/" + btn.dataset.delGal);
              if (!data.ok) throw new Error(data.error);
            }
            gallery = gallery.filter((x) => x.id !== btn.dataset.delGal);
            if (mode === "local") saveJSON(STORAGE_GALLERY, gallery);
            renderGallery();
            refreshAdminLists();
          } catch (err) { alert("Erreur : " + err.message); }
        });
      });
    }
  }

  // ========== Init : détecte API ou local ==========
  async function init() {
    try {
      team = await apiGet("/api/team");
      gallery = await apiGet("/api/gallery");
      mode = "api";
      console.log("Mode: API (backend actif)");
    } catch {
      mode = "local";
      team = loadJSON(STORAGE_TEAM, DEFAULT_TEAM);
      gallery = loadJSON(STORAGE_GALLERY, []);
      console.log("Mode: local (localStorage) — idéal pour GitHub Pages");
    }
    renderTeam();
    renderGallery();
  }
  init();
})();
