import { api } from "../api.js";
import { initAnimations } from "../animations.js";
import { initStorefrontLayout } from "../layout.js";
import { esc, getQueryParam, showToast } from "../utils.js";

document.addEventListener("DOMContentLoaded", async () => {
  await initStorefrontLayout();
  initAnimations();

  const nextUrl = getQueryParam("next") || "/account.html";

  const loginForm = document.getElementById("login-form");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = loginForm.querySelector("button[type='submit']");
      btn.disabled = true;
      try {
        await api.auth.login({
          email: loginForm.email.value.trim(),
          password: loginForm.password.value,
        });
        showToast("Signed in successfully.", "success");
        window.location.href = nextUrl;
      } catch (err) {
        showToast(err.message, "error");
        btn.disabled = false;
      }
    });

    const forgotToggle = document.getElementById("forgot-toggle");
    const forgotPanel = document.getElementById("forgot-panel");
    forgotToggle?.addEventListener("click", () => forgotPanel?.classList.toggle("hidden"));

    document.getElementById("forgot-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await api.auth.forgotPassword(e.target.email.value.trim());
        showToast(res.message, "success");
        const devHint = document.getElementById("dev-reset-hint");
        if (devHint && res.data?.dev_reset_token) {
          devHint.classList.remove("hidden");
          devHint.innerHTML = `Development reset token generated. You may reset immediately below:<br><code class="break-all text-[10px]">${esc(res.data.dev_reset_token)}</code>`;
          document.getElementById("reset-token-input").value = res.data.dev_reset_token;
          document.getElementById("reset-form")?.classList.remove("hidden");
        }
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("reset-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await api.auth.resetPassword({
          token: e.target.token.value.trim(),
          new_password: e.target.new_password.value,
        });
        showToast(res.message, "success");
        forgotPanel.classList.add("hidden");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  const registerForm = document.getElementById("register-form");
  if (registerForm) {
    registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (registerForm.password.value !== registerForm.confirm_password.value) {
        showToast("Passwords do not match.", "error");
        return;
      }
      const btn = registerForm.querySelector("button[type='submit']");
      btn.disabled = true;
      try {
        await api.auth.register({
          full_name: registerForm.full_name.value.trim(),
          email: registerForm.email.value.trim(),
          phone: registerForm.phone.value.trim() || null,
          password: registerForm.password.value,
        });
        showToast("Welcome to HIMALAYAN.", "success");
        window.location.href = nextUrl;
      } catch (err) {
        showToast(err.message, "error");
        btn.disabled = false;
      }
    });
  }
});
