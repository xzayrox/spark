"use strict";

const SUPABASE_URL = "https://plkmowdlncnudyhzphaw.supabase.co";
const SUPABASE_KEY = "sb_publishable_lH-3_46gAdlt_qkZd0dLAg_izgCnBJi";
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const STORAGE_KEYS = {
    SPARKED: "spark_sparked_v1",
    ENERGY: "spark_energy_v1"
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

const watchState = {
    allVideos: [],
    video: null,
    currentUser: null,
    userEnergy: loadFromStorage(STORAGE_KEYS.ENERGY, 20),
    sparkedIds: loadFromStorage(STORAGE_KEYS.SPARKED, [])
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
        localStorage.setItem(STORAGE_KEYS.SPARKED, JSON.stringify(watchState.sparkedIds));
        localStorage.setItem(STORAGE_KEYS.ENERGY, JSON.stringify(watchState.userEnergy));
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

function isStaff() {
    return watchState.currentUser && (watchState.currentUser.role === "admin" || watchState.currentUser.role === "moderator");
}

function canDeleteVideo(video) {
    if (!watchState.currentUser || !video) return false;
    if (isStaff()) return true;
    return video.creator.toLowerCase() === watchState.currentUser.username.toLowerCase();
}

function getVideoIdFromURL() {
    const params = new URLSearchParams(window.location.search);
    const rawId = params.get("id");
    if (!rawId) return null;
    return /^\d+$/.test(rawId) ? Number(rawId) : rawId;
}

async function initAuthSession() {
    const { data: { session } } = await supabaseClient.auth.getSession();

    if (!session || !session.user) {
        watchState.currentUser = null;
        updateWatchHeader();
        return;
    }

    const { data: profile } = await supabaseClient
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .maybeSingle();

    if (profile && profile.banned) {
        await supabaseClient.auth.signOut();
        watchState.currentUser = null;
        updateWatchHeader();
        showToast("Ton compte a été banni par la modération.", "error");
        return;
    }

    watchState.currentUser = profile || {
        id: session.user.id,
        username: session.user.email.split("@")[0],
        email: session.user.email,
        role: "user",
        banned: false,
        avatar: ""
    };

    updateWatchHeader();
}

function updateWatchHeader() {
    document.getElementById("watch-user-energy").textContent = watchState.userEnergy;

    const authControls = document.getElementById("watch-auth-controls");
    const userMenu = document.getElementById("watch-user-menu");
    const authorInput = document.getElementById("watch-comment-author");
    const avatarEl = document.getElementById("watch-header-avatar");

    if (watchState.currentUser) {
        authControls.classList.add("hidden");
        userMenu.classList.remove("hidden");
        document.getElementById("watch-header-username").textContent = watchState.currentUser.username;

        if (avatarEl) {
            if (watchState.currentUser.avatar && watchState.currentUser.avatar.startsWith("data:image/")) {
                avatarEl.innerHTML = `<img src="${watchState.currentUser.avatar}" alt="Avatar">`;
            } else {
                avatarEl.textContent = watchState.currentUser.username.charAt(0).toUpperCase();
            }
        }

        if (authorInput) {
            authorInput.value = watchState.currentUser.username;
        }
    } else {
        authControls.classList.remove("hidden");
        userMenu.classList.add("hidden");
    }

    updateDeleteButtonVisibility();
}

function updateDeleteButtonVisibility() {
    const delBtn = document.getElementById("watch-delete-btn");
    if (!delBtn) return;
    const isReal = watchState.video && !DEMO_IDS.has(watchState.video.id);
    delBtn.classList.toggle("hidden", !(isReal && canDeleteVideo(watchState.video)));
}

async function loadWatchAd() {
    const el = document.getElementById("ad-banner-watch");
    if (!el) return;

    const { data } = await supabaseClient
        .from("ads")
        .select("*")
        .eq("placement", "watch_banner")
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

async function loadVideoAndFeed() {
    const videoId = getVideoIdFromURL();

    const { data: videosData, error } = await supabaseClient
        .from("videos")
        .select("*")
        .order("created_at", { ascending: false });

    const { data: commentsData } = await supabaseClient
        .from("comments")
        .select("*")
        .order("created_at", { ascending: true });

    const allComments = commentsData || [];

    if (error || !videosData || videosData.length === 0) {
        watchState.allVideos = [...DEFAULT_VIDEOS];
    } else {
        watchState.allVideos = videosData.map(v => ({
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

    watchState.video = watchState.allVideos.find(v => String(v.id) === String(videoId)) || watchState.allVideos[0];

    if (!watchState.video) {
        document.getElementById("watch-title").textContent = "Vidéo introuvable";
        return;
    }

    watchState.video.views = (watchState.video.views || 0) + 1;
    if (!DEMO_IDS.has(watchState.video.id)) {
        await supabaseClient
            .from("videos")
            .update({ views: watchState.video.views })
            .eq("id", watchState.video.id);
    }

    renderVideoDetails();
    renderComments();
    renderUpNext();
    updateDeleteButtonVisibility();
}

function renderVideoDetails() {
    const v = watchState.video;
    document.title = `${v.title} — Spark`;

    const player = document.getElementById("watch-video-player");
    player.src = v.videoUrl;
    player.poster = v.thumbnail;

    document.getElementById("watch-category").textContent = v.category;
    document.getElementById("watch-boost-badge").classList.toggle("hidden", !v.boosted);
    document.getElementById("watch-title").textContent = v.title;

    const creatorLink = document.getElementById("watch-creator-name");
    creatorLink.textContent = `@${v.creator}`;
    creatorLink.href = `index.html?creator=${encodeURIComponent(v.creator)}`;

    document.getElementById("watch-creator-avatar").textContent = v.creator.charAt(0).toUpperCase();
    document.getElementById("watch-date-views").textContent = `Publié ${v.dateLabel} • ${v.views} vues`;
    document.getElementById("watch-description").textContent = v.description || "Aucune description fournie.";

    const sparkBtn = document.getElementById("watch-spark-btn");
    const isSparked = watchState.sparkedIds.includes(v.id);
    sparkBtn.classList.toggle("sparked", isSparked);
    document.getElementById("watch-spark-count").textContent = v.sparks;
}

function renderComments() {
    const comments = watchState.video.comments || [];
    const list = document.getElementById("watch-comments-list");
    document.getElementById("watch-comment-count").textContent = comments.length;

    list.innerHTML = "";

    if (comments.length === 0) {
        list.innerHTML = `
            <div style="padding: 1.5rem; text-align: center; background: var(--bg-card); border: 1px dashed var(--border); border-radius: var(--radius-md); color: var(--text-muted); font-size: 0.88rem;">
                Aucun retour pour le moment. Sois le premier à aider <strong>@${escapeHTML(watchState.video.creator)}</strong> avec un conseil concret !
            </div>
        `;
        return;
    }

    comments.forEach(c => {
        const item = document.createElement("div");
        item.className = `comment-item ${c.helpful ? "helpful" : ""}`;

        const helpfulBadge = c.helpful
            ? `<span class="helpful-badge">✓ Retour utile (+10 ⚡)</span>`
            : `<button type="button" class="mark-helpful-btn" data-comment-id="${c.id}">Marquer utile (+10 ⚡)</button>`;

        const canDelComment = isStaff() || (watchState.currentUser && c.author && c.author.toLowerCase() === watchState.currentUser.username.toLowerCase());
        const deleteCommentBtn = canDelComment
            ? `<button type="button" class="mark-helpful-btn" style="color: var(--danger); border-color: rgba(239,68,68,0.35);" data-del-comment="${c.id}">Supprimer</button>`
            : "";

        const dateStr = c.created_at ? new Date(c.created_at).toLocaleDateString("fr-FR") : "Récent";

        item.innerHTML = `
            <div class="comment-top">
                <span class="comment-author">@${escapeHTML(c.author)}</span>
                <span class="comment-date">${escapeHTML(dateStr)}</span>
            </div>
            <p class="comment-text">${escapeHTML(c.text)}</p>
            <div class="comment-footer" style="display:flex; gap:0.5rem; align-items:center; flex-wrap:wrap;">
                ${helpfulBadge}
                ${deleteCommentBtn}
            </div>
        `;

        const helpBtn = item.querySelector(".mark-helpful-btn[data-comment-id]");
        if (helpBtn) {
            helpBtn.addEventListener("click", async () => {
                if (c.helpful) return;
                c.helpful = true;
                watchState.userEnergy += 10;
                saveState();
                updateWatchHeader();

                if (!DEMO_IDS.has(watchState.video.id)) {
                    await supabaseClient.from("comments").update({ helpful: true }).eq("id", c.id);
                }

                renderComments();
                showToast("Retour marqué utile ! +10 ⚡ Énergie.", "success");
            });
        }

        const delBtn = item.querySelector("[data-del-comment]");
        if (delBtn) {
            delBtn.addEventListener("click", async () => {
                if (!DEMO_IDS.has(watchState.video.id)) {
                    await supabaseClient.from("comments").delete().eq("id", c.id);
                }
                watchState.video.comments = watchState.video.comments.filter(itemComment => itemComment.id !== c.id);
                renderComments();
                showToast("Commentaire supprimé.", "success");
            });
        }

        list.appendChild(item);
    });
}

function renderUpNext() {
    const container = document.getElementById("watch-up-next-list");
    container.innerHTML = "";

    const others = watchState.allVideos
        .filter(v => String(v.id) !== String(watchState.video.id))
        .slice(0, 6);

    others.forEach(video => {
        const card = document.createElement("a");
        card.href = `watch.html?id=${encodeURIComponent(video.id)}`;
        card.className = "up-next-card";

        card.innerHTML = `
            <div class="up-next-thumb">
                <img src="${escapeHTML(video.thumbnail)}" alt="${escapeHTML(video.title)}" loading="lazy">
                <span class="duration-badge">${escapeHTML(video.duration)}</span>
            </div>
            <div class="up-next-info">
                <h4 class="up-next-title">${escapeHTML(video.title)}</h4>
                <span class="up-next-creator">@${escapeHTML(video.creator)}</span>
                <span class="up-next-meta">✦ ${video.sparks} Sparks • ${escapeHTML(video.category)}</span>
            </div>
        `;

        container.appendChild(card);
    });
}

function openModal(id) {
    const m = document.getElementById(id);
    if (m) {
        m.classList.add("open");
        m.setAttribute("aria-hidden", "false");
    }
}

function closeModal(id) {
    const m = document.getElementById(id);
    if (m) {
        m.classList.remove("open");
        m.setAttribute("aria-hidden", "true");
    }
}

document.addEventListener("DOMContentLoaded", async () => {
    await initAuthSession();
    await loadVideoAndFeed();
    await loadWatchAd();

    document.getElementById("watch-search-form").addEventListener("submit", e => {
        e.preventDefault();
        const q = document.getElementById("watch-search-input").value.trim();
        window.location.href = q ? `index.html?q=${encodeURIComponent(q)}` : "index.html";
    });

    document.getElementById("watch-spark-btn").addEventListener("click", async () => {
        const v = watchState.video;
        if (!v) return;

        const idx = watchState.sparkedIds.indexOf(v.id);
        if (idx === -1) {
            watchState.sparkedIds.push(v.id);
            v.sparks += 1;
            showToast(`Spark envoyé à @${v.creator} !`, "success");
        } else {
            watchState.sparkedIds.splice(idx, 1);
            v.sparks = Math.max(0, v.sparks - 1);
            showToast("Spark retiré.");
        }

        saveState();
        renderVideoDetails();

        if (!DEMO_IDS.has(v.id)) {
            await supabaseClient.from("videos").update({ sparks: v.sparks }).eq("id", v.id);
        }
    });

    const supportAmountInput = document.getElementById("support-amount");

    document.getElementById("watch-support-btn").addEventListener("click", () => {
        const creator = watchState.video ? watchState.video.creator : "Créateur";
        document.getElementById("support-creator-label").textContent = `Soutenir @${creator} sur Spark.`;
        openModal("support-modal");
    });

    document.getElementById("close-support-btn").addEventListener("click", () => closeModal("support-modal"));

    document.querySelectorAll(".tip-preset-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".tip-preset-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            supportAmountInput.value = btn.dataset.amount;
        });
    });

    document.getElementById("support-form").addEventListener("submit", async e => {
        e.preventDefault();
        const video = watchState.video;
        if (!video) return;

        const amount = Number(supportAmountInput.value);
        const message = document.getElementById("support-message").value.trim();
        const supporterName = watchState.currentUser ? watchState.currentUser.username : "Visiteur_Spark";

        if (!amount || amount <= 0) return;

        await supabaseClient.from("supporters").insert([{
            video_id: !DEMO_IDS.has(video.id) ? video.id : null,
            creator_name: video.creator,
            supporter_name: supporterName,
            amount,
            message
        }]);

        const { data: creatorProfile } = await supabaseClient
            .from("profiles")
            .select("id, tips_received, support_url")
            .ilike("username", video.creator)
            .maybeSingle();

        if (creatorProfile) {
            const nextTips = Number(creatorProfile.tips_received || 0) + amount;
            await supabaseClient
                .from("profiles")
                .update({ tips_received: nextTips })
                .eq("id", creatorProfile.id);

            if (creatorProfile.support_url && creatorProfile.support_url.startsWith("https://")) {
                window.open(creatorProfile.support_url, "_blank", "noopener,noreferrer");
            }
        }

        closeModal("support-modal");
        document.getElementById("support-form").reset();
        supportAmountInput.value = "5";
        showToast(`Soutien de ${amount.toFixed(2)} € envoyé à @${video.creator} !`, "success");
    });

    document.getElementById("watch-share-btn").addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            showToast("Lien de la vidéo copié !", "success");
        } catch {
            showToast("Copie le lien depuis la barre d'adresse.");
        }
    });

    document.getElementById("watch-delete-btn").addEventListener("click", async () => {
        const v = watchState.video;
        if (!v || DEMO_IDS.has(v.id) || !canDeleteVideo(v)) return;

        const { error } = await supabaseClient.from("videos").delete().eq("id", v.id);
        if (error) {
            showToast("Erreur lors de la suppression : " + error.message, "error");
            return;
        }

        showToast("Vidéo supprimée.", "success");
        setTimeout(() => { window.location.href = "index.html"; }, 700);
    });

    document.getElementById("watch-comment-form").addEventListener("submit", async e => {
        e.preventDefault();
        if (watchState.currentUser && watchState.currentUser.banned) {
            showToast("Ton compte est banni.", "error");
            return;
        }

        const authorInput = document.getElementById("watch-comment-author");
        const textInput = document.getElementById("watch-comment-input");
        const author = watchState.currentUser ? watchState.currentUser.username : authorInput.value.trim();
        const text = textInput.value.trim();

        if (!author || !text) return;

        const newCommentObj = {
            video_id: watchState.video.id,
            author,
            text,
            helpful: false,
            created_at: new Date().toISOString()
        };

        if (!DEMO_IDS.has(watchState.video.id)) {
            const { data: inserted } = await supabaseClient
                .from("comments")
                .insert([{ video_id: watchState.video.id, author, text, helpful: false }])
                .select()
                .single();

            if (inserted) newCommentObj.id = inserted.id;
        } else {
            newCommentObj.id = Date.now();
        }

        watchState.video.comments.push(newCommentObj);
        renderComments();
        textInput.value = "";
        showToast("Retour publié !", "success");
    });

    document.getElementById("watch-report-btn").addEventListener("click", () => openModal("report-modal"));
    document.getElementById("close-report-btn").addEventListener("click", () => closeModal("report-modal"));

    document.getElementById("report-form").addEventListener("submit", async e => {
        e.preventDefault();
        const reason = document.getElementById("report-reason").value;
        const details = document.getElementById("report-details").value.trim();
        if (!reason) return;

        await supabaseClient.from("reports").insert([{
            video_id: !DEMO_IDS.has(watchState.video.id) ? watchState.video.id : null,
            video_title: watchState.video.title,
            reporter: watchState.currentUser ? watchState.currentUser.username : "Anonyme",
            reason,
            details
        }]);

        closeModal("report-modal");
        document.getElementById("report-form").reset();
        showToast("Signalement envoyé à la modération.", "success");
    });

    document.querySelectorAll(".modal-overlay").forEach(overlay => {
        overlay.addEventListener("click", e => {
            if (e.target === overlay) closeModal(overlay.id);
        });
    });

    document.addEventListener("keydown", e => {
        if (e.key === "Escape") {
            closeModal("report-modal");
            closeModal("support-modal");
        }
    });
});