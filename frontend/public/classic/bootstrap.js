// Show feedback before deferred scripts or the local database finish loading.
    if (location.hash.startsWith("#import=")) {
      const loading = document.getElementById("importProgressOverlay");
      document.getElementById("importProgressTitle").textContent = "Opening shared schedules";
      document.getElementById("importProgressMessage").textContent = "Loading the app…";
      loading.querySelector(".import-progress-note").textContent = "Shared schedules open on this device. Group shares let you choose how to add their members.";
      loading.setAttribute("aria-busy", "true");
      loading.hidden = false;
      document.documentElement.classList.add("shared-link-starting");
    }
