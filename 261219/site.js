(() => {
  const navToggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".primary-nav");
  if (navToggle && nav) {
    navToggle.addEventListener("click", () => {
      const expanded = navToggle.getAttribute("aria-expanded") === "true";
      navToggle.setAttribute("aria-expanded", String(!expanded));
      nav.classList.toggle("open", !expanded);
    });
  }

  const mapPlace = document.querySelector("#map-place");
  const mapFrame = document.querySelector("#google-map");
  if (mapPlace && mapFrame) {
    mapPlace.addEventListener("change", () => {
      mapFrame.src = `https://maps.google.com/maps?q=${encodeURIComponent(mapPlace.value)}&output=embed`;
    });
  }

  const guideDialog = document.querySelector("#guide-dialog");
  document.querySelectorAll("[data-open-guide]").forEach((button) => {
    button.addEventListener("click", () => guideDialog?.showModal());
  });
  document.querySelectorAll("[data-close-guide]").forEach((button) => {
    button.addEventListener("click", () => guideDialog?.close());
  });
  guideDialog?.addEventListener("click", (event) => {
    if (event.target === guideDialog) guideDialog.close();
  });

  const budgetRows = document.querySelector("#budget-rows");
  if (budgetRows) {
    const storageKey = "trip-261219-budget-v1";
    const fields = [...budgetRows.querySelectorAll("input"), document.querySelector("#traveler-count")];
    const format = (amount) => `NT$ ${Math.round(amount).toLocaleString("en-US")}`;
    const updateTotals = () => {
      const sum = (selector) => [...budgetRows.querySelectorAll(selector)]
        .reduce((total, input) => total + Math.max(0, Number(input.value) || 0), 0);
      const budget = sum("[data-budget]");
      const spent = sum("[data-spent]");
      const travelers = Math.max(1, Number(document.querySelector("#traveler-count").value) || 1);
      document.querySelector("#budget-total").textContent = format(budget);
      document.querySelector("#spent-total").textContent = format(spent);
      document.querySelector("#per-person-total").textContent = format(spent / travelers);
      document.querySelector("#budget-table-total").textContent = format(budget);
      document.querySelector("#spent-table-total").textContent = format(spent);
    };
    const save = () => {
      const values = Object.fromEntries(fields.map((input) => [input.dataset.budget ?? input.dataset.spent ?? "travelers", input.value]));
      localStorage.setItem(storageKey, JSON.stringify(values));
      updateTotals();
    };
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
      fields.forEach((input) => {
        const key = input.dataset.budget ?? input.dataset.spent ?? "travelers";
        if (typeof saved[key] === "string") input.value = saved[key];
      });
    } catch (error) {
      console.error("無法讀取本機預算資料。", error);
    }
    fields.forEach((input) => input.addEventListener("input", save));
    document.querySelector("#reset-budget").addEventListener("click", () => {
      localStorage.removeItem(storageKey);
      fields.forEach((input) => { input.value = input.id === "traveler-count" ? "4" : ""; });
      updateTotals();
    });
    updateTotals();
  }

  const checklist = document.querySelector("#checklist-items");
  if (checklist) {
    const storageKey = "trip-261219-checklist-v1";
    const checkboxes = [...checklist.querySelectorAll('input[type="checkbox"]')];
    const updateProgress = () => {
      const complete = checkboxes.filter((input) => input.checked).length;
      document.querySelector("#checklist-progress").textContent = `${complete} / ${checkboxes.length} 已完成`;
    };
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
      checkboxes.forEach((input) => { input.checked = saved[input.dataset.check] === true; });
    } catch (error) {
      console.error("無法讀取本機清單資料。", error);
    }
    checkboxes.forEach((input) => input.addEventListener("change", () => {
      const values = Object.fromEntries(checkboxes.map((item) => [item.dataset.check, item.checked]));
      localStorage.setItem(storageKey, JSON.stringify(values));
      updateProgress();
    }));
    document.querySelector("#reset-checklist").addEventListener("click", () => {
      localStorage.removeItem(storageKey);
      checkboxes.forEach((input) => { input.checked = false; });
      updateProgress();
    });
    updateProgress();
  }
})();
