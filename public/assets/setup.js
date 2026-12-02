const $ = (id) => document.getElementById(id), err = $("err");
const fail = (m) => { err.textContent = m; err.hidden = false; };
document.querySelectorAll(".tg").forEach((b) => b.addEventListener("click", () => { const i = b.parentElement.querySelector("input"), on = i.type === "password"; i.type = on ? "text" : "password"; b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", on ? "Hide password" : "Show password"); }));
$("f").addEventListener("submit", async (e) => {
  e.preventDefault(); err.hidden = true;
  if ($("pw").value !== $("cp").value) return fail("The two passwords don't match.");
  const r = await fetch("/api/auth/setup", { method: "POST", headers: { "Content-Type": "application/json", "x-setup-token": $("tk").value }, body: JSON.stringify({ password: $("pw").value, secret: $("sc").value }) }).catch(() => null);
  const d = r ? await r.json().catch(() => ({})) : {};
  if (r && r.ok) location.href = "/"; else fail(d.message || "Setup failed. Try again.");
});
