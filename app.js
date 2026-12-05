/* Sid IA — application web (V1) */
(() => {
"use strict";
const $ = (id) => document.getElementById(id);
const CFG = window.SID_CONFIG || {};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ICON = {
  copy: '<svg class="ico" viewBox="0 0 24 24"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>',
  edit: '<svg class="ico" viewBox="0 0 24 24"><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  regen: '<svg class="ico" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/></svg>',
  up: '<svg class="ico" viewBox="0 0 24 24"><path d="M7 10v11H3V10zM7 10l4-8a3 3 0 0 1 3 3v4h6a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 18.6 21H7"/></svg>',
  down: '<svg class="ico" viewBox="0 0 24 24"><path d="M17 14V3h4v11zM17 14l-4 8a3 3 0 0 1-3-3v-4H4a2 2 0 0 1-2-2.3l1.4-8A2 2 0 0 1 5.4 3H17"/></svg>',
  more: '<svg class="ico" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>',
  stop: '<svg class="ico" viewBox="0 0 24 24" style="fill:currentColor"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>',
  send: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 19V5m0 0-6 6m6-6 6 6"/></svg>',
};
const LOGO = '<svg class="logo av" aria-hidden="true"><use href="#sidlogo"/></svg>';
const SUGG = ["Que peux-tu faire pour moi aujourd'hui ?", "Aide-moi à développer mon entreprise", "Analyse ce document", "Écris un e-mail professionnel", "Développe une petite application", "Explique-moi un concept complexe", "Prépare un business plan", "Améliore mon vocabulaire"];

let sb, user, models = [], convs = [], current = null, msgs = [], pending = [], controller = null, showArch = false, searchQ = "", searchHits = null, authMode = "login";

function toast(t) { const d = document.createElement("div"); d.className = "toast"; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
function download(name, text, type = "text/markdown") { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
async function copy(t) { try { await navigator.clipboard.writeText(t); toast("Copié"); } catch { toast("Copie impossible"); } }
const fnUrl = () => CFG.url.replace(/\/$/, "") + "/functions/v1/chat";

/* ============ AUTH ============ */
function setAuthMode(m) {
  authMode = m;
  const pw = $("password"), msg = $("authMsg");
  msg.classList.add("hidden");
  $("email").classList.toggle("hidden", m === "newpass");
  pw.classList.toggle("hidden", m === "reset");
  pw.autocomplete = m === "login" ? "current-password" : "new-password";
  $("authTitle").textContent = { login: "Bienvenue sur Sid IA", signup: "Crée ton compte Sid IA", reset: "Mot de passe oublié", newpass: "Nouveau mot de passe" }[m];
  $("authLead").textContent = { login: "Connecte-toi pour commencer.", signup: "Gratuit. Il te faut juste un e-mail.", reset: "On t'envoie un lien pour le réinitialiser.", newpass: "Choisis ton nouveau mot de passe." }[m];
  $("authBtn").textContent = { login: "Se connecter", signup: "Créer mon compte", reset: "Envoyer le lien", newpass: "Enregistrer" }[m];
  $("toggleMode").textContent = m === "login" ? "Créer un compte" : "J'ai déjà un compte";
  $("forgot").classList.toggle("hidden", m !== "login");
}
function authNotice(t, err) { const n = $("authMsg"); n.textContent = t; n.className = "notice" + (err ? " err" : ""); }
const frErr = (e) => {
  const m = (e && e.message) || "";
  if (/Invalid login/i.test(m)) return "E-mail ou mot de passe incorrect.";
  if (/not confirmed/i.test(m)) return "Confirme d'abord ton adresse e-mail (regarde ta boîte de réception).";
  if (/already registered/i.test(m)) return "Un compte existe déjà avec cet e-mail.";
  if (/rate limit/i.test(m)) return "Trop de tentatives. Réessaie dans quelques minutes.";
  if (/at least/i.test(m)) return "Mot de passe trop court (8 caractères minimum).";
  return m || "Une erreur est survenue.";
};
$("toggleMode").onclick = () => setAuthMode(authMode === "login" ? "signup" : "login");
$("forgot").onclick = () => setAuthMode("reset");
$("authForm").onsubmit = async (e) => {
  e.preventDefault();
  const email = $("email").value.trim(), password = $("password").value;
  const btn = $("authBtn"); btn.disabled = true;
  try {
    if (authMode !== "newpass" && !/^\S+@\S+\.\S+$/.test(email)) throw { message: "Adresse e-mail invalide." };
    if (authMode !== "reset" && password.length < 8) throw { message: "Mot de passe trop court (8 caractères minimum)." };
    const redirect = location.origin + location.pathname;
    if (authMode === "login") { const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error; }
    else if (authMode === "signup") {
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
      if (error) throw error;
      if (!data.session) authNotice("Compte créé ! Clique sur le lien reçu par e-mail pour l'activer, puis connecte-toi.");
    } else if (authMode === "reset") { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: redirect }); if (error) throw error; authNotice("Si un compte existe, un lien t'a été envoyé par e-mail."); }
    else { const { error } = await sb.auth.updateUser({ password }); if (error) throw error; toast("Mot de passe mis à jour"); history.replaceState(null, "", location.pathname); start(); }
  } catch (err) { authNotice(frErr(err), true); }
  btn.disabled = false;
};
function showAuth() { $("app").classList.add("hidden"); $("auth").classList.remove("hidden"); }

/* ============ APP START ============ */
async function start() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return showAuth();
  user = session.user;
  $("auth").classList.add("hidden"); $("app").classList.remove("hidden");
  const name = user.email.split("@")[0];
  $("who").textContent = user.email; $("avatar").textContent = name[0].toUpperCase();
  const h = new Date().getHours();
  $("greet").textContent = (h >= 18 || h < 5 ? "Bonsoir" : "Bonjour") + ", " + name.charAt(0).toUpperCase() + name.slice(1).split(/[._\d]/)[0];
  if (innerWidth <= 820) $("app").classList.remove("collapsed");
  await Promise.all([loadModels(), loadConvs()]);
  newChat();
}

async function token() { const { data } = await sb.auth.getSession(); return data.session?.access_token; }
async function loadModels() {
  try {
    const r = await fetch(fnUrl(), { headers: { Authorization: "Bearer " + (await token()), apikey: CFG.key } });
    models = (await r.json()).models || [];
  } catch { models = []; }
  const sel = $("modelSel");
  if (!models.length) { sel.innerHTML = '<option value="">Aucun modèle connecté</option>'; sel.disabled = true; return; }
  sel.disabled = false;
  const saved = localStorage.getItem("sid:model");
  sel.innerHTML = models.map((m) => `<option value="${esc(m.key)}" title="${esc(m.desc)}">${esc(m.label)}</option>`).join("");
  if (models.some((m) => m.key === saved)) sel.value = saved; else if (models.some((m) => m.key === "sid")) sel.value = "sid";
}
$("modelSel").onchange = (e) => { try { localStorage.setItem("sid:model", e.target.value); } catch {} };

/* ============ HISTORIQUE ============ */
async function loadConvs() {
  const { data, error } = await sb.from("conversations").select("id,title,pinned,archived,updated_at").order("updated_at", { ascending: false }).limit(500);
  if (error) { toast("Impossible de charger l'historique"); return; }
  convs = data || []; renderHistory();
}
function bucket(d) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const day = 864e5, x = new Date(d).getTime();
  if (x >= t) return "Aujourd'hui"; if (x >= t - day) return "Hier";
  if (x >= t - 7 * day) return "7 derniers jours"; if (x >= t - 30 * day) return "30 derniers jours";
  return "Plus anciennes";
}
function renderHistory() {
  const q = searchQ.toLowerCase();
  let list = convs.filter((c) => c.archived === showArch);
  if (q) list = list.filter((c) => c.title.toLowerCase().includes(q) || (searchHits && searchHits.has(c.id)));
  const groups = {};
  for (const c of list) { const g = c.pinned && !showArch ? "Favoris" : bucket(c.updated_at); (groups[g] ||= []).push(c); }
  const order = ["Favoris", "Aujourd'hui", "Hier", "7 derniers jours", "30 derniers jours", "Plus anciennes"];
  const html = order.filter((g) => groups[g]).map((g) => `<div class="grp">${g}</div>` + groups[g].map((c) =>
    `<div class="conv ${c.id === current ? "on" : ""}" data-id="${esc(c.id)}"><button class="open">${esc(c.title)}</button><button class="iconbtn more" aria-label="Options">${ICON.more}</button></div>`).join("")).join("");
  $("history").innerHTML = html || `<div class="grp" style="font-weight:400">${q ? "Aucun résultat." : showArch ? "Aucune conversation archivée." : "Tes conversations apparaîtront ici."}</div>`;
  $("archLabel").textContent = showArch ? "Retour aux conversations" : "Archives";
}
$("history").onclick = (e) => {
  const row = e.target.closest(".conv"); if (!row) return;
  const id = row.dataset.id;
  if (e.target.closest(".more")) return convMenu(id, e.target.closest(".more"));
  openConv(id);
};
function closeMenu() { document.querySelector(".menu")?.remove(); }
document.addEventListener("click", (e) => { if (!e.target.closest(".menu") && !e.target.closest(".more")) closeMenu(); });
function convMenu(id, anchor) {
  closeMenu();
  const c = convs.find((x) => x.id === id); if (!c) return;
  const m = document.createElement("div"); m.className = "menu";
  m.innerHTML = `<button data-a="rename">${ICON.edit}Renommer</button><button data-a="pin">★ ${c.pinned ? "Retirer des favoris" : "Ajouter aux favoris"}</button><button data-a="arch">▣ ${c.archived ? "Désarchiver" : "Archiver"}</button><button data-a="del" class="danger">✕ Supprimer</button>`;
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect();
  m.style.top = Math.min(r.bottom + 4, innerHeight - m.offsetHeight - 8) + "px"; m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + "px";
  m.onclick = async (e) => {
    const a = e.target.closest("button")?.dataset.a; if (!a) return; closeMenu();
    if (a === "rename") { const t = await ask("Renommer la conversation", c.title); if (t) { await sb.from("conversations").update({ title: t.slice(0, 120) }).eq("id", id); c.title = t.slice(0, 120); if (id === current) $("convTitle").textContent = c.title; } }
    if (a === "pin") { c.pinned = !c.pinned; await sb.from("conversations").update({ pinned: c.pinned }).eq("id", id); }
    if (a === "arch") { c.archived = !c.archived; await sb.from("conversations").update({ archived: c.archived }).eq("id", id); if (id === current && c.archived) newChat(); }
    if (a === "del") { if (await confirmBox("Supprimer cette conversation ?", "Elle sera définitivement effacée.")) { await sb.from("conversations").delete().eq("id", id); convs = convs.filter((x) => x.id !== id); if (id === current) newChat(); } }
    renderHistory();
  };
}
$("searchBtn").onclick = () => { $("searchBox").classList.toggle("on"); if ($("searchBox").classList.contains("on")) $("search").focus(); else { searchQ = ""; $("search").value = ""; searchHits = null; renderHistory(); } };
let sTimer;
$("search").oninput = (e) => {
  searchQ = e.target.value.trim(); renderHistory(); clearTimeout(sTimer);
  if (searchQ.length < 3) { searchHits = null; return; }
  sTimer = setTimeout(async () => {
    const { data } = await sb.from("messages").select("conversation_id").ilike("content", "%" + searchQ.replace(/[%_\\]/g, (c) => "\\" + c) + "%").limit(200);
    searchHits = new Set((data || []).map((r) => r.conversation_id)); renderHistory();
  }, 300);
};
$("archBtn").onclick = () => { showArch = !showArch; renderHistory(); };

/* ============ MODALES ============ */
function modal(html) {
  const w = document.createElement("div"); w.className = "modal"; w.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(w); w.addEventListener("click", (e) => { if (e.target === w) w.remove(); });
  return w;
}
function ask(title, value = "") {
  return new Promise((res) => {
    const w = modal(`<h2>${esc(title)}</h2><input class="field" id="askIn" style="margin:14px 0"><div class="row" style="justify-content:flex-end"><button class="btn" data-x>Annuler</button><button class="btn pri" data-ok>Valider</button></div>`);
    const i = w.querySelector("#askIn"); i.value = value; i.focus(); i.select();
    const done = (v) => { w.remove(); res(v); };
    w.querySelector("[data-x]").onclick = () => done(null); w.querySelector("[data-ok]").onclick = () => done(i.value.trim());
    i.onkeydown = (e) => { if (e.key === "Enter") done(i.value.trim()); if (e.key === "Escape") done(null); };
  });
}
function confirmBox(title, text) {
  return new Promise((res) => {
    const w = modal(`<h2>${esc(title)}</h2><p style="color:var(--mut)">${esc(text)}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-x>Annuler</button><button class="btn pri" data-ok style="background:var(--danger);border-color:var(--danger)">Confirmer</button></div>`);
    w.querySelector("[data-x]").onclick = () => { w.remove(); res(false); }; w.querySelector("[data-ok]").onclick = () => { w.remove(); res(true); };
  });
}

/* ============ MARKDOWN ============ */
marked.setOptions({ gfm: true, breaks: false });
function renderMD(el, text) {
  const math = [];
  const t = text.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?!\s)([^$\n]+?)\$(?!\d)/g, (m) => { math.push(m); return `@@MATH${math.length - 1}@@`; });
  let html = DOMPurify.sanitize(marked.parse(t));
  html = html.replace(/@@MATH(\d+)@@/g, (_, i) => esc(math[+i]));
  el.innerHTML = html;
  if (math.length && window.renderMathInElement) {
    try { renderMathInElement(el, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "\\[", right: "\\]", display: true }, { left: "\\(", right: "\\)", display: false }, { left: "$", right: "$", display: false }], throwOnError: false }); } catch {}
  }
  el.querySelectorAll("a").forEach((a) => { a.target = "_blank"; a.rel = "noopener noreferrer"; });
}
function finishCode(el) {
  el.querySelectorAll("pre code").forEach((c) => {
    try { if (window.hljs) hljs.highlightElement(c); } catch {}
    const b = document.createElement("button"); b.className = "cp"; b.textContent = "Copier"; b.onclick = () => copy(c.textContent);
    c.parentElement.appendChild(b);
  });
}

/* ============ CONVERSATION ============ */
function newChat() {
  stopStream(); current = null; msgs = []; pending = []; renderPending();
  $("convTitle").textContent = ""; $("home").classList.remove("hidden"); $("thread").classList.add("hidden");
  $("homeComposerSlot").appendChild($("composer"));
  $("sugg").innerHTML = SUGG.map((s) => `<button>${esc(s)}</button>`).join("");
  $("input").value = ""; autosize(); renderHistory(); closeSide(); $("input").focus();
}
$("sugg").onclick = (e) => { const b = e.target.closest("button"); if (b) { $("input").value = b.textContent; autosize(); $("input").focus(); updateSend(); } };
$("newChat").onclick = newChat;

async function openConv(id) {
  stopStream();
  const { data, error } = await sb.from("messages").select("id,role,content,model,rating,attachments,created_at").eq("conversation_id", id).order("created_at");
  if (error) return toast("Impossible d'ouvrir la conversation");
  current = id; msgs = data || [];
  $("convTitle").textContent = convs.find((c) => c.id === id)?.title || "";
  showThread(); renderThread(); renderHistory(); closeSide();
  requestAnimationFrame(() => { $("scroller").scrollTop = $("scroller").scrollHeight; });
}
function showThread() { $("home").classList.add("hidden"); $("thread").classList.remove("hidden"); $("bottomSlot").appendChild($("composer")); }

function msgEl(m, i) {
  const d = document.createElement("div");
  d.className = "m " + (m.role === "user" ? "user" : "ai"); d.dataset.i = i;
  if (m.role === "user") {
    const atts = (m.attachments || []).map((a) => `<span class="chip">📎 ${esc(a.name)}</span>`).join("");
    d.innerHTML = `<div style="display:flex;flex-direction:column;align-items:flex-end;max-width:100%">${atts ? `<div class="atts">${atts}</div>` : ""}<div class="body"></div><div class="acts"><button class="iconbtn" data-a="copy" title="Copier" aria-label="Copier">${ICON.copy}</button><button class="iconbtn" data-a="edit" title="Modifier" aria-label="Modifier">${ICON.edit}</button></div></div>`;
    d.querySelector(".body").textContent = m.content;
  } else {
    const last = i === msgs.length - 1;
    d.innerHTML = `${LOGO}<div class="wrap"><div class="md"></div><div class="acts"><button class="iconbtn" data-a="copy" title="Copier" aria-label="Copier">${ICON.copy}</button>${last ? `<button class="iconbtn" data-a="regen" title="Régénérer" aria-label="Régénérer">${ICON.regen}</button>` : ""}<button class="iconbtn ${m.rating === 1 ? "on" : ""}" data-a="up" title="Bonne réponse" aria-label="Bonne réponse">${ICON.up}</button><button class="iconbtn ${m.rating === -1 ? "on" : ""}" data-a="down" title="Mauvaise réponse" aria-label="Mauvaise réponse">${ICON.down}</button>${m.model ? `<span style="font-size:12px;align-self:center;margin-left:6px">${esc(m.model)}</span>` : ""}</div></div>`;
    const md = d.querySelector(".md"); renderMD(md, m.content); finishCode(md);
  }
  return d;
}
function renderThread() { const t = $("thread"); t.innerHTML = ""; msgs.forEach((m, i) => t.appendChild(msgEl(m, i))); }

$("thread").onclick = async (e) => {
  const b = e.target.closest("[data-a]"); if (!b || controller) return;
  const i = +b.closest(".m").dataset.i, m = msgs[i];
  const a = b.dataset.a;
  if (a === "copy") return copy(m.content);
  if (a === "up" || a === "down") {
    const v = a === "up" ? 1 : -1; m.rating = m.rating === v ? null : v;
    if (m.id) await sb.from("messages").update({ rating: m.rating }).eq("id", m.id);
    renderThread(); return;
  }
  if (a === "regen") {
    if (m.id) await sb.from("messages").delete().eq("id", m.id);
    msgs.pop(); renderThread(); return runAssistant();
  }
  if (a === "edit") {
    const body = b.closest(".m").querySelector(".body");
    const wrap = document.createElement("div"); wrap.className = "editbox"; wrap.style.width = "100%";
    wrap.innerHTML = `<textarea></textarea><div class="row" style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px"><button class="btn" data-x>Annuler</button><button class="btn pri" data-ok>Envoyer</button></div>`;
    wrap.querySelector("textarea").value = m.content;
    const host = b.closest(".m"); host.innerHTML = ""; host.appendChild(wrap); wrap.querySelector("textarea").focus();
    wrap.querySelector("[data-x]").onclick = renderThread;
    wrap.querySelector("[data-ok]").onclick = async () => {
      const t = wrap.querySelector("textarea").value.trim(); if (!t) return;
      const ids = msgs.slice(i).map((x) => x.id).filter(Boolean);
      if (ids.length) await sb.from("messages").delete().in("id", ids);
      const keepAtts = m._atts || [];
      msgs = msgs.slice(0, i); renderThread();
      await sendMessage(t, keepAtts);
    };
  }
};

/* ============ ENVOI ============ */
function autosize() { const i = $("input"); i.style.height = "auto"; i.style.height = Math.min(i.scrollHeight, 220) + "px"; }
function updateSend() { const s = $("send"); if (controller) return; s.disabled = !($("input").value.trim() || pending.length) || !$("modelSel").value; }
$("input").oninput = () => { autosize(); updateSend(); };
$("input").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !matchMedia("(pointer:coarse)").matches) { e.preventDefault(); if (!$("send").disabled) $("send").click(); } };
$("send").onclick = () => {
  if (controller) return stopStream();
  const t = $("input").value.trim(); if (!t && !pending.length) return;
  const atts = pending; pending = []; renderPending();
  $("input").value = ""; autosize();
  sendMessage(t, atts);
};
function setStreaming(on) {
  const s = $("send"); s.classList.toggle("stop", on); s.innerHTML = on ? ICON.stop : ICON.send;
  s.title = on ? "Arrêter" : "Envoyer"; s.setAttribute("aria-label", s.title); s.disabled = false; if (!on) updateSend();
}
function stopStream() { if (controller) { controller.abort(); controller = null; } }

async function sendMessage(text, atts) {
  const texts = atts.filter((a) => a.kind === "text"), bin = atts.filter((a) => a.kind !== "text");
  let content = text;
  for (const f of texts) content += `\n\n--- Fichier joint : ${f.name} ---\n\`\`\`\n${f.text}\n\`\`\``;
  if (!current) {
    const title = (text || atts[0]?.name || "Nouvelle conversation").replace(/\s+/g, " ").slice(0, 60);
    const { data, error } = await sb.from("conversations").insert({ title, model: $("modelSel").value }).select().single();
    if (error) return toast("Impossible de créer la conversation");
    current = data.id; convs.unshift(data); $("convTitle").textContent = title;
  }
  showThread();
  const meta = atts.map((a) => ({ name: a.name, kind: a.kind }));
  const { data: um, error: uerr } = await sb.from("messages").insert({ conversation_id: current, role: "user", content, attachments: meta }).select("id,role,content,attachments,created_at").single();
  if (uerr) return toast("Message non enregistré");
  um._atts = atts; um._bin = bin; msgs.push(um); renderThread(); renderHistory();
  await runAssistant();
}

async function runAssistant() {
  const modelKey = $("modelSel").value, label = models.find((m) => m.key === modelKey)?.label || "";
  const ai = { role: "assistant", content: "", model: label };
  msgs.push(ai);
  const el = msgEl(ai, msgs.length - 1); $("thread").appendChild(el);
  const md = el.querySelector(".md"); md.classList.add("cursor"); el.querySelector(".acts").style.visibility = "hidden";
  const sc = $("scroller"); const stick = () => { if (sc.scrollHeight - sc.scrollTop - sc.clientHeight < 160) sc.scrollTop = sc.scrollHeight; };
  sc.scrollTop = sc.scrollHeight;
  const history = msgs.slice(0, -1).map((m) => ({ role: m.role, content: m.content, ...(m._bin && m._bin.length ? { attachments: m._bin.map((a) => ({ kind: a.kind, media_type: a.media_type, data: a.data, name: a.name })) } : {}) }));
  controller = new AbortController(); setStreaming(true);
  let failed = false, raf = 0;
  try {
    const r = await fetch(fnUrl(), { method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json", Authorization: "Bearer " + (await token()), apikey: CFG.key }, body: JSON.stringify({ model: modelKey, messages: history }) });
    if (!r.ok) { let m = "Erreur " + r.status; try { m = (await r.json()).error || m; } catch {} throw new Error(m); }
    const reader = r.body.getReader(), dec = new TextDecoder();
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      ai.content += dec.decode(value, { stream: true });
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; renderMD(md, ai.content); stick(); });
    }
  } catch (e) {
    if (e.name !== "AbortError") { failed = true; md.classList.remove("cursor"); md.innerHTML = `<p class="err">⚠️ ${esc(e.message || "Connexion interrompue.")}</p>`; }
  }
  cancelAnimationFrame(raf); controller = null; setStreaming(false);
  if (failed) {
    msgs.pop(); const acts = el.querySelector(".acts"); acts.style.visibility = "visible";
    acts.innerHTML = `<button class="btn" data-retry style="min-height:34px;font-size:14px">${ICON.regen} Réessayer</button>`;
    acts.querySelector("[data-retry]").onclick = (ev) => { ev.stopPropagation(); el.remove(); runAssistant(); };
    return;
  }
  if (!ai.content.trim()) ai.content = "_(réponse interrompue)_";
  const { data } = await sb.from("messages").insert({ conversation_id: current, role: "assistant", content: ai.content, model: label }).select("id").single();
  if (data) ai.id = data.id;
  const now = new Date().toISOString();
  await sb.from("conversations").update({ updated_at: now, model: modelKey }).eq("id", current);
  const c = convs.find((x) => x.id === current); if (c) { c.updated_at = now; convs.sort((a, b) => b.updated_at.localeCompare(a.updated_at)); }
  renderThread(); renderHistory(); stick();
}

/* ============ PIÈCES JOINTES ============ */
$("attach").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  for (const f of e.target.files) {
    try {
      if (f.type.startsWith("image/")) { if (f.size > 5e6) { toast(f.name + " : image trop lourde (5 Mo max)"); continue; } pending.push({ kind: "image", name: f.name, media_type: f.type, data: await b64(f) }); }
      else if (f.type === "application/pdf") { if (f.size > 15e6) { toast(f.name + " : PDF trop lourd (15 Mo max)"); continue; } pending.push({ kind: "pdf", name: f.name, media_type: f.type, data: await b64(f) }); }
      else { const t = await f.text(); if (t.length > 200000) { toast(f.name + " : fichier trop long"); continue; } pending.push({ kind: "text", name: f.name, text: t }); }
    } catch { toast("Lecture impossible : " + f.name); }
  }
  e.target.value = ""; renderPending(); updateSend();
};
function b64(f) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(f); }); }
function renderPending() {
  $("pending").innerHTML = pending.map((a, i) => `<span class="chip">${a.kind === "image" ? "🖼" : a.kind === "pdf" ? "📄" : "📝"} ${esc(a.name)}<button data-rm="${i}" aria-label="Retirer">×</button></span>`).join("");
}
$("pending").onclick = (e) => { const b = e.target.closest("[data-rm]"); if (b) { pending.splice(+b.dataset.rm, 1); renderPending(); updateSend(); } };
// Glisser-déposer
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => { e.preventDefault(); if (e.dataTransfer.files.length && !$("app").classList.contains("hidden")) { const dt = new DataTransfer(); [...e.dataTransfer.files].forEach((f) => dt.items.add(f)); $("file").files = dt.files; $("file").dispatchEvent(new Event("change")); } });

/* ============ MICRO ============ */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SR) {
  $("mic").classList.remove("hidden");
  let rec = null, base = "";
  $("mic").onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = "fr-FR"; rec.interimResults = true; rec.continuous = true;
    base = $("input").value ? $("input").value + " " : "";
    rec.onresult = (ev) => { let fin = "", tmp = ""; for (const r of ev.results) (r.isFinal ? (fin += r[0].transcript) : (tmp += r[0].transcript)); $("input").value = base + fin + tmp; autosize(); updateSend(); };
    rec.onend = () => { rec = null; $("mic").classList.remove("on"); };
    rec.onerror = (ev) => { if (ev.error === "not-allowed") toast("Autorise le micro dans ton navigateur"); };
    $("mic").classList.add("on"); rec.start();
  };
}

/* ============ EXPORT ============ */
$("exportBtn").onclick = () => {
  if (!msgs.length) return toast("Rien à exporter pour l'instant");
  const title = $("convTitle").textContent || "Conversation";
  const md = `# ${title}\n\n` + msgs.map((m) => `### ${m.role === "user" ? "Toi" : "Sid IA" + (m.model ? " (" + m.model + ")" : "")}\n\n${m.content}`).join("\n\n---\n\n");
  download(title.replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 60) + ".md", md);
};

/* ============ SIDEBAR ============ */
function closeSide() { $("app").classList.remove("open"); }
$("openSide").onclick = () => { if (innerWidth <= 820) $("app").classList.add("open"); else $("app").classList.toggle("collapsed"); };
$("collapse").onclick = () => { if (innerWidth <= 820) closeSide(); else $("app").classList.add("collapsed"); };
$("scrim").onclick = closeSide;

/* ============ PARAMÈTRES ============ */
$("profileBtn").onclick = async () => {
  const [{ data: mem }, { data: use }] = await Promise.all([
    sb.from("memories").select("id,content").order("created_at"),
    sb.from("usage").select("count").eq("day", new Date().toISOString().slice(0, 10)).maybeSingle(),
  ]);
  const theme = localStorage.getItem("sid:theme") || "system";
  const w = modal(`<h2>Paramètres</h2><p style="color:var(--mut);margin:0">${esc(user.email)}</p>
  <h3>Apparence</h3><div class="row" id="themeRow">${[["light", "Clair"], ["dark", "Sombre"], ["system", "Système"]].map(([k, l]) => `<button class="btn ${theme === k ? "pri" : ""}" data-t="${k}">${l}</button>`).join("")}</div>
  <h3>Mémoire</h3><p style="color:var(--mut);margin:0 0 8px;font-size:14px">Ce que Sid retient sur toi, dans toutes les conversations. Tu gardes le contrôle : ajoute ou supprime à tout moment.</p>
  <div id="memList">${(mem || []).map((x) => `<div class="memitem"><span></span><button class="iconbtn" data-del="${esc(x.id)}" aria-label="Supprimer">✕</button></div>`).join("") || '<p style="color:var(--mut);font-size:14px">Aucun souvenir pour l\'instant.</p>'}</div>
  <div class="row" style="margin-top:8px"><input class="field" id="memIn" maxlength="500" placeholder="Ex. : Je suis étudiant en ingénierie" style="flex:1"><button class="btn pri" id="memAdd">Ajouter</button></div>
  <h3>Utilisation</h3><p style="margin:0;font-size:14px">Messages aujourd'hui : <b>${use?.count ?? 0}</b> (offre gratuite)</p>
  <p style="margin:6px 0 0;font-size:13px;color:var(--mut)">Sid IA s'appuie sur des modèles d'Anthropic et d'OpenAI pour générer ses réponses.</p>
  <h3>Mes données</h3><div class="row"><button class="btn" id="expAll">Exporter toutes mes données</button><button class="btn" id="delAll" style="color:var(--danger)">Supprimer toutes mes conversations</button></div>
  <h3>Compte</h3><div class="row"><button class="btn" id="logout">Se déconnecter</button><button class="btn" data-close>Fermer</button></div>`);
  (mem || []).forEach((x, i) => { w.querySelectorAll(".memitem span")[i].textContent = x.content; });
  w.querySelector("[data-close]").onclick = () => w.remove();
  w.querySelector("#themeRow").onclick = (e) => { const t = e.target.closest("[data-t]")?.dataset.t; if (!t) return; try { localStorage.setItem("sid:theme", t === "system" ? "" : t); } catch {} applyTheme(t); w.querySelectorAll("#themeRow .btn").forEach((b) => b.classList.toggle("pri", b.dataset.t === t)); };
  w.querySelector("#memAdd").onclick = async () => { const v = w.querySelector("#memIn").value.trim(); if (!v) return; await sb.from("memories").insert({ content: v }); w.remove(); $("profileBtn").click(); };
  w.querySelector("#memList").onclick = async (e) => { const id = e.target.closest("[data-del]")?.dataset.del; if (id) { await sb.from("memories").delete().eq("id", id); e.target.closest(".memitem").remove(); } };
  w.querySelector("#expAll").onclick = async () => {
    const [{ data: c }, { data: m }, { data: me }] = await Promise.all([sb.from("conversations").select("*"), sb.from("messages").select("*"), sb.from("memories").select("*")]);
    download("sid-ia-mes-donnees.json", JSON.stringify({ exporte_le: new Date().toISOString(), conversations: c, messages: m, memoire: me }, null, 2), "application/json");
  };
  w.querySelector("#delAll").onclick = async () => { if (await confirmBox("Tout supprimer ?", "Toutes tes conversations seront effacées définitivement.")) { await sb.from("conversations").delete().eq("user_id", user.id); convs = []; w.remove(); newChat(); toast("Conversations supprimées"); } };
  w.querySelector("#logout").onclick = async () => { await sb.auth.signOut(); w.remove(); };
};
function applyTheme(t) {
  const v = t === "system" || !t ? (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light") : t;
  document.documentElement.dataset.theme = v;
  $("hlcss").href = `https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github${v === "dark" ? "-dark" : ""}.min.css`;
}

/* ============ BOOT ============ */
applyTheme(localStorage.getItem("sid:theme") || "system");
setAuthMode("login");
if (!CFG.url || !CFG.key || !window.supabase) {
  showAuth(); authNotice("Sid IA n'est pas encore configurée (connexion au serveur manquante).", true); $("authBtn").disabled = true; return;
}
sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, detectSessionInUrl: true } });
sb.auth.onAuthStateChange((ev, session) => {
  if (ev === "PASSWORD_RECOVERY") { showAuth(); setAuthMode("newpass"); return; }
  if (ev === "SIGNED_IN" && (!user || user.id !== session?.user?.id)) setTimeout(start, 0);
  if (ev === "SIGNED_OUT") { user = null; convs = []; msgs = []; current = null; showAuth(); setAuthMode("login"); }
});
start();
})();
