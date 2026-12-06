"use strict";

const SUPABASE_URL = "https://plkmowdlncnudyhzphaw.supabase.co";
const SUPABASE_KEY = "sb_publishable_lH-3_46gAdlt_qkZd0dLAg_izgCnBJi";
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const STORAGE_KEYS = {
    ENERGY: "spark_energy_v1"
};

const profileState = {
    sessionUser: null,
    profile: null,
    videos: [],
    energy: loadEnergy(),
    pendingAvatar: ""
};

function loadEnergy() {
    try {
        const raw = localStorage.getItem(STORAGE_KEYS.ENERGY);
        return raw ? JSON.parse(raw) : 20;
    } catch {
        return 20;
    }
}

function saveEnergy() {
    try {
        localStorage.setItem(STORAGE_KEYS.ENERGY, JSON.stringify(profileState.energy));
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

function getRank(energy) {
    if (energy >= 150) return "Mentor Or";
    if (energy >= 50) return "Dénicheur Argent";
    return "Découvreur Bronze";
}

function renderAvatarElement(container, avatarData, fallbackLetter) {
    if (avatarData && avatarData.startsWith("data:image/")) {
        container.innerHTML = `<img src="${avatarData}" alt="Avatar">`;
    } else {
        container.textContent = (fallbackLetter || "N").charAt(0).toUpperCase();
    }
}

function renderProfileHeader() {
    const p = profileState.profile;
    const username = p.username;
    const initial = username.charAt(0).toUpperCase();

    document.title = `@${username} — Mon Profil Spark`;
    document.getElementById("profile-top-energy").textContent = profileState.energy;
    document.getElementById("profile-display-name").textContent = `@${username}`;

    const badge = document.getElementById("profile-role-badge");
    badge.textContent = p.role || "user";
    badge.className = `role-pill ${p.role || "user"}`;

    document.getElementById("profile-rank-text").textContent =
        `${getRank(profileState.energy)} • ${profileState.energy} ⚡ Énergie`;

    document.getElementById("profile-bio-preview").textContent =
        p.bio && p.bio.trim() !== "" ? p.bio : "Aucune bio définie pour le moment.";

    renderAvatarElement(document.getElementById("profile-page-avatar"), profileState.pendingAvatar || p.avatar, initial);

    document.getElementById("edit-username").value = username;
    document.getElementById("edit-bio").value = p.bio || "";
    document.getElementById("edit-email").value = profileState.sessionUser.email || "";

    const myVideos = profileState.videos.filter(
        v => v.creator.toLowerCase() === username.toLowerCase()
    );
    const totalSparks = myVideos.reduce((sum, v) => sum + (v.sparks || 0), 0);

    document.getElementById("profile-stat-videos").textContent = myVideos.length;
    document.getElementById("profile-stat-sparks").textContent = totalSparks;
    document.getElementById("profile-stat-energy").textContent = profileState.energy;

    const listEl = document.getElementById("profile-my-videos");
    listEl.innerHTML = "";

    if (myVideos.length === 0) {
        listEl.innerHTML = `<p style="color: var(--text-muted); font-size: 0.88rem;">Tu n'as encore publié aucune vidéo.</p>`;
        return;
    }

    myVideos.forEach(video => {
        const row = document.createElement("div");
        row.className = "profile-video-item";
        row.innerHTML = `
            <div>
                <a href="watch.html?id=${encodeURIComponent(video.id)}" style="font-weight: 600;">${escapeHTML(video.title)}</a>
                <div style="font-size: 0.78rem; color: var(--text-muted);">
                    ✦ ${video.sparks || 0} Sparks • ${escapeHTML(video.category)} • ${video.boosted ? "À la une" : "Standard"}
                </div>
            </div>
            <button type="button" class="btn-outline danger" data-del-vid="${video.id}" style="padding: 0.35rem 0.7rem; font-size: 0.78rem;">
                Supprimer
            </button>
        `;
        row.querySelector("[data-del-vid]").addEventListener("click", async () => {
            await supabaseClient.from("videos").delete().eq("id", video.id);
            profileState.videos = profileState.videos.filter(v => v.id !== video.id);
            renderProfileHeader();
            showToast("Vidéo supprimée.", "success");
        });
        listEl.appendChild(row);
    });
}

function handleAvatarFile(file) {
    if (!file || !file.type.startsWith("image/")) {
        showToast("Choisis une image valide.", "error");
        return;
    }

    const reader = new FileReader();
    reader.onload = () => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = 200;
            canvas.height = 200;
            const ctx = canvas.getContext("2d");
            const size = Math.min(img.width, img.height);
            const sx = (img.width - size) / 2;
            const sy = (img.height - size) / 2;
            ctx.drawImage(img, sx, sy, size, size, 0, 0, 200, 200);
            profileState.pendingAvatar = canvas.toDataURL("image/jpeg", 0.8);
            renderAvatarElement(
                document.getElementById("profile-page-avatar"),
                profileState.pendingAvatar,
                profileState.profile.username
            );
            showToast("Aperçu de l'avatar prêt. Clique sur Enregistrer.");
        };
        img.src = reader.result;
    };
    reader.readAsDataURL(file);
}

document.addEventListener("DOMContentLoaded", async () => {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session || !session.user) {
        window.location.href = "auth.html";
        return;
    }

    profileState.sessionUser = session.user;

    const { data: profile } = await supabaseClient
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .maybeSingle();

    profileState.profile = profile || {
        id: session.user.id,
        username: session.user.email.split("@")[0],
        email: session.user.email,
        role: "user",
        bio: "",
        avatar: ""
    };

    profileState.pendingAvatar = profileState.profile.avatar || "";

    const { data: videosData } = await supabaseClient
        .from("videos")
        .select("*")
        .order("created_at", { ascending: false });

    profileState.videos = videosData || [];
    renderProfileHeader();

    document.getElementById("avatar-file-input").addEventListener("change", e => {
        if (e.target.files && e.target.files[0]) {
            handleAvatarFile(e.target.files[0]);
        }
    });

    document.getElementById("reset-avatar-btn").addEventListener("click", () => {
        profileState.pendingAvatar = "";
        renderAvatarElement(
            document.getElementById("profile-page-avatar"),
            "",
            profileState.profile.username
        );
    });

    document.getElementById("profile-info-form").addEventListener("submit", async e => {
        e.preventDefault();
        const nextUsername = document.getElementById("edit-username").value.trim();
        const nextBio = document.getElementById("edit-bio").value.trim();

        if (!nextUsername) return;

        if (nextUsername.toLowerCase() !== profileState.profile.username.toLowerCase()) {
            const { data: taken } = await supabaseClient
                .from("profiles")
                .select("id")
                .ilike("username", nextUsername)
                .neq("id", profileState.sessionUser.id)
                .maybeSingle();

            if (taken) {
                showToast("Ce pseudo est déjà utilisé.", "error");
                return;
            }
        }

        const { error } = await supabaseClient
            .from("profiles")
            .update({
                username: nextUsername,
                bio: nextBio,
                avatar: profileState.pendingAvatar
            })
            .eq("id", profileState.sessionUser.id);

        if (error) {
            showToast("Erreur : " + error.message, "error");
            return;
        }

        profileState.profile.username = nextUsername;
        profileState.profile.bio = nextBio;
        profileState.profile.avatar = profileState.pendingAvatar;
        renderProfileHeader();
        showToast("Profil mis à jour !", "success");
    });

    document.getElementById("security-form").addEventListener("submit", async e => {
        e.preventDefault();
        const nextEmail = document.getElementById("edit-email").value.trim();
        const nextPassword = document.getElementById("edit-password").value;

        const updates = {};
        if (nextEmail && nextEmail !== profileState.sessionUser.email) {
            updates.email = nextEmail;
        }
        if (nextPassword && nextPassword.length >= 6) {
            updates.password = nextPassword;
        }

        if (Object.keys(updates).length === 0) {
            showToast("Aucune modification de sécurité détectée.");
            return;
        }

        const { error } = await supabaseClient.auth.updateUser(updates);
        if (error) {
            showToast("Erreur : " + error.message, "error");
            return;
        }

        if (updates.email) {
            await supabaseClient
                .from("profiles")
                .update({ email: updates.email })
                .eq("id", profileState.sessionUser.id);
            profileState.sessionUser.email = updates.email;
        }

        document.getElementById("edit-password").value = "";
        showToast("Informations de sécurité mises à jour !", "success");
    });

    document.getElementById("profile-boost-btn").addEventListener("click", async () => {
        if (profileState.energy < 50) {
            showToast("Il te faut 50 ⚡ Énergie.", "error");
            return;
        }

        const target = profileState.videos.find(
            v => v.creator.toLowerCase() === profileState.profile.username.toLowerCase() && !v.boosted
        );

        if (!target) {
            showToast("Aucune vidéo éligible à booster.", "info");
            return;
        }

        profileState.energy -= 50;
        target.boosted = true;
        saveEnergy();
        await supabaseClient.from("videos").update({ boosted: true }).eq("id", target.id);
        renderProfileHeader();
        showToast(`"${target.title}" est maintenant À la une !`, "success");
    });

    document.getElementById("profile-logout-btn").addEventListener("click", async () => {
        await supabaseClient.auth.signOut();
        window.location.href = "index.html";
    });
});