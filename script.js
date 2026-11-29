(() => {
  "use strict";
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const LEGACY_STORAGE = "mindspace_complete_v1";
  const PROFILE_LIST_KEY = "mindspace_profiles_v1";
  const CURRENT_PROFILE_KEY = "mindspace_current_profile_v1";
  const defaults = { tasks: [], notes: [], focusMinutes: 0, sessions: 0 };
  let profiles = {};
  try { profiles = JSON.parse(localStorage.getItem(PROFILE_LIST_KEY) || "{}") || {}; } catch { profiles = {}; }
  let currentProfileId = localStorage.getItem(CURRENT_PROFILE_KEY) || "";
  let currentProfile = currentProfileId ? profiles[currentProfileId] : null;
  let data;
  const dataStorageKey = () => "mindspace_data_" + currentProfileId;
  function loadStudentData(migrateLegacy=false) {
    try {
      const saved = localStorage.getItem(dataStorageKey());
      data = {...defaults, ...JSON.parse(saved || (migrateLegacy ? localStorage.getItem(LEGACY_STORAGE) : "{}") || "{}")};
    } catch { data = {...defaults}; }
  }
  loadStudentData(true);
  const save = () => localStorage.setItem(dataStorageKey(), JSON.stringify(data));
  let filter = "all";
  let toastTimer;
  function toast(message) {
    const el=$("#toast"); el.textContent=message; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove("show"),2200);
  }

  // Page navigation
  function showPage(name) {
    $$(".page").forEach(p=>p.classList.toggle("active", p.id===`page-${name}`));
    $$(".nav-link").forEach(b=>b.classList.toggle("active", b.dataset.page===name));
    const labels={dashboard:"Dashboard",tasks:"My Tasks",timer:"Focus Timer",notes:"My Notes",analytics:"Analytics"};
    $("#pageTitle").textContent=labels[name]||"Dashboard";
    $("#sidebar").classList.remove("open");
    if(name==="analytics") renderStats();
  }
  $$(".nav-link").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.page)));
  $$("[data-go]").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.go)));
  $("#menuBtn").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));

  // Student profile setup and switching (each roll number gets separate local data)
  const appShell = $(".app-shell");
  function initials(name){ return (name || "Student").trim().split(/\\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase(); }
  function fillProfileForm(profile={}) {
    $("#studentName").value=profile.name||""; $("#studentRoll").value=profile.roll||"";
    $("#studentCourse").value=profile.course||""; $("#studentBranch").value=profile.branch||"";
    $("#studentSemester").value=profile.semester||""; $("#studentSection").value=profile.section||"";
    $("#studentCollege").value=profile.college||"";
  }
  function renderProfile(){
    if(!currentProfile) return;
    const name=currentProfile.name, short=initials(name);
    $("#topName").textContent=name; $("#sideName").textContent=name; $("#welcomeName").textContent=name;
    ["topAvatar","sideAvatar","profileAvatar"].forEach(id=>$("#"+id).textContent=short);
    $("#profileDisplayName").textContent=name+"’s Profile";
    $("#displayName").textContent=name; $("#displayRoll").textContent=currentProfile.roll;
    $("#displayCourse").textContent=currentProfile.course; $("#displayBranch").textContent=currentProfile.branch;
    $("#displaySemester").textContent=currentProfile.semester; $("#displaySection").textContent=currentProfile.section||"Not added";
    $("#displayCollege").textContent=currentProfile.college;
  }
  function openSetup(editing=false){
    $("#profileModal").classList.remove("show");
    $("#setupTitle").textContent=editing?"Edit your profile":"Create your profile";
    fillProfileForm(editing?currentProfile:{});
    $("#studentRoll").readOnly=editing;
    $("#setupModal").classList.add("show");
  }
  if(!currentProfile){
    appShell.classList.add("locked");
    openSetup(false);
  } else { renderProfile(); }
  $("#profileForm").addEventListener("submit",e=>{
    e.preventDefault();
    const profile={name:$("#studentName").value.trim(),roll:$("#studentRoll").value.trim(),course:$("#studentCourse").value.trim(),branch:$("#studentBranch").value.trim(),semester:$("#studentSemester").value.trim(),section:$("#studentSection").value.trim(),college:$("#studentCollege").value.trim()};
    if(!profile.name||!profile.roll||!profile.course||!profile.branch||!profile.semester||!profile.college)return;
    const id=profile.roll.toLowerCase().replace(/[^a-z0-9_-]/g,"");
    if(!id){toast("Please enter a valid roll number");return;}
    const previousId=currentProfileId;
    profiles[id]=profile;
    localStorage.setItem(PROFILE_LIST_KEY,JSON.stringify(profiles));
    localStorage.setItem(CURRENT_PROFILE_KEY,id);
    if(!previousId && !localStorage.getItem("mindspace_data_"+id)){
      const legacy=localStorage.getItem(LEGACY_STORAGE);
      if(legacy) localStorage.setItem("mindspace_data_"+id,legacy);
    }
    location.reload();
  });
  $("#profileBtn").addEventListener("click",()=>$("#profileModal").classList.add("show"));
  $("#closeProfile").addEventListener("click",()=>$("#profileModal").classList.remove("show"));
  $("#profileModal").addEventListener("click",e=>{if(e.target.id==="profileModal") $("#profileModal").classList.remove("show");});
  $("#editProfile").addEventListener("click",()=>openSetup(true));
  $("#switchProfile").addEventListener("click",()=>openSetup(false));
  document.addEventListener("keydown",e=>{if(e.key==="Escape"){ $("#profileModal").classList.remove("show"); if(currentProfile) $("#setupModal").classList.remove("show"); }});
  if(currentProfile) $("#setupModal").classList.remove("show");

  // Tasks
  function renderTasks() {
    const list=$("#taskList"); const visible=data.tasks.filter(t=>filter==="all"||(filter==="completed"?t.done:!t.done));
    $("#taskBadge").textContent=data.tasks.filter(t=>!t.done).length;
    $("#taskCount").textContent=`${visible.length} task${visible.length===1?"":"s"}`;
    list.innerHTML="";
    if(!visible.length){list.className="task-list empty-state";list.textContent=filter==="all"?"No tasks yet. Add one above to get started.":"No tasks in this filter."; }
    else {
      list.className="task-list";
      visible.forEach(t=>{
        const row=document.createElement("div");row.className=`task-row ${t.done?"completed":""}`;
        const check=document.createElement("input");check.type="checkbox";check.className="task-check";check.checked=t.done;check.setAttribute("aria-label","Mark task complete");
        check.addEventListener("change",()=>{t.done=check.checked;save();renderAll();});
        const info=document.createElement("div");info.className="task-info";
        const title=document.createElement("strong");title.textContent=t.title;
        const meta=document.createElement("small");meta.textContent=`${t.date?`Due ${t.date} · `:""}Added ${t.created}`;
        info.append(title,meta);
        const priority=document.createElement("span");priority.className=`priority ${t.priority}`;priority.textContent=t.priority;
        const del=document.createElement("button");del.className="delete-button";del.textContent="×";del.setAttribute("aria-label","Delete task");del.addEventListener("click",()=>{data.tasks=data.tasks.filter(x=>x.id!==t.id);save();renderAll();toast("Task deleted");});
        row.append(check,info,priority,del);list.append(row);
      });
    }
    const preview=$("#dashboardTasks");const pending=data.tasks.filter(t=>!t.done).slice(0,4);
    preview.innerHTML="";
    if(!pending.length){preview.className="task-preview empty-state";preview.textContent="No pending tasks. Enjoy the breathing room!";}
    else {preview.className="task-list";pending.forEach(t=>{const row=document.createElement("div");row.className="task-row";const title=document.createElement("strong");title.textContent=t.title;title.style.flex="1";const tag=document.createElement("span");tag.className=`priority ${t.priority}`;tag.textContent=t.priority;row.append(title,tag);preview.append(row);});}
  }
  $("#taskForm").addEventListener("submit",e=>{
    e.preventDefault();const title=$("#taskInput").value.trim();if(!title)return;
    data.tasks.unshift({id:Date.now()+Math.random(),title,priority:$("#taskPriority").value,date:$("#taskDate").value,done:false,created:new Date().toLocaleDateString()});
    save();$("#taskForm").reset();renderAll();toast("Task added");
  });
  $$(".filter").forEach(b=>b.addEventListener("click",()=>{filter=b.dataset.filter;$$(".filter").forEach(x=>x.classList.toggle("active",x===b));renderTasks();}));

  // Notes
  function renderNotes(){
    const grid=$("#notesGrid");grid.innerHTML="";
    if(!data.notes.length){const empty=document.createElement("div");empty.className="empty-state";empty.textContent="No notes saved yet.";grid.append(empty);return;}
    data.notes.forEach(n=>{
      const card=document.createElement("article");card.className="note-card";
      const del=document.createElement("button");del.className="delete-button";del.textContent="×";del.setAttribute("aria-label","Delete note");del.addEventListener("click",()=>{data.notes=data.notes.filter(x=>x.id!==n.id);save();renderAll();toast("Note deleted");});
      const title=document.createElement("h3");title.textContent=n.title;
      const body=document.createElement("p");body.textContent=n.body;
      const date=document.createElement("small");date.textContent=n.date;
      card.append(del,title,body,date);grid.append(card);
    });
  }
  $("#noteForm").addEventListener("submit",e=>{
    e.preventDefault();const title=$("#noteTitle").value.trim(),body=$("#noteBody").value.trim();if(!title||!body)return;
    data.notes.unshift({id:Date.now()+Math.random(),title,body,date:new Date().toLocaleString()});save();$("#noteForm").reset();renderAll();toast("Note saved");
  });

  // Pomodoro timer
  const lengths={focus:25,short:5,long:15};
  let mode="focus",remaining=lengths.focus*60,running=false,interval=null,lastTick=0;
  const modeNames={focus:"FOCUS TIME",short:"SHORT BREAK",long:"LONG BREAK"};
  function updateTimer(){
    const mins=Math.floor(remaining/60),secs=remaining%60;
    $("#timerDisplay").textContent=`${String(mins).padStart(2,"0")}:${String(secs).padStart(2,"0")}`;
    $("#timerLabel").textContent=modeNames[mode];
    $("#timerHint").textContent=mode==="focus"?"Stay present. You’ve got this.":"Take a breath. You deserve a pause.";
    $("#startPause").textContent=running?"Ⅱ Pause":"▶ Start";
    const total=lengths[mode]*60;const progress=total?((total-remaining)/total):0;
    $("#timerCircle").style.background=`conic-gradient(var(--purple) ${progress*360}deg,#eeeafc 0deg)`;
    $("#sessionCount").textContent=data.sessions;
  }
  function setMode(next){
    pauseTimer();mode=next;remaining=lengths[mode]*60;$$(".mode").forEach(b=>b.classList.toggle("active",b.dataset.mode===mode));updateTimer();
  }
  function pauseTimer(){running=false;if(interval){clearInterval(interval);interval=null;}updateTimer();}
  function completeTimer(){
    pauseTimer();
    if(mode==="focus"){data.focusMinutes+=lengths.focus;data.sessions++;save();renderStats();toast("Focus session complete! Time for a break.");setMode(data.sessions%4===0?"long":"short");}
    else {toast("Break complete! Ready for another focus session?");setMode("focus");}
  }
  $("#startPause").addEventListener("click",()=>{
    if(running){pauseTimer();return;}
    running=true;lastTick=Date.now();updateTimer();
    interval=setInterval(()=>{
      const now=Date.now();const elapsed=Math.floor((now-lastTick)/1000);
      if(elapsed>0){remaining=Math.max(0,remaining-elapsed);lastTick+=elapsed*1000;updateTimer();if(remaining===0)completeTimer();}
    },250);
  });
  $("#resetTimer").addEventListener("click",()=>{pauseTimer();remaining=lengths[mode]*60;updateTimer();});
  $$(".mode").forEach(b=>b.addEventListener("click",()=>setMode(b.dataset.mode)));
  function updateLengths(){
    lengths.focus=Number($("#focusLength").value);lengths.short=Number($("#shortLength").value);lengths.long=Number($("#longLength").value);
    remaining=lengths[mode]*60;updateTimer();
  }
  ["focusLength","shortLength","longLength"].forEach(id=>$("#"+id).addEventListener("change",updateLengths));

  // Stats
  function renderStats(){
    const completed=data.tasks.filter(t=>t.done).length,pending=data.tasks.length-completed,total=data.tasks.length,rate=total?Math.round(completed/total*100):0;
    $("#statCompleted").textContent=completed;$("#statPending").textContent=pending;$("#statFocus").textContent=data.focusMinutes;$("#statNotes").textContent=data.notes.length;
    $("#analyticsCompleted").textContent=completed;$("#analyticsFocus").textContent=data.focusMinutes;$("#completionRate").textContent=rate+"%";
    $("#chartDone").textContent=completed;$("#chartPending").textContent=pending;$("#progressBar").style.width=rate+"%";
  }
  function renderAll(){renderTasks();renderNotes();renderStats();updateTimer();}
  renderAll();
})();