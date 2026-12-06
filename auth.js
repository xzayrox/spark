"use strict";

const SUPABASE_URL = "https://plkmowdlncnudyhzphaw.supabase.co";
const SUPABASE_KEY = "sb_publishable_lH-3_46gAdlt_qkZd0dLAg_izgCnBJi";
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let mode = "login";

const tabLogin = document.getElementById("tab-login");
const tabRegister = document.getElementById("tab-register");
const usernameGroup = document.getElementById("username-group");
const usernameInput = document.getElementById("username");
const formTitle = document.getElementById("form-title");
const formSubtitle = document.getElementById("form-subtitle");
const submitBtn = document.getElementById("submit-btn");
const alertBox = document.getElementById("auth-alert");

function showAlert(msg, type) {
    alertBox.textContent = msg;
    alertBox.className = "alert-box " + type;
}

function clearAlert() {
    alertBox.className = "alert-box";
    alertBox.textContent = "";
}

tabLogin.addEventListener("click", () => {
    mode = "login";
    tabLogin.classList.add("active");
    tabRegister.classList.remove("active");
    usernameGroup.classList.add("hidden");
    usernameInput.required = false;
    formTitle.textContent = "Content de te revoir";
    formSubtitle.textContent = "Connecte-toi pour publier tes vidéos et gérer tes Sparks.";
    submitBtn.textContent = "Se connecter";
    clearAlert();
});

tabRegister.addEventListener("click", () => {
    mode = "register";
    tabRegister.classList.add("active");
    tabLogin.classList.remove("active");
    usernameGroup.classList.remove("hidden");
    usernameInput.required = true;
    formTitle.textContent = "Créer un compte Spark";
    formSubtitle.textContent = "Rejoins la plateforme et lance ta première création.";
    submitBtn.textContent = "Créer mon compte";
    clearAlert();
});

document.getElementById("auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    clearAlert();
    submitBtn.disabled = true;

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const username = usernameInput.value.trim();

    try {
        if (mode === "register") {
            if (!username) {
                throw new Error("Choisis un pseudo créateur.");
            }

            const { data: existing } = await supabaseClient
                .from("profiles")
                .select("username")
                .ilike("username", username)
                .maybeSingle();

            if (existing) {
                throw new Error("Ce pseudo est déjà pris sur Spark.");
            }

            const { data, error } = await supabaseClient.auth.signUp({
                email,
                password
            });

            if (error) throw new Error(error.message);

            if (data.user) {
                const { error: profileError } = await supabaseClient
                    .from("profiles")
                    .insert([{
                        id: data.user.id,
                        username: username,
                        email: email,
                        role: "user",
                        banned: false
                    }]);

                if (profileError) throw new Error(profileError.message);
            }

            showAlert("Compte créé avec succès ! Redirection...", "success");
            setTimeout(() => {
                window.location.href = "index.html";
            }, 900);
        } else {
            const { data, error } = await supabaseClient.auth.signInWithPassword({
                email,
                password
            });

            if (error) throw new Error("Identifiants incorrects.");

            const { data: profile } = await supabaseClient
                .from("profiles")
                .select("*")
                .eq("id", data.user.id)
                .maybeSingle();

            if (profile && profile.banned) {
                await supabaseClient.auth.signOut();
                throw new Error("Ce compte a été banni par la modération.");
            }

            if (!profile) {
                await supabaseClient.from("profiles").insert([{
                    id: data.user.id,
                    username: email.split("@")[0],
                    email: email,
                    role: "user",
                    banned: false
                }]);
            }

            showAlert("Connexion réussie ! Redirection...", "success");
            setTimeout(() => {
                window.location.href = "index.html";
            }, 700);
        }
    } catch (err) {
        showAlert(err.message, "error");
        submitBtn.disabled = false;
    }
});

const canvas = document.getElementById("galaxy-canvas");
const ctx = canvas.getContext("2d");
let stars = [];

function resizeCanvas() {
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    stars = Array.from({ length: 130 }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 1.8 + 0.3,
        alpha: Math.random(),
        speed: Math.random() * 0.015 + 0.004,
        driftX: (Math.random() - 0.5) * 0.15,
        driftY: (Math.random() - 0.5) * 0.15
    }));
}

function animateGalaxy() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of stars) {
        s.alpha += s.speed;
        s.x += s.driftX;
        s.y += s.driftY;

        if (s.x < 0) s.x = canvas.width;
        if (s.x > canvas.width) s.x = 0;
        if (s.y < 0) s.y = canvas.height;
        if (s.y > canvas.height) s.y = 0;

        const opacity = 0.25 + Math.abs(Math.sin(s.alpha)) * 0.75;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(248, 250, 252, ${opacity})`;
        ctx.fill();
    }
    requestAnimationFrame(animateGalaxy);
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
animateGalaxy();