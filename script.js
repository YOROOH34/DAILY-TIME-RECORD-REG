(function(){
  const STORE_KEY = "ojt_dtr_store_v2";
  const OLD_RECORDS_KEY = "ojt_dtr_records_v1";
  const OLD_SETTINGS_KEY = "ojt_dtr_settings_v1";
  const THEME_KEY = "ojt_dtr_theme_v1";
  const SOUND_KEY = "ojt_dtr_sound_v1";
  const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4MB cap per attachment
  const REGULAR_CAP = 8;   // pang-status lang (Full day / Undertime), hindi cap ng hours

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

  // ---------- Screens: only the section picked in the menu is displayed ----------
  const VIEW_TITLES = {
    dashboard: "Time in / progress",
    trainee:   "Trainee settings",
    entry:     "Add / fix entry",
    log:       "Attendance log"
  };
  function showView(name){
    if(!VIEW_TITLES[name]) name = "dashboard";
    document.querySelectorAll("[data-panel]").forEach(el => {
      el.classList.toggle("view-hidden", el.getAttribute("data-panel") !== name);
    });
    document.querySelectorAll(".nav-link[data-panel-target]").forEach(b => {
      b.classList.toggle("active", b.getAttribute("data-panel-target") === name);
    });
    document.getElementById("viewCrumb").textContent = VIEW_TITLES[name];
    window.scrollTo(0, 0);
  }
  function renderActiveChip(){
    const t = activeTrainee();
    document.getElementById("activeTraineeName").textContent = (t && t.name) ? t.name : "Unnamed trainee";
  }

  document.querySelectorAll(".nav-link[data-panel-target]").forEach(btn => {
    btn.addEventListener("click", () => {
      showView(btn.getAttribute("data-panel-target"));
      closeNavDrawer();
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
        renderDtrSheet();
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
  // Rendered hours = (time out − time in) − 1 hour lunch break.
  // Undertime entries (time on site under REGULAR_CAP = 8 hrs) are EXCLUDED from the lunch deduction.
  // Walang cap, walang OT split.
  const LUNCH_BREAK_HRS = 1;
  function computeHours(dateStr, inT, outT){
    const raw = hoursBetween(dateStr, inT, outT);
    const net = raw >= REGULAR_CAP ? raw - LUNCH_BREAK_HRS : raw;
    const rendered = Math.round(net * 60) / 60; // whole minutes per entry
    return { raw, rendered };
  }
  // Lahat ng duration ay ipinapakita bilang hours and minutes: 8.5 -> "8 hrs 30 mins"
  function fmtDuration(hours){
    const total = Math.round((Number(hours) || 0) * 60);
    const h = Math.floor(total / 60), m = total % 60;
    return h + (h === 1 ? " hr " : " hrs ") + m + (m === 1 ? " min" : " mins");
  }
  function totalHours(trainee){
    const sum = trainee.records.reduce((acc,r) => acc + computeHours(r.date, r.timeIn, r.timeOut).rendered, 0);
    return Math.round(sum * 60) / 60;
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

  // ---------- 12-hour time picker (hour / minute / AM-PM) ----------
  // Replaces <input type="time"> so the time never shows up in 24-hour format.
  // get() still returns "HH:MM" (24-hr) so the saved data and computation stay the same.
  function pad2(n){ return String(n).padStart(2,"0"); }
  function createTimePicker(el, onChange){
    el.innerHTML = "";
    function makeSelect(label){
      const sel = document.createElement("select");
      sel.setAttribute("aria-label", label);
      return sel;
    }
    const hh = makeSelect("Hour"), mm = makeSelect("Minute"), ap = makeSelect("AM or PM");
    const blank = document.createElement("option");
    blank.value = ""; blank.textContent = "--";
    hh.appendChild(blank);
    for(let i=1;i<=12;i++){
      const o = document.createElement("option");
      o.value = String(i); o.textContent = String(i);
      hh.appendChild(o);
    }
    for(let i=0;i<60;i++){
      const o = document.createElement("option");
      o.value = pad2(i); o.textContent = pad2(i);
      mm.appendChild(o);
    }
    ["AM","PM"].forEach(v => {
      const o = document.createElement("option");
      o.value = v; o.textContent = v;
      ap.appendChild(o);
    });
    const colon = document.createElement("span");
    colon.className = "tp-colon"; colon.textContent = ":";
    el.append(hh, colon, mm, ap);
    [hh, mm, ap].forEach(x => x.addEventListener("change", () => { if(onChange) onChange(); }));

    return {
      get(){
        if(!hh.value) return "";
        let h = Number(hh.value) % 12;
        if(ap.value === "PM") h += 12;
        return pad2(h) + ":" + mm.value;
      },
      set(val){
        if(!val){ hh.value = ""; mm.value = "00"; ap.value = "AM"; return; }
        const [h, m] = val.split(":").map(Number);
        hh.value = String(((h + 11) % 12) + 1);
        mm.value = pad2(m);
        ap.value = h >= 12 ? "PM" : "AM";
      }
    };
  }

  const mInPicker  = createTimePicker(document.getElementById("mIn"));
  const mOutPicker = createTimePicker(document.getElementById("mOut"));
  mInPicker.set(""); mOutPicker.set("");

  // ---------- Edit time window ----------
  let editTargetId = null;
  const eInPicker  = createTimePicker(document.getElementById("eIn"),  updateEditPreview);
  const eOutPicker = createTimePicker(document.getElementById("eOut"), updateEditPreview);

  function updateEditPreview(){
    const el = document.getElementById("editPreview");
    const inT = eInPicker.get(), outT = eOutPicker.get();
    el.classList.remove("warn");
    if(inT && outT){
      const { raw, rendered } = computeHours(null, inT, outT);
      const lunchNote = raw >= REGULAR_CAP ? "1 hr lunch break deducted" : "undertime — no lunch deduction";
      if(outT < inT){
        el.classList.add("warn");
        el.textContent = "Time out is earlier than Time in — this will count as an overnight shift (" + fmtDuration(rendered) + "). Check AM/PM.";
      } else {
        el.textContent = "Rendered: " + fmtDuration(rendered) + " (" + lunchNote + ")";
      }
    } else if(inT){
      el.textContent = "Still on duty — no hours counted yet.";
      // (1 hr lunch break is deducted once Time out is set)
    } else {
      el.textContent = "";
    }
  }
  function openEdit(id){
    const owner = findRecordOwner(id);
    if(!owner) return;
    editTargetId = id;
    document.getElementById("editDate").textContent = fmtDateLong(owner.record.date);
    eInPicker.set(owner.record.timeIn || "");
    eOutPicker.set(owner.record.timeOut || "");
    updateEditPreview();
    document.getElementById("editOverlay").classList.add("open");
  }
  function closeEdit(){
    document.getElementById("editOverlay").classList.remove("open");
    editTargetId = null;
  }
  document.getElementById("closeEdit").addEventListener("click", closeEdit);
  document.getElementById("editCancel").addEventListener("click", closeEdit);
  document.getElementById("editOverlay").addEventListener("click", (e) => {
    if(e.target.id === "editOverlay") closeEdit();
  });
  document.addEventListener("keydown", (e) => { if(e.key === "Escape") closeEdit(); });
  document.getElementById("editSave").addEventListener("click", () => {
    const owner = editTargetId && findRecordOwner(editTargetId);
    if(!owner){ closeEdit(); return; }
    const inT = eInPicker.get();
    if(!inT){ alert("Please set a Time in."); return; }
    owner.record.timeIn = inT;
    owner.record.timeOut = eOutPicker.get() || null;
    saveState();
    renderAll();
    closeEdit();
  });

  // ---------- Live clock ----------
  function tickClock(){
    const d = new Date();
    document.getElementById("liveTime").textContent =
      (((d.getHours()+11)%12)+1)+":"+pad2(d.getMinutes())+":"+pad2(d.getSeconds())+" "+(d.getHours()>=12 ? "PM" : "AM");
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
      const total = totalHours(t);
      const item = document.createElement("div");
      item.className = "nav-trainee-item" + (t.id === store.activeId ? " active" : "");
      item.innerHTML = `
        <button type="button" class="nav-trainee-select" data-trainee="${t.id}">
          <span class="nav-trainee-name">${escapeHtml(t.name || "Unnamed trainee")}</span>
          <span class="nav-trainee-hours">${fmtDuration(total)} / ${fmtDuration(target)}</span>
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
        const { rendered } = computeHours(t, doneToday.timeIn, doneToday.timeOut);
        title.textContent = "Day complete";
        sub.textContent = "Logged " + fmtDuration(rendered) + " today";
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
    const total = totalHours(trainee);
    const pct = Math.min(100, (total/target)*100);
    document.getElementById("hoursDone").textContent = fmtDuration(total);
    document.getElementById("hoursTarget").textContent = fmtDuration(target);
    document.getElementById("barFill").style.width = pct.toFixed(1)+"%";
    document.getElementById("daysLogged").textContent = trainee.records.filter(r=>r.timeIn && r.timeOut).length;
    document.getElementById("hoursRemaining").textContent = fmtDuration(Math.max(0, target-total));
  }

  function statusPill(r){
    if(!r.timeOut) return '<span class="pill pill-open">Ongoing</span>';
    const { raw } = computeHours(r.date, r.timeIn, r.timeOut);
    if(raw >= REGULAR_CAP) return '<span class="pill pill-full">Full day</span>';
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
        const traineeTotal = totalHours(trainee);

        const headerRow = document.createElement("tr");
        headerRow.className = "group-header-row";
        headerRow.setAttribute("data-trainee-id", trainee.id);
        headerRow.innerHTML = `<td colspan="8"><div class="group-header">${escapeHtml(trainee.name || "Unnamed trainee")} <span class="group-meta">${sorted.length} ${sorted.length===1?"entry":"entries"} · ${fmtDuration(traineeTotal)} total</span></div></td>`;
        body.appendChild(headerRow);

        sorted.forEach(r => {
          const tr = document.createElement("tr");
          tr.setAttribute("data-trainee-id", trainee.id);
          const { rendered } = computeHours(r.date, r.timeIn, r.timeOut);
          const hoursCell = r.timeOut ? fmtDuration(rendered) : "—";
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

  // ---------- Printable DTR (same layout as the paper template) ----------
  // Columns: Date | No. (day of month 1–31) | Arrival (= time in, 12-hr) | Out (12-hr) | Hours
  let printMonthFor = null;
  function latestMonthKey(trainee){
    const dates = trainee.records.map(r => r.date).sort();
    return dates.length ? dates[dates.length-1].slice(0,7) : todayStr().slice(0,7);
  }
  // Default the month picker to the active trainee's latest month whenever the trainee changes
  function syncPrintMonth(){
    const t = activeTrainee();
    if(printMonthFor !== t.id){
      document.getElementById("printMonth").value = defaultPairStart(t);
      printMonthFor = t.id;
    }
  }

  // One form copy for one month
  function dtrCopyHtml(trainee, ym){
    const [y, m] = ym.split("-").map(Number);

    const byDay = {};
    trainee.records.forEach(r => {
      if(r.date.slice(0,7) !== ym) return;
      const d = Number(r.date.slice(8,10));
      (byDay[d] = byDay[d] || []).push(r);
    });

    let totalRendered = 0, rows = "";
    for(let d=1; d<=31; d++){
      const list = (byDay[d] || []).sort((a,b) => (a.timeIn||"").localeCompare(b.timeIn||""));
      // Time in -> ARRIVAL (A.M. if before 12:00 NN, else P.M.)
      // Time out -> DEPARTURE (A.M. if at/before 12:00 NN, else P.M.)
      const cell = { amIn:[], amOut:[], pmIn:[], pmOut:[] };
      let dayHrs = 0, hasDone = false;
      list.forEach(r => {
        if(!r.timeIn) return;
        (r.timeIn < "12:00" ? cell.amIn : cell.pmIn).push(fmtTime12(r.timeIn));
        if(r.timeOut){
          const outIsAm = r.timeOut <= "12:00" && r.timeOut > r.timeIn;
          (outIsAm ? cell.amOut : cell.pmOut).push(fmtTime12(r.timeOut));
          dayHrs += computeHours(r.date, r.timeIn, r.timeOut).rendered;
          hasDone = true;
        }
      });
      if(hasDone){
        dayHrs = Math.round(dayHrs * 60) / 60;
        totalRendered += dayHrs;
      }
      // Under Time (Hours / Minutes) cells are intentionally left blank — to be filled in by hand
      rows += `<tr><td class="d-day">${d}</td>` +
        `<td>${cell.amIn.join("<br>")}</td><td>${cell.amOut.join("<br>")}</td>` +
        `<td>${cell.pmIn.join("<br>")}</td><td>${cell.pmOut.join("<br>")}</td>` +
        `<td></td><td></td></tr>`;
    }
    totalRendered = Math.round(totalRendered * 60) / 60;
    rows += `<tr class="d-total"><td colspan="5"><b>TOTAL</b><span class="d-rendered">${fmtDuration(totalRendered)} rendered</span></td><td></td><td></td></tr>`;

    const monthText = new Date(y, m-1, 1).toLocaleDateString("en-US", { month:"long", year:"numeric" });
    return `
      <div class="dtr-copy">
        <div class="f-form">Civil Service Form No. 48</div>
        <div class="f-title">DAILY TIME RECORD</div>
        <div class="f-name">${escapeHtml(trainee.name || "")}</div>
        <div class="f-namelabel">(Name)</div>
        <div class="f-month">For the month of <span class="f-fill">${escapeHtml(monthText)}</span></div>
        <div class="f-hours">
          <div class="f-hours-l">Official hours of arrival<br>and departure</div>
          <div class="f-hours-r">
            <div>Regular Days <span class="f-blank"></span></div>
            <div>Saturdays <span class="f-blank"></span></div>
          </div>
        </div>
        <table class="dtr-table">
          <colgroup><col style="width:10%"><col style="width:14.5%"><col style="width:15%"><col style="width:15.5%"><col style="width:15.5%"><col style="width:14.5%"><col style="width:15%"></colgroup>
          <thead>
            <tr><th rowspan="2" class="h-days">Days</th><th colspan="2" class="h-main">A. M.</th><th colspan="2" class="h-main">P. M.</th><th colspan="2" class="h-main h-under">UNDER<br>TIME</th></tr>
            <tr><th class="h-sub">ARRIVAL</th><th class="h-sub">DEPARTURE</th><th class="h-sub">ARRIVAL</th><th class="h-sub">DEPARTURE</th><th class="h-sub">Hours</th><th class="h-sub">Minutes</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="f-certify">I CERTIFY on my honor that the above is a true and correct report of the hours of work performed, record of which was made daily at the time of arrival and departure from office.</div>
        <div class="f-sigbox"><span class="f-sup">${escapeHtml(trainee.supervisor || "")}</span></div>
        <div class="f-incharge">In-Charge</div>
      </div>`;
  }

  // Left copy = selected month, right copy = the next month (Aug | Sep, then Oct | Nov, ...)
  function monthIndex(ym){ const [y, m] = ym.split("-").map(Number); return y*12 + (m-1); }
  function keyFromIndex(i){ return Math.floor(i/12) + "-" + pad2((i%12) + 1); }
  function defaultPairStart(trainee){
    const months = trainee.records.map(r => r.date.slice(0,7)).sort();
    if(!months.length) return todayStr().slice(0,7);
    const first = monthIndex(months[0]), last = monthIndex(months[months.length-1]);
    return keyFromIndex(first + Math.floor((last - first) / 2) * 2); // pairs counted from the first month
  }
  function renderDtrSheet(){
    const trainee = activeTrainee();
    let ym = document.getElementById("printMonth").value;
    if(!/^\d{4}-\d{2}$/.test(ym)) ym = defaultPairStart(trainee);
    const next = keyFromIndex(monthIndex(ym) + 1);
    document.getElementById("dtrSheet").innerHTML = dtrCopyHtml(trainee, ym) + dtrCopyHtml(trainee, next);
  }
  document.getElementById("printMonth").addEventListener("change", renderDtrSheet);
  document.getElementById("btnPrintDtr").addEventListener("click", () => {
    renderDtrSheet();
    window.print();
  });

  function renderAll(){
    renderActiveChip();
    renderTraineeSelect();
    renderNavTraineeList();
    renderSettingsFields();
    renderPunchPanel();
    renderProgress();
    renderTable();
    syncPrintMonth();
    renderDtrSheet();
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
    showView("trainee"); // so the new trainee's supervisor / required hours can be filled in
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
    renderActiveChip();
  });
  document.getElementById("supervisor").addEventListener("input", (e) => {
    activeTrainee().supervisor = e.target.value;
    saveState();
  });
  document.getElementById("targetHours").addEventListener("input", (e) => {
    activeTrainee().targetHours = Number(e.target.value) || 1;
    saveState();
    renderProgress();
    renderNavTraineeList();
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
    const inT = mInPicker.get();
    const outT = mOutPicker.get();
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
    mInPicker.set("");
    mOutPicker.set("");
    document.getElementById("mNote").value = "";
    fileInput.value = "";
    showView("log"); // show the saved entry in the attendance log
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
      openEdit(editId);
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
    const rows = [["Trainee","Date","Time In","Time Out","Rendered Time","Status","Note","Attachment"]];
    store.trainees.forEach(trainee => {
      [...trainee.records].sort((a,b)=>a.date.localeCompare(b.date)).forEach(r => {
        const { raw, rendered } = computeHours(r.date, r.timeIn, r.timeOut);
        let status = "Ongoing";
        if(r.timeOut){
          status = raw >= REGULAR_CAP ? "Full day" : "Undertime";
        }
        rows.push([
          trainee.name || "Unnamed trainee",
          r.date,
          r.timeIn ? fmtTime12(r.timeIn) : "",
          r.timeOut ? fmtTime12(r.timeOut) : "",
          r.timeOut ? fmtDuration(rendered) : "",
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

  // ---------- Print (DTR template for the selected trainee + month) ----------
  window.addEventListener("beforeprint", renderDtrSheet);

  // ---------- Init ----------
  initTheme();
  initSound();
  loadState();
  document.getElementById("mDate").value = todayStr();
  showView("dashboard");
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
