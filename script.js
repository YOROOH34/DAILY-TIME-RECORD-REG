(function(){
  const STORE_KEY = "ojt_dtr_store_v2";
  const OLD_RECORDS_KEY = "ojt_dtr_records_v1";
  const OLD_SETTINGS_KEY = "ojt_dtr_settings_v1";
  const THEME_KEY = "ojt_dtr_theme_v1";
  const SOUND_KEY = "ojt_dtr_sound_v1";
  const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4MB cap per attachment
  const REGULAR_CAP = 8;   // regular hours counted per day
  const OT_CAP = 2;        // extra overtime hours allowed per day

  let store = { trainees: [], activeId: null };
  let attachTargetId = null;

  // ---------- Theme (light / dark) ----------
  function applyTheme(theme){
    document.documentElement.setAttribute("data-theme", theme);
    try{ localStorage.setItem(THEME_KEY, theme); }catch(e){}
    const btn = document.getElementById("btnThemeToggle");
    if(btn){
      const isDark = theme === "dark";
      btn.classList.toggle("is-on", isDark);
      btn.setAttribute("aria-checked", isDark ? "true" : "false");
      btn.title = theme === "light" ? "Switch to dark mode" : "Switch to light mode";
    }
    const icon = document.getElementById("themeRowIcon");
    if(icon) icon.textContent = theme === "light" ? "☀️" : "🌙";
  }
  function initTheme(){
    let theme = "dark";
    try{
      const saved = localStorage.getItem(THEME_KEY);
      if(saved === "light" || saved === "dark"){
        theme = saved;
      } else if(window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches){
        theme = "light";
      }
    }catch(e){}
    applyTheme(theme);
  }
  document.getElementById("btnThemeToggle").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    applyTheme(current === "dark" ? "light" : "dark");
  });

  // ---------- Punch sounds (Web Audio API — no audio files needed) ----------
  let soundOn = true;
  let audioCtx = null;

  function getAudioCtx(){
    if(!audioCtx){
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if(!Ctx) return null;
      audioCtx = new Ctx();
    }
    if(audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  // Plays a short synthesized tone. No mp3/wav assets — the waveform is generated on the fly.
  function playTone(freq, startOffset, duration){
    const ctx = getAudioCtx();
    if(!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const t0 = ctx.currentTime + startOffset;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.22, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }
  function playTimeInSound(){
    if(!soundOn) return;
    playTone(784, 0, 0.11);    // G5
    playTone(1175, 0.09, 0.16); // D6 — rising two-note chime = "starting"
  }
  function playTimeOutSound(){
    if(!soundOn) return;
    playTone(880, 0, 0.11);    // A5
    playTone(523, 0.09, 0.18); // C5 — falling two-note chime = "ending"
  }
  function playClickSound(){
    if(!soundOn) return;
    playTone(660, 0, 0.06);
  }

  function applySound(on){
    soundOn = on;
    try{ localStorage.setItem(SOUND_KEY, on ? "on" : "off"); }catch(e){}
    const btn = document.getElementById("btnSoundToggle");
    if(btn){
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-checked", on ? "true" : "false");
      btn.title = on ? "Mute punch sound" : "Unmute punch sound";
    }
  }
  function initSound(){
    let on = true;
    try{
      const saved = localStorage.getItem(SOUND_KEY);
      if(saved === "off") on = false;
    }catch(e){}
    applySound(on);
  }
  document.getElementById("btnSoundToggle").addEventListener("click", () => {
    applySound(!soundOn);
    if(soundOn) playClickSound();
  });

  // ---------- Settings panel (gear icon) ----------
  const settingsPanel = document.getElementById("settingsPanel");
  function openSettingsPanel(){ settingsPanel.classList.add("open"); }
  function closeSettingsPanel(){ settingsPanel.classList.remove("open"); }
  document.getElementById("btnSettingsToggle").addEventListener("click", (e) => {
    e.stopPropagation();
    settingsPanel.classList.contains("open") ? closeSettingsPanel() : openSettingsPanel();
  });
  document.getElementById("closeSettingsPanel").addEventListener("click", closeSettingsPanel);
  document.addEventListener("click", (e) => {
    if(!settingsPanel.classList.contains("open")) return;
    if(settingsPanel.contains(e.target) || e.target.closest("#btnSettingsToggle")) return;
    closeSettingsPanel();
  });
  document.addEventListener("keydown", (e) => {
    if(e.key === "Escape") closeSettingsPanel();
  });

  // ---------- Nav drawer (hamburger — navigation + quick trainee switch) ----------
  const navDrawer = document.getElementById("navDrawer");
  const navOverlay = document.getElementById("navOverlay");
  function openNavDrawer(){
    navDrawer.classList.add("open");
    navOverlay.classList.add("open");
    navDrawer.setAttribute("aria-hidden", "false");
  }
  function closeNavDrawer(){
    navDrawer.classList.remove("open");
    navOverlay.classList.remove("open");
    navDrawer.setAttribute("aria-hidden", "true");
  }
  document.getElementById("btnNavToggle").addEventListener("click", openNavDrawer);
  document.getElementById("closeNavDrawer").addEventListener("click", closeNavDrawer);
  navOverlay.addEventListener("click", closeNavDrawer);
  document.addEventListener("keydown", (e) => {
    if(e.key === "Escape") closeNavDrawer();
  });

  document.querySelectorAll(".nav-link[data-scroll]").forEach(btn => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.getAttribute("data-scroll"));
      closeNavDrawer();
      if(target){
        setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "start" }), 180);
      }
    });
  });

  document.getElementById("navAddTrainee").addEventListener("click", () => {
    closeNavDrawer();
    document.getElementById("btnAddTrainee").click();
  });

  document.getElementById("navTraineeList").addEventListener("click", (e) => {
    const printBtn = e.target.closest("[data-print-trainee]");
    const selectBtn = e.target.closest("[data-trainee]");

    if(printBtn){
      const id = printBtn.getAttribute("data-print-trainee");
      store.activeId = id;
      saveState();
      renderAll();
      closeNavDrawer();
      setTimeout(() => {
        renderPrintHeader();
        preparePrintFilter();
        window.print();
      }, 220);
      return;
    }

    if(selectBtn){
      store.activeId = selectBtn.getAttribute("data-trainee");
      saveState();
      renderAll();
      closeNavDrawer();
    }
  });

  function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }

  function defaultTrainee(name){
    return { id: uid(), name: name || "Trainee 1", supervisor: "", targetHours: 486, records: [] };
  }

  // ---------- Persistence (localStorage) ----------
  function loadState(){
    try{
      const raw = localStorage.getItem(STORE_KEY);
      if(raw){
        const parsed = JSON.parse(raw);
        if(parsed && Array.isArray(parsed.trainees) && parsed.trainees.length){
          store = parsed;
          if(!store.activeId || !store.trainees.find(t=>t.id===store.activeId)){
            store.activeId = store.trainees[0].id;
          }
          return;
        }
      }
    }catch(e){}

    // Nothing usable in the new store — try migrating old single-trainee data
    let oldRecords = [];
    let oldSettings = null;
    try{
      const r = localStorage.getItem(OLD_RECORDS_KEY);
      if(r) oldRecords = JSON.parse(r);
      const s = localStorage.getItem(OLD_SETTINGS_KEY);
      if(s) oldSettings = JSON.parse(s);
    }catch(e){}

    const t = defaultTrainee(oldSettings && oldSettings.name ? oldSettings.name : "Trainee 1");
    if(oldSettings){
      t.supervisor = oldSettings.supervisor || "";
      t.targetHours = Number(oldSettings.targetHours) || 486;
    }
    t.records = Array.isArray(oldRecords) ? oldRecords : [];
    store = { trainees:[t], activeId: t.id };
    saveState();
  }

  function saveState(){
    try{
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    }catch(e){
      alert("Hindi ma-save — puno na ang browser storage. Mag-alis ng mga attachment o entries para makagawa ng space.");
    }
  }

  function activeTrainee(){
    return store.trainees.find(t => t.id === store.activeId) || store.trainees[0];
  }

  // ---------- Helpers ----------
  function todayStr(){
    const d = new Date();
    return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  }
  function nowTimeStr(){
    const d = new Date();
    return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");
  }
  function fmtTime12(hhmm){
    if(!hhmm) return "—";
    const [h,m] = hhmm.split(":").map(Number);
    const period = h>=12 ? "PM":"AM";
    const h12 = ((h+11)%12)+1;
    return h12+":"+String(m).padStart(2,"0")+" "+period;
  }
  function fmtDateLong(dstr){
    const [y,m,d] = dstr.split("-").map(Number);
    const dt = new Date(y, m-1, d);
    return dt.toLocaleDateString(undefined, { weekday:'short', month:'short', day:'numeric', year:'numeric' });
  }
  function hoursBetween(dateStr, inT, outT){
    if(!inT || !outT) return 0;
    const [ih,im] = inT.split(":").map(Number);
    const [oh,om] = outT.split(":").map(Number);
    let start = ih*60+im, end = oh*60+om;
    if(end < start) end += 24*60; // crossed midnight
    return Math.max(0, (end-start)/60);
  }
  // Regular hours capped at 8/day, overtime capped at an extra 2 hours.
  // Anything actually worked beyond 10 hours total is not counted.
  function computeHours(dateStr, inT, outT){
    const raw = hoursBetween(dateStr, inT, outT);
    const regular = Math.min(raw, REGULAR_CAP);
    const ot = Math.min(Math.max(raw - REGULAR_CAP, 0), OT_CAP);
    const rendered = regular + ot;
    return { raw, regular, ot, rendered };
  }
  function escapeHtml(str){
    return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function readFileAsDataUrl(file){
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ name: file.name, type: file.type, dataUrl: reader.result });
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // ---------- Live clock ----------
  function tickClock(){
    const d = new Date();
    document.getElementById("liveTime").textContent =
      String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")+":"+String(d.getSeconds()).padStart(2,"0");
    document.getElementById("liveDate").textContent =
      d.toLocaleDateString(undefined, { weekday:'long', month:'long', day:'numeric', year:'numeric' });
  }
  tickClock();
  setInterval(tickClock, 1000);

  // ---------- Rendering ----------
  function findOpenToday(){
    const t = todayStr();
    const trainee = activeTrainee();
    return trainee.records.find(r => r.date === t && r.timeIn && !r.timeOut);
  }

  function renderTraineeSelect(){
    const sel = document.getElementById("traineeSelect");
    sel.innerHTML = "";
    store.trainees.forEach(t => {
      const opt = document.createElement("option");
      opt.value = t.id;
      opt.textContent = t.name || "Unnamed trainee";
      if(t.id === store.activeId) opt.selected = true;
      sel.appendChild(opt);
    });
    document.getElementById("btnRemoveTrainee").disabled = store.trainees.length <= 1;
  }

  function renderNavTraineeList(){
    const list = document.getElementById("navTraineeList");
    if(!list) return;
    list.innerHTML = "";
    store.trainees.forEach(t => {
      const target = Number(t.targetHours) || 1;
      const total = t.records.reduce((sum,r) => sum + computeHours(r.date, r.timeIn, r.timeOut).rendered, 0);
      const item = document.createElement("div");
      item.className = "nav-trainee-item" + (t.id === store.activeId ? " active" : "");
      item.innerHTML = `
        <button type="button" class="nav-trainee-select" data-trainee="${t.id}">
          <span class="nav-trainee-name">${escapeHtml(t.name || "Unnamed trainee")}</span>
          <span class="nav-trainee-hours">${total.toFixed(1)} / ${target} hrs</span>
        </button>
        <button type="button" class="icon-btn" data-print-trainee="${t.id}" title="Print ${escapeHtml(t.name || "this trainee")}'s DTR">🖨</button>
      `;
      list.appendChild(item);
    });
  }

  function renderSettingsFields(){
    const t = activeTrainee();
    document.getElementById("traineeName").value = t.name || "";
    document.getElementById("supervisor").value = t.supervisor || "";
    document.getElementById("targetHours").value = t.targetHours || 486;
  }

  function renderPunchPanel(){
    const open = findOpenToday();
    const btnIn = document.getElementById("btnTimeIn");
    const btnOut = document.getElementById("btnTimeOut");
    const title = document.getElementById("punchTitle");
    const sub = document.getElementById("punchSub");
    const ring = document.getElementById("statusRing");
    const icon = document.getElementById("statusIcon");
    const trainee = activeTrainee();

    if(open){
      btnIn.disabled = true;
      btnOut.disabled = false;
      title.textContent = "Clocked in";
      sub.textContent = "Since " + fmtTime12(open.timeIn) + " today";
      ring.style.setProperty("--ring-pct","100%");
      ring.style.background = "conic-gradient(#2FD897 100%, transparent 0)";
      icon.innerHTML = "ON<br>DUTY";
      icon.style.color = "#2FD897";
    } else {
      const t = todayStr();
      const doneToday = trainee.records.find(r => r.date === t && r.timeIn && r.timeOut);
      btnIn.disabled = !!doneToday;
      btnOut.disabled = true;
      if(doneToday){
        const { rendered, ot } = computeHours(t, doneToday.timeIn, doneToday.timeOut);
        title.textContent = "Day complete";
        sub.textContent = "Logged " + rendered.toFixed(1) + " hrs today" + (ot > 0 ? " (incl. " + ot.toFixed(1) + " OT)" : "");
      } else {
        title.textContent = "Not clocked in";
        sub.textContent = "Tap Time In to start today's log.";
      }
      ring.style.background = "conic-gradient(var(--blue-500) 0%, var(--track) 0)";
      icon.innerHTML = doneToday ? "DONE<br>TODAY" : "OFF<br>DUTY";
      icon.style.color = "#5C8DFF";
    }
  }

  function renderProgress(){
    const trainee = activeTrainee();
    const target = Number(trainee.targetHours) || 1;
    const total = trainee.records.reduce((sum,r) => sum + computeHours(r.date, r.timeIn, r.timeOut).rendered, 0);
    const pct = Math.min(100, (total/target)*100);
    document.getElementById("hoursDone").textContent = total.toFixed(1);
    document.getElementById("hoursTarget").textContent = target;
    document.getElementById("barFill").style.width = pct.toFixed(1)+"%";
    document.getElementById("daysLogged").textContent = trainee.records.filter(r=>r.timeIn && r.timeOut).length;
    document.getElementById("hoursRemaining").textContent = Math.max(0, target-total).toFixed(1);
  }

  function statusPill(r){
    if(!r.timeOut) return '<span class="pill pill-open">Ongoing</span>';
    const { rendered, ot } = computeHours(r.date, r.timeIn, r.timeOut);
    if(ot > 0) return '<span class="pill pill-ot">Full day + OT</span>';
    if(rendered >= REGULAR_CAP) return '<span class="pill pill-full">Full day</span>';
    return '<span class="pill pill-under">Undertime</span>';
  }

  function findRecordOwner(recordId){
    for(const t of store.trainees){
      const r = t.records.find(x => x.id === recordId);
      if(r) return { trainee: t, record: r };
    }
    return null;
  }

  function renderTable(){
    const body = document.getElementById("logBody");
    const empty = document.getElementById("emptyState");
    body.innerHTML = "";

    const totalRecords = store.trainees.reduce((n,t) => n + t.records.length, 0);

    if(totalRecords === 0){
      empty.style.display = "block";
    } else {
      empty.style.display = "none";
      store.trainees.forEach(trainee => {
        if(trainee.records.length === 0) return;
        const sorted = [...trainee.records].sort((a,b) => b.date.localeCompare(a.date) || (a.timeIn||"").localeCompare(b.timeIn||""));
        const traineeTotal = trainee.records.reduce((sum,r) => sum + computeHours(r.date, r.timeIn, r.timeOut).rendered, 0);

        const headerRow = document.createElement("tr");
        headerRow.className = "group-header-row";
        headerRow.setAttribute("data-trainee-id", trainee.id);
        headerRow.innerHTML = `<td colspan="8"><div class="group-header">${escapeHtml(trainee.name || "Unnamed trainee")} <span class="group-meta">${sorted.length} ${sorted.length===1?"entry":"entries"} · ${traineeTotal.toFixed(1)} hrs total</span></div></td>`;
        body.appendChild(headerRow);

        sorted.forEach(r => {
          const tr = document.createElement("tr");
          tr.setAttribute("data-trainee-id", trainee.id);
          const { ot, rendered } = computeHours(r.date, r.timeIn, r.timeOut);
          // Always show the total rendered time for the day first, with OT noted alongside.
          const hoursCell = r.timeOut
            ? rendered.toFixed(1) + " hrs" + (ot > 0 ? " (incl. " + ot.toFixed(1) + " OT)" : "")
            : "—";
          const fileLabel = r.file ? escapeHtml(r.file.name) : "";
          tr.innerHTML = `
            <td class="trainee-cell">${escapeHtml(trainee.name || "Unnamed trainee")}</td>
            <td>${fmtDateLong(r.date)}</td>
            <td class="mono">${fmtTime12(r.timeIn)}</td>
            <td class="mono">${fmtTime12(r.timeOut)}</td>
            <td class="mono">${hoursCell}</td>
            <td>${statusPill(r)}</td>
            <td style="color:var(--muted);font-size:13px;">${r.note ? escapeHtml(r.note) : "—"}</td>
            <td>
              <div class="row-actions">
                ${r.file ? `<button class="icon-btn has-file" data-view="${r.id}" title="View ${fileLabel}">👁</button>` : ""}
                <button class="icon-btn${r.file ? " has-file" : ""}" data-attach="${r.id}" title="${r.file ? "Replace documentation" : "Attach documentation"}">📎</button>
                <button class="icon-btn" data-edit="${r.id}" title="Edit">✎</button>
                <button class="icon-btn danger" data-del="${r.id}" title="Delete">🗑</button>
              </div>
            </td>
          `;
          body.appendChild(tr);
        });
      });
    }
    const traineesWithEntries = store.trainees.filter(t => t.records.length > 0).length;
    document.getElementById("rowCount").textContent = totalRecords + (totalRecords===1 ? " entry" : " entries") +
      (traineesWithEntries > 1 ? " across " + traineesWithEntries + " trainees" : "");
  }

  // ---------- Printable header (fills in the paper-only summary block) ----------
  function renderPrintHeader(){
    const trainee = activeTrainee();
    const target = Number(trainee.targetHours) || 1;
    const total = trainee.records.reduce((sum,r) => sum + computeHours(r.date, r.timeIn, r.timeOut).rendered, 0);
    document.getElementById("printName").textContent = trainee.name || "—";
    document.getElementById("printSupervisor").textContent = trainee.supervisor || "—";
    document.getElementById("printTarget").textContent = target + " hrs";
    document.getElementById("printRendered").textContent = total.toFixed(1) + " hrs";
    document.getElementById("printGeneratedDate").textContent =
      new Date().toLocaleDateString(undefined, { month:'long', day:'numeric', year:'numeric' });
  }

  // Only the active trainee's rows should appear on paper — each trainee prints their own DTR.
  function preparePrintFilter(){
    const activeId = activeTrainee().id;
    document.querySelectorAll("#logBody tr[data-trainee-id]").forEach(tr => {
      if(tr.getAttribute("data-trainee-id") !== activeId){
        tr.classList.add("print-hide-row");
      }
    });
  }
  function clearPrintFilter(){
    document.querySelectorAll("#logBody tr.print-hide-row").forEach(tr => tr.classList.remove("print-hide-row"));
  }

  function renderAll(){
    renderTraineeSelect();
    renderNavTraineeList();
    renderSettingsFields();
    renderPunchPanel();
    renderProgress();
    renderTable();
    renderPrintHeader();
  }

  // ---------- File preview modal (fixes attachments not being viewable) ----------
  // Data-URL links opened with target="_blank" are silently blocked by several
  // mobile browsers (notably iOS Safari), which is why attachments looked broken.
  // Rendering the file inline in a modal avoids that navigation entirely.
  function openPreview(file){
    const overlay = document.getElementById("filePreviewOverlay");
    const content = document.getElementById("filePreviewContent");
    document.getElementById("filePreviewName").textContent = file.name || "Attachment";
    content.innerHTML = "";
    if(file.type && file.type.startsWith("image/")){
      const img = document.createElement("img");
      img.src = file.dataUrl;
      img.alt = file.name || "Attachment";
      content.appendChild(img);
    } else if(file.type === "application/pdf"){
      const iframe = document.createElement("iframe");
      iframe.src = file.dataUrl;
      content.appendChild(iframe);
    } else {
      const div = document.createElement("div");
      div.className = "no-preview";
      div.textContent = "No inline preview for this file type.";
      const link = document.createElement("a");
      link.href = file.dataUrl;
      link.download = file.name || "attachment";
      link.textContent = "Download " + (file.name || "file");
      div.appendChild(document.createElement("br"));
      div.appendChild(link);
      content.appendChild(div);
    }
    overlay.classList.add("open");
  }
  function closePreview(){
    document.getElementById("filePreviewOverlay").classList.remove("open");
    document.getElementById("filePreviewContent").innerHTML = "";
  }
  document.getElementById("closePreview").addEventListener("click", closePreview);
  document.getElementById("filePreviewOverlay").addEventListener("click", (e) => {
    if(e.target.id === "filePreviewOverlay") closePreview();
  });

  // ---------- Trainee actions (multi-trainee support) ----------
  document.getElementById("traineeSelect").addEventListener("change", (e) => {
    store.activeId = e.target.value;
    saveState();
    renderAll();
  });

  document.getElementById("btnAddTrainee").addEventListener("click", () => {
    const name = prompt("Name of new trainee:", "");
    if(name === null) return;
    const t = defaultTrainee(name.trim() || ("Trainee " + (store.trainees.length+1)));
    store.trainees.push(t);
    store.activeId = t.id;
    saveState();
    renderAll();
  });

  document.getElementById("btnRemoveTrainee").addEventListener("click", () => {
    if(store.trainees.length <= 1) return;
    const t = activeTrainee();
    if(!confirm("Remove trainee \"" + (t.name || "this trainee") + "\" and all their logged entries?")) return;
    store.trainees = store.trainees.filter(x => x.id !== t.id);
    store.activeId = store.trainees[0].id;
    saveState();
    renderAll();
  });

  document.getElementById("traineeName").addEventListener("input", (e) => {
    activeTrainee().name = e.target.value;
    saveState();
    renderTraineeSelect();
  });
  document.getElementById("supervisor").addEventListener("input", (e) => {
    activeTrainee().supervisor = e.target.value;
    saveState();
  });
  document.getElementById("targetHours").addEventListener("input", (e) => {
    activeTrainee().targetHours = Number(e.target.value) || 1;
    saveState();
    renderProgress();
  });

  // ---------- Punch actions ----------
  document.getElementById("btnTimeIn").addEventListener("click", () => {
    const trainee = activeTrainee();
    const t = todayStr();
    const already = trainee.records.find(r => r.date===t && r.timeIn && !r.timeOut);
    if(already) return;
    trainee.records.push({ id: uid(), date: t, timeIn: nowTimeStr(), timeOut: null, note: "", file: null });
    saveState();
    renderAll();
    playTimeInSound();
  });

  document.getElementById("btnTimeOut").addEventListener("click", () => {
    const open = findOpenToday();
    if(!open) return;
    open.timeOut = nowTimeStr();
    saveState();
    renderAll();
    playTimeOutSound();
  });

  document.getElementById("btnAddManual").addEventListener("click", async () => {
    const trainee = activeTrainee();
    const date = document.getElementById("mDate").value;
    const inT = document.getElementById("mIn").value;
    const outT = document.getElementById("mOut").value;
    const note = document.getElementById("mNote").value.trim();
    const fileInput = document.getElementById("mFile");
    if(!date || !inT){
      alert("Kailangan ng date at time in, gabbi — ang time out ay optional kung ongoing pa.");
      return;
    }

    let fileData = null;
    const chosen = fileInput.files && fileInput.files[0];
    if(chosen){
      if(chosen.size > MAX_FILE_BYTES){
        alert("Masyadong malaki ang file (max 4MB). Pumili ng mas maliit na file.");
        return;
      }
      try{
        fileData = await readFileAsDataUrl(chosen);
      }catch(e){
        alert("Hindi na-upload ang file. Subukan ulit.");
        return;
      }
    }

    trainee.records.push({ id: uid(), date, timeIn: inT, timeOut: outT || null, note, file: fileData });
    saveState();
    renderAll();
    document.getElementById("mDate").value = "";
    document.getElementById("mIn").value = "";
    document.getElementById("mOut").value = "";
    document.getElementById("mNote").value = "";
    fileInput.value = "";
    document.getElementById("manualForm").open = false;
  });

  document.getElementById("logBody").addEventListener("click", (e) => {
    const editId = e.target.getAttribute("data-edit");
    const delId = e.target.getAttribute("data-del");
    const attachId = e.target.getAttribute("data-attach");
    const viewId = e.target.getAttribute("data-view");

    if(delId){
      const owner = findRecordOwner(delId);
      if(owner && confirm("Delete this entry?")){
        owner.trainee.records = owner.trainee.records.filter(r => r.id !== delId);
        saveState();
        renderAll();
      }
    }

    if(editId){
      const owner = findRecordOwner(editId);
      if(!owner) return;
      const r = owner.record;
      const newIn = prompt("Time in (HH:MM, 24-hr):", r.timeIn || "");
      if(newIn === null) return;
      const newOut = prompt("Time out (HH:MM, 24-hr) — leave blank if ongoing:", r.timeOut || "");
      if(newOut === null) return;
      const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;
      if(newIn && !timePattern.test(newIn)){ alert("Invalid time in format."); return; }
      if(newOut && !timePattern.test(newOut)){ alert("Invalid time out format."); return; }
      r.timeIn = newIn || r.timeIn;
      r.timeOut = newOut || null;
      saveState();
      renderAll();
    }

    if(attachId){
      attachTargetId = attachId;
      document.getElementById("attachFileInput").click();
    }

    if(viewId){
      const owner = findRecordOwner(viewId);
      if(owner && owner.record.file) openPreview(owner.record.file);
    }
  });

  document.getElementById("attachFileInput").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if(!file || !attachTargetId) return;
    if(file.size > MAX_FILE_BYTES){
      alert("Masyadong malaki ang file (max 4MB). Pumili ng mas maliit na file.");
      e.target.value = "";
      return;
    }
    try{
      const fileData = await readFileAsDataUrl(file);
      const owner = findRecordOwner(attachTargetId);
      if(owner){
        owner.record.file = fileData;
        saveState();
        renderAll();
      }
    }catch(err){
      alert("Hindi na-upload ang file. Subukan ulit.");
    }
    e.target.value = "";
    attachTargetId = null;
  });

  document.getElementById("btnClearAll").addEventListener("click", () => {
    const trainee = activeTrainee();
    if(confirm("This will permanently delete all logged entries for " + (trainee.name || "this trainee") + ". Continue?")){
      trainee.records = [];
      saveState();
      renderAll();
    }
  });

  document.getElementById("btnExport").addEventListener("click", () => {
    const totalRecords = store.trainees.reduce((n,t) => n + t.records.length, 0);
    if(totalRecords === 0){ alert("Wala pang entries na pwedeng i-export."); return; }
    const rows = [["Trainee","Date","Time In","Time Out","Regular Hours","OT Hours","Rendered Hours","Status","Note","Attachment"]];
    store.trainees.forEach(trainee => {
      [...trainee.records].sort((a,b)=>a.date.localeCompare(b.date)).forEach(r => {
        const { regular, ot, rendered } = computeHours(r.date, r.timeIn, r.timeOut);
        let status = "Ongoing";
        if(r.timeOut){
          status = ot > 0 ? "Full day + OT" : (rendered >= REGULAR_CAP ? "Full day" : "Undertime");
        }
        rows.push([
          trainee.name || "Unnamed trainee",
          r.date,
          r.timeIn || "",
          r.timeOut || "",
          r.timeOut ? regular.toFixed(2) : "",
          r.timeOut ? ot.toFixed(2) : "",
          r.timeOut ? rendered.toFixed(2) : "",
          status,
          r.note || "",
          r.file ? r.file.name : ""
        ]);
      });
    });
    const csv = rows.map(row => row.map(cell => `"${String(cell).replace(/"/g,'""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "DTR_AllTrainees_" + todayStr() + ".csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  // ---------- Full backup (JSON) — includes attached pictures/PDFs ----------
  document.getElementById("btnExportBackup").addEventListener("click", () => {
    if(store.trainees.every(t => t.records.length === 0)){
      alert("Wala pang entries na pwedeng i-backup.");
      return;
    }
    const payload = {
      app: "ojt-dtr-backup",
      version: 2,
      exportedAt: new Date().toISOString(),
      trainees: store.trainees
    };
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "DTR_Backup_" + todayStr() + ".json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  document.getElementById("btnImportBackup").addEventListener("click", () => {
    document.getElementById("importFileInput").click();
  });

  document.getElementById("importFileInput").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if(!file) return;
    try{
      const text = await file.text();
      const parsed = JSON.parse(text);
      if(!parsed || !Array.isArray(parsed.trainees)) throw new Error("Invalid backup format");

      let traineesAdded = 0, traineesMerged = 0, entriesAdded = 0;
      parsed.trainees.forEach(incoming => {
        if(!incoming || !incoming.id) return;
        const existing = store.trainees.find(t => t.id === incoming.id);
        const incomingRecords = Array.isArray(incoming.records) ? incoming.records : [];
        if(!existing){
          store.trainees.push({
            id: incoming.id,
            name: incoming.name || "Imported trainee",
            supervisor: incoming.supervisor || "",
            targetHours: Number(incoming.targetHours) || 486,
            records: incomingRecords
          });
          traineesAdded++;
          entriesAdded += incomingRecords.length;
        } else {
          incomingRecords.forEach(rec => {
            if(rec && rec.id && !existing.records.find(r => r.id === rec.id)){
              existing.records.push(rec);
              entriesAdded++;
            }
          });
          traineesMerged++;
        }
      });

      if(!store.trainees.length){ throw new Error("Backup had no trainees"); }
      if(!store.activeId || !store.trainees.find(t => t.id === store.activeId)){
        store.activeId = store.trainees[0].id;
      }
      saveState();
      renderAll();
      alert("Import done — " + traineesAdded + " new trainee(s), " + traineesMerged + " trainee(s) merged, " + entriesAdded + " entr" + (entriesAdded===1?"y":"ies") + " added.");
    }catch(err){
      alert("Hindi mabasa ang backup file. Siguraduhing ito ay isang valid na DTR backup (.json) na na-export mula rito.");
    }
    e.target.value = "";
  });

  // ---------- Print (personal DTR — only the selected trainee's rows are printed) ----------
  window.addEventListener("beforeprint", () => {
    renderPrintHeader();
    preparePrintFilter();
  });
  window.addEventListener("afterprint", clearPrintFilter);

  // ---------- Init ----------
  initTheme();
  initSound();
  loadState();
  document.getElementById("mDate").value = todayStr();
  renderAll();

  // ---------- Start screen ----------
  document.getElementById("btnStart").addEventListener("click", () => {
    const startScreen = document.getElementById("startScreen");
    startScreen.classList.add("start-hide");
    setTimeout(() => {
      startScreen.style.display = "none";
      document.getElementById("mainApp").classList.remove("app-hidden");
    }, 250);
  });
})();
