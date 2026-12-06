"use strict";

const SUPABASE_URL = "https://plkmowdlncnudyhzphaw.supabase.co";
const SUPABASE_KEY = "sb_publishable_lH-3_46gAdlt_qkZd0dLAg_izgCnBJi";
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const CLOUDINARY_CLOUD_NAME = "jbtgkoto";
const CLOUDINARY_UPLOAD_PRESET = "spark_unsigned";

const STORAGE_KEYS = {
    ENERGY: "spark_energy_v1",
    HERO_HIDDEN: "spark_hero_hidden_v1"
};

const DEMO_IDS = new Set([101, 102]);

const DEFAULT_VIDEOS = [
    {
        id: 101,
        title: "Première prod Lo-Fi faite sur LMMS en 2h",
        creator: "KuroBeats",
        category: "Musique",
        duration: "02:14",
        dateLabel: "Il y a 2h",
        createdAt: Date.now() - 7200000,
        sparks: 14,
        views: 38,
        boosted: false,
        thumbnail: "https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=800&q=80",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
        description: "Salut la team ! J'apprends le beatmaking depuis 3 semaines. Dites-moi honnêtement si la basse sature pas trop sur téléphone.",
        comments: []
    },
    {
        id: 102,
        title: "J'ai codé un capteur d'humidité avec un écran LCD",
        creator: "ElectroDIY",
        category: "Tech",
        duration: "03:40",
        dateLabel: "Hier",
        createdAt: Date.now() - 86400000,
        sparks: 42,
        views: 112,
        boosted: true,
        thumbnail: "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=800&q=80",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
        description: "Petit prototype soudé maison avec alerte LED et buzzer.",
        comments: []
    }
];

const state = {
    videos: [],
    currentUser: null,
    userEnergy: loadFromStorage(STORAGE_KEYS.ENERGY, 20),
    currentTab: "new",
    currentCategory: "Tout",
    searchQuery: "",
    visibleLimit: 8,
    pendingThumbnailDataUrl: null,
    pendingDuration: null,
    reports: [],
    profiles: []
};

function loadFromStorage(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
}

function saveState() {
    try {
        localStorage.setItem(STORAGE_KEYS.ENERGY, JSON.stringify(state.userEnergy));
    } catch {}
}

function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.transform = "translateX(20px)";
        toast.style.transition = "all 0.25s ease";
        setTimeout(() => toast.remove(), 260);
    }, 3400);
}

function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = str || "";
    return div.innerHTML;
}

function formatDuration(seconds) {
    if (!seconds || isNaN(seconds)) return "01:30";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getUserRank(energy) {
    if (energy >= 150) return "Mentor Or";
    if (energy >= 50) return "Dénicheur Argent";
    return "Découvreur Bronze";
}

function isStaff() {
    return state.currentUser && (state.currentUser.role === "admin" || state.currentUser.role === "moderator");
}

function isAdmin() {
    return state.currentUser && state.currentUser.role === "admin";
}

async function initAuthSession() {
    const { data: { session } } = await supabaseClient.auth.getSession();

    if (!session || !session.user) {
        state.currentUser = null;
        updateHeaderUI();
        return;
    }

    const { data: profile } = await supabaseClient
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .maybeSingle();

    if (profile && profile.banned) {
        await supabaseClient.auth.signOut();
        state.currentUser = null;
        updateHeaderUI();
        showToast("Ton compte a été banni par la modération.", "error");
        return;
    }

    state.currentUser = profile || {
        id: session.user.id,
        username: session.user.email.split("@")[0],
        email: session.user.email,
        role: "user",
        banned: false,
        avatar: ""
    };

    updateHeaderUI();
}

async function fetchVideosFromSupabase() {
    const { data: videosData, error: videosError } = await supabaseClient
        .from("videos")
        .select("*")
        .order("created_at", { ascending: false });

    if (videosError) {
        state.videos = [...DEFAULT_VIDEOS];
        renderVideoGrid();
        return;
    }

    const { data: commentsData } = await supabaseClient
        .from("comments")
        .select("*");

    const allComments = commentsData || [];

    if (!videosData || videosData.length === 0) {
        state.videos = [...DEFAULT_VIDEOS];
    } else {
        state.videos = videosData.map(v => ({
            id: v.id,
            title: v.title,
            creator: v.creator,
            category: v.category,
            duration: v.duration || "01:30",
            dateLabel: new Date(v.created_at).toLocaleDateString("fr-FR"),
            createdAt: new Date(v.created_at).getTime(),
            sparks: v.sparks || 0,
            views: v.views || 0,
            boosted: v.boosted || false,
            thumbnail: v.thumbnail,
            videoUrl: v.video_url,
            description: v.description || "",
            comments: allComments.filter(c => c.video_id === v.id)
        }));
    }

    renderVideoGrid();
}

async function loadActiveAd(placement, elementId) {
    const el = document.getElementById(elementId);
    if (!el) return;

    const { data } = await supabaseClient
        .from("ads")
        .select("*")
        .eq("placement", placement)
        .eq("active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    if (!data) return;

    el.innerHTML = `
        <span class="ad-label">${escapeHTML(data.sponsor)}</span>
        <p>${escapeHTML(data.title)}</p>
    `;
    el.style.cursor = data.target_url ? "pointer" : "default";
    el.onclick = async () => {
        await supabaseClient.from("ads").update({ clicks: (data.clicks || 0) + 1 }).eq("id", data.id);
        if (data.target_url && data.target_url.startsWith("https://")) {
            window.open(data.target_url, "_blank", "noopener,noreferrer");
        }
    };
}

function getFilteredVideos() {
    let list = [...state.videos];

    if (state.searchQuery.trim() !== "") {
        const q = state.searchQuery.toLowerCase().trim();
        list = list.filter(v =>
            v.title.toLowerCase().includes(q) ||
            v.creator.toLowerCase().includes(q) ||
            v.category.toLowerCase().includes(q)
        );
    }

    if (state.currentCategory !== "Tout") {
        list = list.filter(v => v.category === state.currentCategory);
    }

    if (state.currentTab === "new") {
        list.sort((a, b) => b.createdAt - a.createdAt);
    } else if (state.currentTab === "hot") {
        list.sort((a, b) => b.sparks - a.sparks);
    } else if (state.currentTab === "needs-help") {
        list = list.filter(v => v.comments.length === 0);
        list.sort((a, b) => b.createdAt - a.createdAt);
    }

    list.sort((a, b) => (b.boosted === a.boosted ? 0 : b.boosted ? 1 : -1));
    return list;
}

function renderVideoGrid() {
    const grid = document.getElementById("video-grid");
    const titleLabel = document.getElementById("current-feed-title");
    const loadMoreBtn = document.getElementById("load-more-btn");

    const titles = {
        "new": "Premières Étincelles",
        "hot": "En Fusion",
        "needs-help": "Besoin d'avis"
    };

    if (state.searchQuery) {
        titleLabel.textContent = `Résultats pour "${state.searchQuery}"`;
    } else if (state.currentCategory !== "Tout") {
        titleLabel.textContent = `${titles[state.currentTab]} — ${state.currentCategory}`;
    } else {
        titleLabel.textContent = titles[state.currentTab];
    }

    const filtered = getFilteredVideos();
    const toDisplay = filtered.slice(0, state.visibleLimit);
    loadMoreBtn.classList.toggle("hidden", filtered.length <= state.visibleLimit);

    grid.innerHTML = "";

    if (toDisplay.length === 0) {
        grid.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 3.5rem 1rem; background: var(--bg-card); border-radius: var(--radius-md); border: 1px dashed var(--border);">
                <p style="font-size: 1rem; margin-bottom: 0.4rem;">Aucune vidéo trouvée ici.</p>
                <p style="color: var(--text-muted); font-size: 0.86rem;">Essaie un autre filtre ou publie la première création de cette catégorie.</p>
            </div>
        `;
        return;
    }

    toDisplay.forEach(video => {
        const card = document.createElement("article");
        card.className = `video-card ${video.boosted ? "boosted" : ""}`;
        card.setAttribute("tabindex", "0");

        const topBadge = video.boosted
            ? `<span class="badge-top-left badge-boost">À la une</span>`
            : `<span class="badge-top-left">${escapeHTML(video.category)}</span>`;

        const initial = video.creator.charAt(0).toUpperCase();

        card.innerHTML = `
            <div class="thumb-wrapper">
                <img src="${escapeHTML(video.thumbnail)}" alt="${escapeHTML(video.title)}" loading="lazy">
                ${topBadge}
                <span class="duration-badge">${escapeHTML(video.duration)}</span>
            </div>
            <div class="card-info-row">
                <div class="card-creator-avatar">${escapeHTML(initial)}</div>
                <div class="card-text-col">
                    <h3 class="card-title">${escapeHTML(video.title)}</h3>
                    <div class="card-sub-line">
                        <span>@${escapeHTML(video.creator)} • ${escapeHTML(video.dateLabel)}</span>
                        <span class="spark-count">✦ ${video.sparks}</span>
                    </div>
                </div>
            </div>
        `;

        card.addEventListener("click", () => {
            window.location.href = `watch.html?id=${encodeURIComponent(video.id)}`;
        });
        card.addEventListener("keydown", e => {
            if (e.key === "Enter") {
                window.location.href = `watch.html?id=${encodeURIComponent(video.id)}`;
            }
        });

        grid.appendChild(card);
    });
}

function handleFileSelection(file) {
    if (!file) return;

    if (!file.type.startsWith("video/")) {
        showToast("Format invalide : choisis un fichier .mp4 ou .webm.", "error");
        return;
    }

    document.getElementById("file-name-display").textContent =
        `${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} Mo)`;

    const tempVideo = document.createElement("video");
    tempVideo.preload = "metadata";
    tempVideo.muted = true;
    tempVideo.playsInline = true;
    tempVideo.src = URL.createObjectURL(file);

    tempVideo.onloadeddata = () => {
        tempVideo.currentTime = Math.min(1.5, tempVideo.duration / 2 || 0.5);
    };

    tempVideo.onseeked = () => {
        try {
            const canvas = document.createElement("canvas");
            canvas.width = 640;
            canvas.height = 360;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(tempVideo, 0, 0, canvas.width, canvas.height);
            state.pendingThumbnailDataUrl = canvas.toDataURL("image/jpeg", 0.78);
            state.pendingDuration = formatDuration(tempVideo.duration);
        } catch {
            state.pendingThumbnailDataUrl = null;
        }
    };
}

function uploadVideoToCloudinary(file, onProgress) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        const formData = new FormData();
        formData.append("file", file);
        formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

        xhr.open("POST", `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/video/upload`);

        xhr.upload.onprogress = e => {
            if (e.lengthComputable && onProgress) {
                const pct = Math.min(90, Math.round((e.loaded / e.total) * 90));
                onProgress(pct);
            }
        };

        xhr.onload = () => {
            try {
                const data = JSON.parse(xhr.responseText);
                if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
                    resolve(data.secure_url);
                } else {
                    reject(new Error(data.error?.message || "Échec de l'upload"));
                }
            } catch {
                reject(new Error("Réponse invalide"));
            }
        };

        xhr.onerror = () => reject(new Error("Impossible de joindre le serveur"));
        xhr.send(formData);
    });
}

async function handleVideoUpload(e) {
    e.preventDefault();

    if (state.currentUser && state.currentUser.banned) {
        showToast("Ton compte est banni.", "error");
        return;
    }

    const title = document.getElementById("upload-title").value.trim();
    const creator = state.currentUser ? state.currentUser.username : document.getElementById("upload-creator").value.trim();
    const category = document.getElementById("upload-cat").value;
    const desc = document.getElementById("upload-desc").value.trim();
    const fileInput = document.getElementById("video-file-input");
    const file = fileInput.files && fileInput.files[0];

    if (!title || !creator) return;

    if (file && file.size > 100 * 1024 * 1024) {
        showToast("Fichier trop lourd (100 Mo max).", "error");
        return;
    }

    const progressContainer = document.getElementById("upload-progress-container");
    const progressBar = document.getElementById("upload-progress-bar");
    const percentText = document.getElementById("upload-percent");
    const statusText = document.getElementById("upload-status-text");
    const submitBtn = document.getElementById("submit-upload-btn");

    progressContainer.classList.remove("hidden");
    submitBtn.disabled = true;

    try {
        let finalVideoUrl = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4";

        if (file) {
            statusText.textContent = "Envoi de la vidéo...";
            finalVideoUrl = await uploadVideoToCloudinary(file, pct => {
                progressBar.style.width = `${pct}%`;
                percentText.textContent = `${pct}%`;
            });
        }

        progressBar.style.width = "95%";
        percentText.textContent = "95%";
        statusText.textContent = "Publication...";

        const fallbackThumbs = {
            Gaming: "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=800&q=80",
            Musique: "https://images.unsplash.com/photo-1511379938547-c1f69419868d?auto=format&fit=crop&w=800&q=80",
            Tech: "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=800&q=80",
            Création: "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=800&q=80",
            Vlog: "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=800&q=80"
        };

        const payload = {
            title,
            creator,
            category,
            duration: state.pendingDuration || "01:45",
            thumbnail: state.pendingThumbnailDataUrl || fallbackThumbs[category] || fallbackThumbs.Création,
            video_url: finalVideoUrl,
            description: desc || "Nouvelle vidéo publiée sur Spark."
        };

        const { error } = await supabaseClient.from("videos").insert([payload]);
        if (error) throw new Error(error.message);

        state.pendingThumbnailDataUrl = null;
        state.pendingDuration = null;

        closeModal("upload-modal");
        document.getElementById("upload-form").reset();
        document.getElementById("file-name-display").textContent = "Glisse ta vidéo ici ou clique pour parcourir";

        await fetchVideosFromSupabase();
        switchTab("new");
        showToast("Vidéo publiée avec succès !", "success");
    } catch (err) {
        showToast("Erreur : " + err.message, "error");
    } finally {
        progressContainer.classList.add("hidden");
        progressBar.style.width = "0%";
        submitBtn.disabled = false;
    }
}

function updateHeaderUI() {
    document.getElementById("user-energy").textContent = state.userEnergy;

    const authControls = document.getElementById("auth-controls");
    const userMenu = document.getElementById("user-menu");
    const adminBtn = document.getElementById("open-admin-btn");
    const avatarEl = document.getElementById("header-avatar");

    if (state.currentUser) {
        authControls.classList.add("hidden");
        userMenu.classList.remove("hidden");
        document.getElementById("header-username").textContent = state.currentUser.username;

        if (avatarEl) {
            if (state.currentUser.avatar && state.currentUser.avatar.startsWith("data:image/")) {
                avatarEl.innerHTML = `<img src="${state.currentUser.avatar}" alt="Avatar">`;
            } else {
                avatarEl.textContent = state.currentUser.username.charAt(0).toUpperCase();
            }
        }

        const uploadCreatorInput = document.getElementById("upload-creator");
        if (uploadCreatorInput) {
            uploadCreatorInput.value = state.currentUser.username;
        }

        adminBtn.classList.toggle("hidden", !isStaff());
    } else {
        authControls.classList.remove("hidden");
        userMenu.classList.add("hidden");
        adminBtn.classList.add("hidden");
    }
}

async function handleRedeemEnergyBoost() {
    if (state.userEnergy < 50) {
        showToast("Il te faut 50 ⚡ Énergie.", "error");
        return;
    }

    const username = state.currentUser ? state.currentUser.username.toLowerCase() : "";
    const targetVideo = state.videos.find(v => v.creator.toLowerCase() === username && !v.boosted)
        || state.videos.find(v => !v.boosted);

    if (!targetVideo) {
        showToast("Toutes les vidéos sont déjà mises en avant.", "info");
        return;
    }

    state.userEnergy -= 50;
    targetVideo.boosted = true;
    saveState();
    updateHeaderUI();

    if (!DEMO_IDS.has(targetVideo.id)) {
        await supabaseClient.from("videos").update({ boosted: true }).eq("id", targetVideo.id);
    }

    renderVideoGrid();
    showToast(`Boost activé sur "${targetVideo.title}" !`, "success");
}

async function openAdminModal() {
    if (!isStaff()) return;

    const { data: reportsData } = await supabaseClient
        .from("reports")
        .select("*")
        .order("created_at", { ascending: false });

    const { data: profilesData } = await supabaseClient
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false });

    state.reports = reportsData || [];
    state.profiles = profilesData || [];

    document.getElementById("admin-reports-count").textContent = state.reports.length;

    renderAdminVideos();
    renderAdminReports();
    renderAdminUsers();
    await renderAdminAds();
    openModal("admin-modal");
}

function renderAdminVideos() {
    const container = document.getElementById("admin-panel-videos");
    container.innerHTML = "";

    const realVideos = state.videos.filter(v => !DEMO_IDS.has(v.id));

    if (realVideos.length === 0) {
        container.innerHTML = `<p style="color: var(--text-muted); padding: 1rem;">Aucune vidéo en base.</p>`;
        return;
    }

    realVideos.forEach(video => {
        const row = document.createElement("div");
        row.className = "admin-row";
        row.innerHTML = `
            <div class="admin-row-info">
                <strong>${escapeHTML(video.title)}</strong>
                <span class="admin-row-meta">@${escapeHTML(video.creator)} • ${escapeHTML(video.category)} • ✦ ${video.sparks}</span>
            </div>
            <div class="admin-row-actions">
                <button type="button" class="btn-outline" data-toggle-boost="${video.id}">
                    ${video.boosted ? "Retirer À la une" : "Mettre À la une"}
                </button>
                <button type="button" class="btn-outline danger" data-admin-del="${video.id}">
                    Supprimer
                </button>
            </div>
        `;

        row.querySelector("[data-toggle-boost]").addEventListener("click", async () => {
            const nextState = !video.boosted;
            await supabaseClient.from("videos").update({ boosted: nextState }).eq("id", video.id);
            await fetchVideosFromSupabase();
            renderAdminVideos();
            showToast(nextState ? "Vidéo mise À la une." : "Vidéo retirée de la une.", "success");
        });

        row.querySelector("[data-admin-del]").addEventListener("click", async () => {
            await supabaseClient.from("videos").delete().eq("id", video.id);
            await fetchVideosFromSupabase();
            renderAdminVideos();
            showToast("Vidéo supprimée.", "success");
        });

        container.appendChild(row);
    });
}

function renderAdminReports() {
    const container = document.getElementById("admin-panel-reports");
    container.innerHTML = "";

    if (state.reports.length === 0) {
        container.innerHTML = `<p style="color: var(--text-muted); padding: 1rem;">Aucun signalement en attente.</p>`;
        return;
    }

    state.reports.forEach(report => {
        const row = document.createElement("div");
        row.className = "admin-row";
        row.innerHTML = `
            <div class="admin-row-info">
                <strong>${escapeHTML(report.video_title || "Vidéo #" + report.video_id)} — [${escapeHTML(report.reason)}]</strong>
                <span class="admin-row-meta">Par @${escapeHTML(report.reporter || "Anonyme")} • ${escapeHTML(report.details || "Aucune précision")}</span>
            </div>
            <div class="admin-row-actions">
                <button type="button" class="btn-outline danger" data-del-reported="${report.id}">
                    Supprimer la vidéo
                </button>
                <button type="button" class="btn-outline" data-dismiss-report="${report.id}">
                    Classer
                </button>
            </div>
        `;

        row.querySelector("[data-del-reported]").addEventListener("click", async () => {
            if (report.video_id && !DEMO_IDS.has(report.video_id)) {
                await supabaseClient.from("videos").delete().eq("id", report.video_id);
            }
            await supabaseClient.from("reports").delete().eq("id", report.id);
            await fetchVideosFromSupabase();
            openAdminModal();
            showToast("Vidéo supprimée et signalement traité.", "success");
        });

        row.querySelector("[data-dismiss-report]").addEventListener("click", async () => {
            await supabaseClient.from("reports").delete().eq("id", report.id);
            openAdminModal();
            showToast("Signalement classé.");
        });

        container.appendChild(row);
    });
}

function renderAdminUsers() {
    const container = document.getElementById("admin-panel-users");
    container.innerHTML = "";

    if (state.profiles.length === 0) {
        container.innerHTML = `<p style="color: var(--text-muted); padding: 1rem;">Aucun membre inscrit.</p>`;
        return;
    }

    state.profiles.forEach(profile => {
        const isSelf = state.currentUser && profile.id === state.currentUser.id;
        const roleBadge = `<span class="role-pill ${escapeHTML(profile.role)}">${escapeHTML(profile.role)}</span>`;
        const banBadge = profile.banned ? `<span class="role-pill banned">BANNI</span>` : "";

        let actionsHtml = "";
        if (!isSelf && profile.role !== "admin") {
            if (isAdmin()) {
                const modBtnLabel = profile.role === "moderator" ? "Retirer Modérateur" : "Nommer Modérateur";
                actionsHtml += `<button type="button" class="btn-outline" data-toggle-mod="${profile.id}">${modBtnLabel}</button>`;
            }
            const banBtnLabel = profile.banned ? "Débannir" : "Bannir";
            actionsHtml += `<button type="button" class="btn-outline danger" data-toggle-ban="${profile.id}">${banBtnLabel}</button>`;
        }

        const row = document.createElement("div");
        row.className = "admin-row";
        row.innerHTML = `
            <div class="admin-row-info">
                <div><strong>@${escapeHTML(profile.username)}</strong> ${roleBadge} ${banBadge}</div>
                <span class="admin-row-meta">${escapeHTML(profile.email)}</span>
            </div>
            <div class="admin-row-actions">
                ${actionsHtml}
            </div>
        `;

        const modBtn = row.querySelector("[data-toggle-mod]");
        if (modBtn) {
            modBtn.addEventListener("click", async () => {
                const newRole = profile.role === "moderator" ? "user" : "moderator";
                await supabaseClient.from("profiles").update({ role: newRole }).eq("id", profile.id);
                openAdminModal();
                showToast(`Rôle mis à jour : ${newRole}`, "success");
            });
        }

        const banBtn = row.querySelector("[data-toggle-ban]");
        if (banBtn) {
            banBtn.addEventListener("click", async () => {
                const nextBan = !profile.banned;
                await supabaseClient.from("profiles").update({ banned: nextBan }).eq("id", profile.id);
                openAdminModal();
                showToast(nextBan ? `@${profile.username} banni.` : `@${profile.username} débanni.`, "success");
            });
        }

        container.appendChild(row);
    });
}

async function renderAdminAds() {
    const listEl = document.getElementById("admin-ads-list");
    if (!listEl) return;

    const { data: adsData } = await supabaseClient
        .from("ads")
        .select("*")
        .order("created_at", { ascending: false });

    const ads = adsData || [];
    listEl.innerHTML = "";

    if (ads.length === 0) {
        listEl.innerHTML = `<p style="color: var(--text-muted); font-size: 0.85rem;">Aucune publicité enregistrée.</p>`;
        return;
    }

    ads.forEach(ad => {
        const row = document.createElement("div");
        row.className = "admin-row";
        row.innerHTML = `
            <div class="admin-row-info">
                <strong>${escapeHTML(ad.sponsor)} — ${escapeHTML(ad.title)}</strong>
                <span class="admin-row-meta">${escapeHTML(ad.placement)} • ${ad.clicks || 0} clics • ${ad.active ? "Active" : "En pause"}</span>
            </div>
            <div class="admin-row-actions">
                <button type="button" class="btn-outline" data-toggle-ad="${ad.id}">${ad.active ? "Pause" : "Activer"}</button>
                <button type="button" class="btn-outline danger" data-del-ad="${ad.id}">Supprimer</button>
            </div>
        `;

        row.querySelector("[data-toggle-ad]").addEventListener("click", async () => {
            await supabaseClient.from("ads").update({ active: !ad.active }).eq("id", ad.id);
            await renderAdminAds();
            await loadActiveAd("feed_banner", "ad-banner-top");
        });

        row.querySelector("[data-del-ad]").addEventListener("click", async () => {
            await supabaseClient.from("ads").delete().eq("id", ad.id);
            await renderAdminAds();
            await loadActiveAd("feed_banner", "ad-banner-top");
        });

        listEl.appendChild(row);
    });
}

const INFO_PAGES = {
    algo: {
        title: "Fonctionnement de l'algorithme Spark",
        html: `
            <p>Spark applique 3 règles simples et transparentes :</p>
            <h3>1. Chance égale au départ</h3>
            <p>Chaque nouvelle vidéo apparaît immédiatement dans le flux principal par ordre chronologique, sans filtre lié à la taille de la chaîne.</p>
            <h3>2. Zéro biais de popularité</h3>
            <p>Le nombre d'abonnés n'est pas affiché sur les miniatures.</p>
            <h3>3. L'entraide propulse les vidéos</h3>
            <p>Aider les autres créateurs permet d'accumuler de l'Énergie pour mettre ses propres créations à la une.</p>
        `
    },
    rules: {
        title: "Charte d'entraide honnête",
        html: `
            <p>Spark repose sur des retours constructifs et bienveillants entre créateurs.</p>
            <h3>Interdictions</h3>
            <p>Spam de liens, insultes, harcèlement ou publication de contenus volés.</p>
        `
    },
    boost: {
        title: "Système d'Énergie & Mise à la une",
        html: `
            <p>Chaque retour validé comme utile par un créateur rapporte <strong>+10 ⚡ Énergie</strong>. Dès 50 ⚡, tu peux activer un Boost gratuit depuis ton profil.</p>
        `
    },
    cgu: {
        title: "Conditions Générales & Confidentialité",
        html: `
            <p>Chaque créateur conserve 100 % des droits d'auteur sur ses vidéos publiées sur Spark.</p>
        `
    }
};

function openInfoModal(pageKey) {
    const page = INFO_PAGES[pageKey];
    if (!page) return;
    document.getElementById("info-modal-title").textContent = page.title;
    document.getElementById("info-modal-body").innerHTML = page.html;
    openModal("info-modal");
}

function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
}

function switchTab(tabName) {
    state.currentTab = tabName;
    state.visibleLimit = 8;
    document.querySelectorAll(".nav-item[data-tab]").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    renderVideoGrid();
}

function initEventListeners() {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("q")) {
        state.searchQuery = urlParams.get("q");
        document.getElementById("search-input").value = state.searchQuery;
    }
    if (urlParams.get("creator")) {
        state.searchQuery = urlParams.get("creator");
        document.getElementById("search-input").value = state.searchQuery;
    }

    document.getElementById("mobile-menu-btn").addEventListener("click", () => {
        document.getElementById("sidebar").classList.toggle("open");
    });

    document.getElementById("logo-reset").addEventListener("click", e => {
        e.preventDefault();
        state.searchQuery = "";
        state.currentCategory = "Tout";
        document.getElementById("search-input").value = "";
        document.querySelectorAll(".cat-pill").forEach((b, i) => b.classList.toggle("active", i === 0));
        switchTab("new");
    });

    const searchInput = document.getElementById("search-input");
    searchInput.addEventListener("input", e => {
        state.searchQuery = e.target.value;
        renderVideoGrid();
    });
    document.getElementById("search-form").addEventListener("submit", e => {
        e.preventDefault();
        state.searchQuery = searchInput.value;
        renderVideoGrid();
    });

    document.getElementById("random-spark-btn").addEventListener("click", () => {
        if (state.videos.length === 0) return;
        const sortedByLowViews = [...state.videos].sort((a, b) => (a.views || 0) - (b.views || 0));
        const pool = sortedByLowViews.slice(0, Math.max(3, Math.ceil(sortedByLowViews.length / 2)));
        const randomVideo = pool[Math.floor(Math.random() * pool.length)];
        window.location.href = `watch.html?id=${encodeURIComponent(randomVideo.id)}`;
    });

    document.getElementById("karma-info-btn").addEventListener("click", () => openInfoModal("boost"));

    if (loadFromStorage(STORAGE_KEYS.HERO_HIDDEN, false)) {
        document.getElementById("hero-banner").classList.add("hidden");
    }
    document.getElementById("dismiss-hero-btn").addEventListener("click", () => {
        document.getElementById("hero-banner").classList.add("hidden");
        localStorage.setItem(STORAGE_KEYS.HERO_HIDDEN, JSON.stringify(true));
    });

    document.querySelectorAll(".nav-item[data-tab]").forEach(btn => {
        btn.addEventListener("click", () => {
            switchTab(btn.dataset.tab);
            document.getElementById("sidebar").classList.remove("open");
        });
    });

    document.querySelectorAll(".cat-pill").forEach(btn => {
        btn.addEventListener("click", () => {
            state.currentCategory = btn.dataset.category;
            state.visibleLimit = 8;
            document.querySelectorAll(".cat-pill").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            renderVideoGrid();
            document.getElementById("sidebar").classList.remove("open");
        });
    });

    document.getElementById("load-more-btn").addEventListener("click", () => {
        state.visibleLimit += 8;
        renderVideoGrid();
    });

    document.getElementById("open-upload-btn").addEventListener("click", () => {
        if (!state.currentUser) {
            showToast("Connecte-toi d'abord pour publier.", "error");
            setTimeout(() => { window.location.href = "auth.html"; }, 900);
            return;
        }
        openModal("upload-modal");
    });
    document.getElementById("close-upload-btn").addEventListener("click", () => closeModal("upload-modal"));
    document.getElementById("upload-form").addEventListener("submit", handleVideoUpload);

    const fileInput = document.getElementById("video-file-input");
    const dropzone = document.getElementById("dropzone-area");
    fileInput.addEventListener("change", () => handleFileSelection(fileInput.files[0]));

    dropzone.addEventListener("dragover", e => {
        e.preventDefault();
        dropzone.style.borderColor = "var(--primary)";
    });
    dropzone.addEventListener("dragleave", () => {
        dropzone.style.borderColor = "rgba(139, 92, 246, 0.45)";
    });
    dropzone.addEventListener("drop", e => {
        e.preventDefault();
        dropzone.style.borderColor = "rgba(139, 92, 246, 0.45)";
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            fileInput.files = e.dataTransfer.files;
            handleFileSelection(e.dataTransfer.files[0]);
        }
    });

    document.getElementById("open-profile-btn").addEventListener("click", () => {
        window.location.href = "profile.html";
    });
    document.getElementById("close-profile-btn").addEventListener("click", () => closeModal("profile-modal"));
    document.getElementById("redeem-energy-btn").addEventListener("click", handleRedeemEnergyBoost);
    document.getElementById("logout-btn").addEventListener("click", async () => {
        await supabaseClient.auth.signOut();
        state.currentUser = null;
        updateHeaderUI();
        closeModal("profile-modal");
        showToast("Tu es déconnecté.");
    });

    document.getElementById("open-admin-btn").addEventListener("click", openAdminModal);
    document.getElementById("close-admin-btn").addEventListener("click", () => closeModal("admin-modal"));
    document.querySelectorAll(".admin-tab").forEach(tab => {
        tab.addEventListener("click", () => {
            document.querySelectorAll(".admin-tab").forEach(t => t.classList.remove("active"));
            tab.classList.add("active");
            const target = tab.dataset.adminTab;
            document.getElementById("admin-panel-videos").classList.toggle("hidden", target !== "videos");
            document.getElementById("admin-panel-reports").classList.toggle("hidden", target !== "reports");
            document.getElementById("admin-panel-users").classList.toggle("hidden", target !== "users");
            document.getElementById("admin-panel-ads").classList.toggle("hidden", target !== "ads");
        });
    });

    document.getElementById("create-ad-form").addEventListener("submit", async e => {
        e.preventDefault();
        const sponsor = document.getElementById("ad-sponsor").value.trim();
        const placement = document.getElementById("ad-placement").value;
        const title = document.getElementById("ad-title").value.trim();
        const target_url = document.getElementById("ad-url").value.trim();

        if (!sponsor || !title) return;

        await supabaseClient.from("ads").insert([{ sponsor, placement, title, target_url, active: true }]);
        e.target.reset();
        await renderAdminAds();
        await loadActiveAd("feed_banner", "ad-banner-top");
        showToast("Publicité enregistrée.", "success");
    });

    document.getElementById("close-info-btn").addEventListener("click", () => closeModal("info-modal"));
    document.getElementById("footer-rules-link").addEventListener("click", e => { e.preventDefault(); openInfoModal("rules"); });
    document.getElementById("footer-algo-link").addEventListener("click", e => { e.preventDefault(); openInfoModal("algo"); });
    document.getElementById("footer-cgu-link").addEventListener("click", e => { e.preventDefault(); openInfoModal("cgu"); });

    document.querySelectorAll(".modal-overlay").forEach(overlay => {
        overlay.addEventListener("click", e => {
            if (e.target === overlay) closeModal(overlay.id);
        });
    });

    document.addEventListener("keydown", e => {
        if (e.key === "Escape") {
            ["upload-modal", "profile-modal", "info-modal", "admin-modal"].forEach(closeModal);
        }
    });
}

document.addEventListener("DOMContentLoaded", async () => {
    initEventListeners();
    await initAuthSession();
    await fetchVideosFromSupabase();
    await loadActiveAd("feed_banner", "ad-banner-top");
});