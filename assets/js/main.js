(function () {
  "use strict";

  const API = "";
  const FORMSPREE_ID = "VOTRE_FORM_ID";

  let team = [];
  let gallery = [];
  let lightboxIndex = 0;
  let adminToken = sessionStorage.getItem("csgm_admin_token") || "";

  async function apiGet(path) {
    const res = await fetch(API + path);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "Erreur API");
    return data.data;
  }

  async function apiPostJSON(path, body) {
    const res = await fetch(API + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.json();
  }

  async function apiPostForm(path, formData) {
    const res = await fetch(API + path, {
      method: "POST",
      headers: { "X-Admin-Token": adminToken },
      body: formData,
    });
    return res.json();
  }

  async function apiDelete(path) {
    const res = await fetch(API + path, {
      method: "DELETE",
      headers: { "X-Admin-Token": adminToken },
    });
    return res.json();
  }

  function renderTeam() {
    const grid = document.getElementById("team-grid");
    if (!grid) return;
    if (!team.length) {
      grid.innerHTML = '<p class="disclaimer">Aucun membre pour le moment.</p>';
      return;
    }
    grid.innerHTML = team
      .map(
        (m) => `
      <article class="team-card">
        <img src="${escapeAttr(m.photo)}" alt="Portrait de ${escapeAttr(m.name)}" onerror="this.src='assets/images/placeholder-medical.svg'">
        <div>
          <span class="team-role">${escapeHtml(m.role)}</span>
          <h3>${escapeHtml(m.name)}</h3>
          <p>${escapeHtml(m.description || "")}</p>
        </div>
      </article>`
      )
      .join("");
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

    grid.innerHTML = gallery
      .map((item, i) => {
        const isVideo = item.type === "video";
        return `
        <div class="gallery-item" data-index="${i}" role="button" tabindex="0" aria-label="${escapeAttr(item.caption)}">
          ${
            isVideo
              ? `<video src="${escapeAttr(item.src)}" muted preload="metadata"></video><span class="gallery-play">▶</span>`
              : `<img src="${escapeAttr(item.src)}" alt="${escapeAttr(item.caption)}" loading="lazy">`
          }
          <div class="gallery-caption-preview">${escapeHtml(item.caption)}</div>
        </div>`;
      })
      .join("");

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
    lbVideo.pause();
    lbVideo.removeAttribute("src");
    lbImg.removeAttribute("src");
  }

  function showLightboxItem() {
    const item = gallery[lightboxIndex];
    if (!item) return;
    lbCaption.textContent = item.caption || "";
    if (item.type === "video") {
      lbImg.hidden = true;
      lbVideo.hidden = false;
      lbVideo.src = item.src;
      lbVideo.play().catch(() => {});
    } else {
      lbVideo.hidden = true;
      lbVideo.pause();
      lbImg.hidden = false;
      lbImg.src = item.src;
      lbImg.alt = item.caption || "";
    }
  }

  function nextLightbox(dir) {
    lightboxIndex = (lightboxIndex + dir + gallery.length) % gallery.length;
    showLightboxItem();
  }

  document.querySelector(".lightbox-close")?.addEventListener("click", closeLightbox);
  document.querySelector(".lightbox-prev")?.addEventListener("click", () => nextLightbox(-1));
  document.querySelector(".lightbox-next")?.addEventListener("click", () => nextLightbox(1));
  lightbox?.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });
  document.addEventListener("keydown", (e) => {
    if (lightbox?.hidden) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") nextLightbox(-1);
    if (e.key === "ArrowRight") nextLightbox(1);
  });

  const form = document.getElementById("appointment-form");
  const feedback = document.getElementById("form-feedback");

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    if (!FORMSPREE_ID || FORMSPREE_ID === "VOTRE_FORM_ID") {
      feedback.style.color = "#b33";
      feedback.textContent =
        "Configurez d’abord votre identifiant Formspree dans assets/js/main.js (FORMSPREE_ID). En attendant, contactez la clinique par téléphone ou WhatsApp.";
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const originalLabel = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = "Envoi en cours…";

    try {
      const response = await fetch(`https://formspree.io/f/${FORMSPREE_ID}`, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error("Erreur réseau");
      feedback.style.color = "#0b766d";
      feedback.textContent = "Merci ! Votre demande a bien été envoyée.";
      form.reset();
    } catch (error) {
      feedback.style.color = "crimson";
      feedback.textContent =
        "Désolé, l’envoi a échoué. Vérifiez votre connexion ou contactez-nous par WhatsApp.";
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalLabel;
    }
  });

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

  const overlay = document.getElementById("admin-overlay");
  const loginView = document.getElementById("admin-login-view");
  const dashboard = document.getElementById("admin-dashboard");
  const loginFeedback = document.getElementById("admin-login-feedback");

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
    if (adminToken) {
      try {
        const res = await fetch(API + "/api/auth/check", {
          headers: { "X-Admin-Token": adminToken },
        });
        const data = await res.json();
        if (data.ok) {
          showAdminDashboard();
          return;
        }
      } catch (_) {}
      adminToken = "";
      sessionStorage.removeItem("csgm_admin_token");
    }
    showAdminLogin();
  });

  document.getElementById("admin-close")?.addEventListener("click", () => {
    overlay.hidden = true;
  });

  document.getElementById("admin-login-submit")?.addEventListener("click", async () => {
    const id = (document.getElementById("admin-id")?.value || "").trim();
    const pass = document.getElementById("admin-pass")?.value || "";
    loginFeedback.textContent = "Connexion…";
    try {
      const data = await apiPostJSON("/api/login", { id, password: pass });
      if (data.ok && data.token) {
        adminToken = data.token;
        sessionStorage.setItem("csgm_admin_token", adminToken);
        document.getElementById("admin-id").value = "";
        document.getElementById("admin-pass").value = "";
        showAdminDashboard();
      } else {
        loginFeedback.textContent = data.error || "Identifiant ou mot de passe incorrect.";
      }
    } catch (e) {
      loginFeedback.textContent =
        "Impossible de joindre le serveur. Lancez : python3 server.py";
    }
  });

  document.getElementById("admin-logout")?.addEventListener("click", () => {
    adminToken = "";
    sessionStorage.removeItem("csgm_admin_token");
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

  document.getElementById("add-team-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!adminToken) return;
    const formEl = e.target;
    const fd = new FormData(formEl);
    const submitBtn = formEl.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = "Enregistrement…";
    try {
      const data = await apiPostForm("/api/team", fd);
      if (!data.ok) throw new Error(data.error || "Erreur");
      team.push(data.data);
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

  document.getElementById("add-gallery-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!adminToken) return;
    const formEl = e.target;
    const fd = new FormData(formEl);
    const submitBtn = formEl.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = "Enregistrement…";
    try {
      const data = await apiPostForm("/api/gallery", fd);
      if (!data.ok) throw new Error(data.error || "Erreur");
      gallery.push(data.data);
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
      teamList.innerHTML = team
        .map(
          (m) =>
            `<li><span><strong>${escapeHtml(m.name)}</strong> — ${escapeHtml(m.role)}</span>
             <button type="button" data-del-team="${m.id}">Supprimer</button></li>`
        )
        .join("");
      teamList.querySelectorAll("[data-del-team]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Supprimer ce membre ?")) return;
          try {
            const data = await apiDelete("/api/team/" + btn.dataset.delTeam);
            if (!data.ok) throw new Error(data.error);
            team = team.filter((x) => x.id !== btn.dataset.delTeam);
            renderTeam();
            refreshAdminLists();
          } catch (err) {
            alert("Erreur : " + err.message);
          }
        });
      });
    }
    if (galList) {
      galList.innerHTML = gallery
        .map(
          (g) =>
            `<li><span>${escapeHtml(g.caption)} <em>(${g.type})</em></span>
             <button type="button" data-del-gal="${g.id}">Supprimer</button></li>`
        )
        .join("");
      galList.querySelectorAll("[data-del-gal]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Supprimer cet élément ?")) return;
          try {
            const data = await apiDelete("/api/gallery/" + btn.dataset.delGal);
            if (!data.ok) throw new Error(data.error);
            gallery = gallery.filter((x) => x.id !== btn.dataset.delGal);
            renderGallery();
            refreshAdminLists();
          } catch (err) {
            alert("Erreur : " + err.message);
          }
        });
      });
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function escapeAttr(str) {
    return escapeHtml(str).replace(/'/g, "&#39;");
  }

  async function init() {
    try {
      team = await apiGet("/api/team");
      gallery = await apiGet("/api/gallery");
    } catch (e) {
      console.warn("Backend non joignable. Lancez : python3 server.py", e);
      team = [];
      gallery = [];
    }
    renderTeam();
    renderGallery();
  }

  init();
})();
