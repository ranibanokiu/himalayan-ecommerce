import { api } from "../api.js";
import { initAnimations } from "../animations.js";
import { initStorefrontLayout } from "../layout.js";
import { showToast } from "../utils.js";

document.addEventListener("DOMContentLoaded", async () => {
  await initStorefrontLayout();
  initAnimations();

  const contactForm = document.getElementById("contact-form");
  if (contactForm) {
    contactForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = contactForm.querySelector("button[type='submit']");
      btn.disabled = true;
      try {
        const res = await api.public.submitContact({
          full_name: contactForm.full_name.value.trim(),
          email: contactForm.email.value.trim(),
          phone: contactForm.phone.value.trim() || null,
          subject: contactForm.subject.value.trim(),
          message: contactForm.message.value.trim(),
        });
        showToast(res.message, "success");
        contactForm.reset();
      } catch (err) {
        showToast(err.message, "error");
      } finally {
        btn.disabled = false;
      }
    });
  }
});
