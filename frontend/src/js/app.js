function setTheme(t) {
  document.documentElement.dataset.theme = t;
  localStorage.setItem("theme", t);
  document.getElementById("theme-btn").innerHTML = UI.icon(
    t === "dark" ? "sun" : "moon",
  );
}

function updateBalanceChip() {
  const el = document.getElementById("top-bal");
  el.textContent = Budget.isSet() ? UI.money(Budget.balance()) : "Not set";
  el.parentElement.classList.toggle("unset", !Budget.isSet());
}
window.addEventListener("budget:change", updateBalanceChip);
updateBalanceChip();

buildNav();
document.getElementById("today").textContent = new Date().toLocaleDateString(
  "en",
  { weekday: "long", day: "numeric", month: "long", year: "numeric" },
);
setTheme(localStorage.getItem("theme") || "light");
document
  .getElementById("theme-btn")
  .addEventListener("click", () =>
    setTheme(
      document.documentElement.dataset.theme === "dark" ? "light" : "dark",
    ),
  );

const statusBox = document.getElementById("status-box");
apiGet("/health")
  .then((d) => {
    document.getElementById("status").textContent = "online";
    statusBox.classList.add("online");
  })
  .catch(() => {
    document.getElementById("status").textContent = "offline (demo data)";
    statusBox.classList.add("offline");
  });

Budget.hydrate().finally(() => { updateBalanceChip(); renderRoute(); });

// ---- Colour palettes: Ctrl+T (or Alt+T / the palette button) opens the theme menu ----
const PALETTES = [
  {
    id: "cool",
    name: "Cool and Collected",
    note: "Teal, deep teal and rust",
    c: ["#003135", "#024950", "#964734", "#0FA4AF", "#AFDDE5"],
  },
  {
    id: "citrus",
    name: "Striking Citrus",
    note: "Forest green and lime",
    c: ["#1F2605", "#1F6521", "#53900F", "#A4A71E", "#D6CE15"],
  },
  {
    id: "clean",
    name: "Clean and Energetic",
    note: "Sky blue and violet",
    c: ["#5680E9", "#84CEEB", "#5AB9EA", "#C1C8E4", "#8860D0"],
  },
  {
    id: "haus",
    name: "Texturized and Dynamic",
    note: "Slate, teal and rose",
    c: ["#2F4454", "#2E151B", "#DA7B93", "#376E6F", "#1C3334"],
  },
  {
    id: "wisteria",
    name: "Wisteria Bloom",
    note: "The original lavender look",
    c: ["#1c1740", "#5b2a9e", "#ED80E9", "#9400D3", "#D3D3FF"],
  },
];
function setPalette(id) {
  if (!PALETTES.some((p) => p.id === id)) id = "cool";
  document.documentElement.dataset.palette = id;
  localStorage.setItem("palette", id);
  document
    .querySelectorAll(".pal-opt")
    .forEach((b) => b.classList.toggle("on", b.dataset.id === id));
}
function closeThemeMenu() {
  const m = document.getElementById("theme-menu");
  if (m) m.remove();
}
function openThemeMenu() {
  if (document.getElementById("theme-menu")) return closeThemeMenu();
  const cur = document.documentElement.dataset.palette;
  const m = document.createElement("div");
  m.id = "theme-menu";
  m.className = "theme-menu";
  m.innerHTML = `<div class="tm-card" role="dialog" aria-label="Choose a colour theme">
    <div class="tm-head"><h3>Colour themes</h3><span>Press 1-5 or the arrows to switch, Esc to close</span></div>
    ${PALETTES.map(
      (
        p,
        i,
      ) => `<button class="pal-opt${p.id === cur ? " on" : ""}" data-id="${p.id}">
      <kbd>${i + 1}</kbd><span class="pal-sw">${p.c.map((x) => `<i style="background:${x}"></i>`).join("")}</span>
      <span class="pal-t"><b>${p.name}</b><small>${p.note}</small></span></button>`,
    ).join("")}
    <div class="tm-head tm-sub"><h3>Sound effects</h3><span>Click one to hear it (hit, then miss)</span></div>
    ${Object.entries(PayFX.PACKS)
      .map(
        ([id, k]) =>
          `<button class="snd-opt${id === PayFX.pack ? " on" : ""}" data-snd="${id}"><span class="snd-ic">&#9835;</span><span class="pal-t"><b>${k.name}</b><small>${k.note}</small></span></button>`,
      )
      .join("")}
    <div class="tm-foot"><button class="secondary" id="tm-dark">Toggle dark mode</button><button id="tm-close">Done</button></div></div>`;
  document.body.appendChild(m);
  m.addEventListener("click", (e) => {
    const b = e.target.closest(".pal-opt"),
      sn = e.target.closest(".snd-opt");
    if (sn) {
      PayFX.setPack(sn.dataset.snd);
      PayFX.setSound(true);
      m.querySelectorAll(".snd-opt").forEach((x) =>
        x.classList.toggle("on", x === sn),
      );
      PayFX.ping("hit");
      setTimeout(() => PayFX.ping("miss"), 450);
      setTimeout(() => PayFX.ping("done"), 1500);
    } else if (b) setPalette(b.dataset.id);
    else if (e.target === m || e.target.id === "tm-close") closeThemeMenu();
    else if (e.target.id === "tm-dark")
      setTheme(
        document.documentElement.dataset.theme === "dark" ? "light" : "dark",
      );
  });
  (m.querySelector(".pal-opt.on") || m.querySelector(".pal-opt")).focus();
}
document.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.altKey) && !e.shiftKey && k === "t") {
    e.preventDefault();
    openThemeMenu();
    return;
  }
  const m = document.getElementById("theme-menu");
  if (!m) return;
  if (k === "escape") closeThemeMenu();
  else if (/^[1-5]$/.test(k)) setPalette(PALETTES[+k - 1].id);
  else if (k === "arrowdown" || k === "arrowup") {
    e.preventDefault();
    const i = PALETTES.findIndex(
      (p) => p.id === document.documentElement.dataset.palette,
    );
    setPalette(
      PALETTES[
        (i + (k === "arrowdown" ? 1 : PALETTES.length - 1)) % PALETTES.length
      ].id,
    );
  }
});
setPalette(localStorage.getItem("palette") || "cool");
document.getElementById("pal-btn").addEventListener("click", openThemeMenu);
