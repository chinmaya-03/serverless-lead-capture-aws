(function () {
  "use strict";

  const form = document.getElementById("contact-form");
  const status = document.getElementById("form-status");
  const button = form.querySelector("button[type='submit']");

  function showStatus(text, ok) {
    status.textContent = text;
    status.className = "text-center mt-3 mb-0 " + (ok ? "text-success" : "text-danger");
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    button.disabled = true; // prevents duplicate leads from double clicks
    showStatus("", true);

    try {
      const response = await fetch(window.LEAD_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: document.getElementById("ebook-form-name").value,
          email: document.getElementById("ebook-email").value,
        }),
      });
      if (!response.ok) throw new Error("HTTP " + response.status);

      form.reset();
      showStatus("Thanks for contacting us, we will get back to you soon!", true);
    } catch (error) {
      console.error("Lead submission failed:", error);
      showStatus("Something went wrong. Please try again.", false);
    } finally {
      button.disabled = false;
    }
  });
})();
