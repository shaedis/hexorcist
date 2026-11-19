function setOpen(button, open) {
  const panel = document.getElementById(button.getAttribute("aria-controls"));
  button.setAttribute("aria-expanded", String(open));
  panel.hidden = !open;
}

document.querySelectorAll("button.toggle").forEach((button) => {
  button.addEventListener("click", () => {
    setOpen(button, button.getAttribute("aria-expanded") !== "true");
  });
});

const all = document.getElementById("toggle-all");
all.addEventListener("click", () => {
  const open = all.getAttribute("aria-expanded") !== "true";
  all.setAttribute("aria-expanded", String(open));
  all.textContent = open ? "Collapse all" : "Expand all";
  document.querySelectorAll("button.toggle").forEach((b) => setOpen(b, open));
});
