/* Kalākṛti · the practice app for Music Sessions with Anupallavi ji (kala.vedicspace.in/kalakriti/).
   Follows the class format: voice warm-up, the day's lesson in the traditional order, a devotional song to close.
   Learners, learning path, practice log and songs are kept in this browser only (localStorage), with export/import. */
(function(){
"use strict";

/* ------------------------------------------------------------------ the syllabus
   Edit here to match the order Anupallavi ji teaches; ids must stay the same once learners have progress. */
var PATH = [
  { id:"voice", title:"Voice, breath and shruti", note:"Every session", items:[
      ["v-shruti","Shruti practice (sa–pa–sa)"], ["v-breath","Breathing exercises"],
      ["v-trill","Lip trills"], ["v-akara","Akāra singing in a rāga"] ] },
  { id:"sarali", title:"Sarali varase", count:14 },
  { id:"janti",  title:"Janti varase",  count:7 },
  { id:"alank",  title:"Alankāras", items:[
      ["a-1","Dhruva tāla alankāra"], ["a-2","Maṭhya tāla alankāra"], ["a-3","Rūpaka tāla alankāra"],
      ["a-4","Jhampa tāla alankāra"], ["a-5","Tripuṭa tāla alankāra"], ["a-6","Aṭa tāla alankāra"], ["a-7","Eka tāla alankāra"] ] }
];
PATH.forEach(function(g){
  if (g.count) { g.items = []; for (var i = 1; i <= g.count; i++) g.items.push([g.id + "-" + i, g.title + " " + i]); }
});
var FORMS = ["Kriti","Keertana","Devaranama","Bhajan","Nottuswara","Shloka","Film song"];
var DEVA_NUM = ["१","२","३","४","५"];

/* session formats, from the class structure */
var FORMAT = {
  child: [
    { key:"warm",   title:"Voice warm-up",     hint:"10–15 min", min:12, lo:10, hi:15,
      checks:["Shruti practice (sa–pa–sa)","Breathing exercises","Lip trills","Akāra singing in a rāga"] },
    { key:"lesson", title:"Carnatic syllabus", hint:"Main part of the session", min:20, lo:5, hi:60 },
    { key:"bhajan", title:"Closing bhajan",    hint:"Last 10 min", min:10, lo:5, hi:20 } ],
  adult: [
    { key:"breath", title:"Breathing exercises", hint:"First 5 min", min:5, lo:3, hi:10 },
    { key:"song",   title:"Song",                hint:"A devotional song, or a film song with karaoke", min:20, lo:5, hi:60 } ]
};

/* ------------------------------------------------------------------ storage */
var KEY = "vs-kalakriti-v1";
var S = load();
function blank(){ return { v:1, learners:[], current:null, path:{}, log:{}, songs:{},
  settings:{ shruti:0, first:"pa", drone:0.6, tempo:60, tala:"adi", kala:1, droneInSession:true }, mins:{} }; }
function load(){
  try { var d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 1) { var b = blank();
    for (var k in b) if (!(k in d)) d[k] = b[k];
    for (var s in b.settings) if (!(s in d.settings)) d.settings[s] = b.settings[s];
    return d; } } catch(e) {}
  return blank();
}
function save(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e) { toast("Could not save on this device"); } }

/* ------------------------------------------------------------------ helpers */
function $(s, r){ return (r || document).querySelector(s); }
function $$(s, r){ return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function pad(n){ return (n < 10 ? "0" : "") + n; }
function dkey(d){ return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function today(){ return dkey(new Date()); }
function parseD(k){ var p = k.split("-"); return new Date(+p[0], p[1] - 1, +p[2]); }
function addDays(d, n){ var x = new Date(d); x.setDate(x.getDate() + n); return x; }
function niceDate(k){ var d = parseD(k); return d.toLocaleDateString(undefined, { day:"numeric", month:"short" }); }
function mmss(ms){ var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ":" + pad(s % 60); }
function me(){ return S.learners.filter(function(l){ return l.id === S.current; })[0] || null; }
function myPath(){ return S.path[S.current] || (S.path[S.current] = {}); }
function myLog(){ return S.log[S.current] || (S.log[S.current] = []); }
function mySongs(){ return S.songs[S.current] || (S.songs[S.current] = []); }
var toastT;
function toast(msg){ var t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function(){ t.classList.remove("show"); }, 2400); }

/* ------------------------------------------------------------------ audio: one context for drone, tāla and bell */
var AC = null;
function ac(){ if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); return AC; }
var NOTES = [["C","1"],["C♯","1½"],["D","2"],["D♯","2½"],["E","3"],["F","4"],["F♯","4½"],["G","5"],["G♯","5½"],["A","6"],["A♯","6½"],["B","7"]];
function saFreq(){ return 130.8128 * Math.pow(2, S.settings.shruti / 12); }   // C3 upward

/* śruti drone: a tanpura-like cycle of four plucks, Pa (or Ma) · Sa · Sa · low Sa */
var drone = { on:false, timer:null, next:0, step:0, out:null, wave:null };
function tanpuraWave(c){
  var n = 32, re = new Float32Array(n), im = new Float32Array(n);
  for (var k = 1; k < n; k++) im[k] = (1 / Math.pow(k, 0.85)) * (k > 4 && k < 14 ? 1.35 : 1);  // bright, buzzy upper partials
  return c.createPeriodicWave(re, im);
}
function pluck(t, f){
  var c = ac(), g = c.createGain(), lp = c.createBiquadFilter();
  lp.type = "lowpass"; lp.Q.value = 0.7;
  lp.frequency.setValueAtTime(Math.min(f * 16, 9000), t); lp.frequency.exponentialRampToValueAtTime(f * 4, t + 3.2);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.6);
  [1, 1.0018].forEach(function(det){
    var o = c.createOscillator(); o.setPeriodicWave(drone.wave); o.frequency.value = f * det;
    o.connect(lp); o.start(t); o.stop(t + 4.7);
  });
  lp.connect(g); g.connect(drone.out);
}
function droneTick(){
  var c = ac();
  while (drone.next < c.currentTime + 0.25) {
    var sa = saFreq(), first = S.settings.first === "ma" ? sa * 2 / 3 : sa * 0.75;
    var seq = [first, sa, sa, sa / 2], i = drone.step % 4;
    pluck(drone.next, seq[i]);
    drone.next += (i === 3 ? 1.7 : 1.05); drone.step++;
  }
}
function droneStart(){
  if (drone.on) return; var c = ac();
  drone.out = c.createGain(); drone.out.gain.value = S.settings.drone; drone.out.connect(c.destination);
  drone.wave = drone.wave || tanpuraWave(c);
  drone.next = c.currentTime + 0.05; drone.step = 0; drone.on = true;
  droneTick(); drone.timer = setInterval(droneTick, 90); paintDrone();
}
function droneStop(){
  if (!drone.on) return; var c = ac(), out = drone.out;
  clearInterval(drone.timer); drone.on = false;
  out.gain.setTargetAtTime(0, c.currentTime, 0.25); setTimeout(function(){ try { out.disconnect(); } catch(e) {} }, 1600);
  paintDrone();
}
function droneRetune(){ if (drone.on) { droneStop(); setTimeout(droneStart, 60); } }
function paintDrone(){
  $$("[data-drone-btn]").forEach(function(b){ b.classList.toggle("on", drone.on); b.setAttribute("aria-pressed", drone.on);
    b.textContent = drone.on ? "Stop the drone" : "Play the drone"; });
  $$("[data-drone-chk]").forEach(function(c){ c.checked = drone.on; });
}

/* tāla keeper with kriyā (clap, fingers, wave) and kāla (1, 2 or 3 swaras a beat) */
var TALAS = {
  adi:    { name:"Ādi tāla", sub:"Laghu (4) + drutam (2) + drutam (2)",
            k:["sam","f","f","f","clap","wave","clap","wave"],
            l:["Clap","Little","Ring","Middle","Clap","Wave","Clap","Wave"], sep:[4,6] },
  rupaka: { name:"Rūpaka tāla", sub:"Drutam (2) + laghu (4)",
            k:["sam","wave","clap","f","f","f"],
            l:["Clap","Wave","Clap","Little","Ring","Middle"], sep:[2] }
};
var tala = { on:false, timer:null, next:0, beat:0, sub:0, q:[], raf:0 };
function click(t, kind){
  var c = ac(), o = c.createOscillator(), g = c.createGain();
  var f = { sam:1568, clap:1175, f:880, wave:880, sub:587 }[kind], v = kind === "sub" ? 0.12 : kind === "sam" ? 0.55 : 0.38;
  o.type = kind === "sub" ? "sine" : "triangle"; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === "sub" ? 0.05 : 0.09));
  o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.12);
}
function talaTick(){
  var c = ac(), T = TALAS[S.settings.tala], spb = 60 / S.settings.tempo, kala = S.settings.kala;
  while (tala.next < c.currentTime + 0.12) {
    if (tala.sub === 0) { click(tala.next, T.k[tala.beat]); tala.q.push({ t:tala.next, b:tala.beat }); }
    else click(tala.next, "sub");
    tala.next += spb / kala; tala.sub++;
    if (tala.sub >= kala) { tala.sub = 0; tala.beat = (tala.beat + 1) % T.k.length; }
  }
}
function talaDraw(){
  if (!tala.on) return; var now = ac().currentTime, cur = null;
  while (tala.q.length && tala.q[0].t <= now) cur = tala.q.shift();
  if (cur) $$(".beat").forEach(function(el, i){ el.classList.toggle("on", i === cur.b); });
  tala.raf = requestAnimationFrame(talaDraw);
}
function talaStart(){
  if (tala.on) return; var c = ac();
  tala.on = true; tala.beat = 0; tala.sub = 0; tala.q = []; tala.next = c.currentTime + 0.08;
  talaTick(); tala.timer = setInterval(talaTick, 25); tala.raf = requestAnimationFrame(talaDraw); paintTala();
}
function talaStop(){ tala.on = false; clearInterval(tala.timer); cancelAnimationFrame(tala.raf); $$(".beat").forEach(function(el){ el.classList.remove("on"); }); paintTala(); }
function paintTala(){ $$("[data-tala-btn]").forEach(function(b){ b.classList.toggle("on", tala.on); b.setAttribute("aria-pressed", tala.on);
  b.textContent = tala.on ? "Stop" : "Start the tāla"; }); }

function bell(){ try { var c = ac(), t = c.currentTime;
  [523.25, 784, 1046.5].forEach(function(f, i){ var o = c.createOscillator(), g = c.createGain(); o.type = "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + i * 0.18); g.gain.exponentialRampToValueAtTime(0.25, t + i * 0.18 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 1.6);
    o.connect(g); g.connect(c.destination); o.start(t + i * 0.18); o.stop(t + i * 0.18 + 1.7); }); } catch(e) {} }

/* ------------------------------------------------------------------ the path */
function allLessons(){ var a = []; PATH.forEach(function(g){ g.items.forEach(function(it){ a.push({ id:it[0], title:it[1], group:g }); }); }); return a; }
function nextLesson(){
  var p = myPath(), a = allLessons().filter(function(x){ return x.group.id !== "voice"; });
  return a.filter(function(x){ return p[x.id] === 1; })[0] || a.filter(function(x){ return p[x.id] !== 2; })[0] || null;
}
function pathCounts(){ var p = myPath(), a = allLessons(), d = 0; a.forEach(function(x){ if (p[x.id] === 2) d++; }); return { done:d, all:a.length }; }

/* ------------------------------------------------------------------ session engine */
var sess = null, sessTimer = null;
function minsFor(kind){ return (S.mins[S.current] && S.mins[S.current][kind]) || FORMAT[kind].map(function(s){ return s.min; }); }
function newSession(){
  var L = me(), kind = L.kind;
  sess = { kind:kind, mins:minsFor(kind).slice(), idx:-1, running:false, last:0, stageMs:[], belled:{}, checks:{},
           lesson: (nextLesson() || {}).id || "", song:"", startedAt:null };
}
function stageMs(i){ return sess.stageMs[i] || 0; }
function totalMs(){ return sess.stageMs.reduce(function(a, b){ return a + (b || 0); }, 0); }
function tick(){
  if (!sess || !sess.running) return;
  var now = Date.now(); sess.stageMs[sess.idx] = stageMs(sess.idx) + (now - sess.last); sess.last = now;
  var lim = sess.mins[sess.idx] * 60000;
  if (stageMs(sess.idx) >= lim && !sess.belled[sess.idx]) { sess.belled[sess.idx] = true; bell();
    toast(sess.idx < FORMAT[sess.kind].length - 1 ? "Time for the next stage" : "Time to close the session"); }
  paintClock();
}
function sessGo(){ if (sess.idx < 0) { sess.idx = 0; sess.startedAt = new Date(); }
  sess.running = true; sess.last = Date.now(); clearInterval(sessTimer); sessTimer = setInterval(tick, 250);
  if (S.settings.droneInSession) droneStart(); renderSession(); }
function sessPause(){ tick(); sess.running = false; clearInterval(sessTimer); renderSession(); }
function sessNext(){ tick(); if (sess.idx < FORMAT[sess.kind].length - 1) { sess.idx++; sess.last = Date.now(); renderSession(); } else sessEnd(); }
function sessEnd(){ tick(); sess.running = false; clearInterval(sessTimer); sess.idx = FORMAT[sess.kind].length; droneStop(); renderSession(); }

function paintClock(){
  var el = $("#clock"); if (!el || !sess || sess.idx < 0 || sess.idx >= FORMAT[sess.kind].length) return;
  var ms = stageMs(sess.idx), lim = sess.mins[sess.idx] * 60000, frac = Math.min(1, ms / lim), C = 2 * Math.PI * 100;
  $(".arc", el).style.strokeDashoffset = C * (1 - frac);
  $(".tm", el).textContent = mmss(ms);
  el.classList.toggle("over", ms >= lim);
  $(".tot").textContent = "Session " + mmss(totalMs());
}

function lessonOptions(sel){
  var p = myPath();
  return PATH.filter(function(g){ return g.id !== "voice"; }).map(function(g){
    return '<optgroup label="' + esc(g.title) + '">' + g.items.map(function(it){
      return '<option value="' + it[0] + '"' + (it[0] === sel ? " selected" : "") + '>' + esc(it[1]) + (p[it[0]] === 2 ? " ✓" : "") + '</option>'; }).join("") + '</optgroup>';
  }).join("");
}
function songOptions(sel, forms){
  var list = mySongs().filter(function(s){ return !forms || forms.indexOf(s.form) >= 0; });
  return '<option value="">— choose a song —</option>' + list.map(function(s){
    return '<option value="' + s.id + '"' + (s.id === sel ? " selected" : "") + '>' + esc(s.title) + ' · ' + esc(s.form) + '</option>'; }).join("");
}
function songTitle(id){ var s = mySongs().filter(function(x){ return x.id === id; })[0]; return s ? s.title : ""; }
function lessonTitle(id){ var x = allLessons().filter(function(l){ return l.id === id; })[0]; return x ? x.title : ""; }

function renderSession(){
  var el = $("#t-session"), L = me(); if (!L) return;
  if (!sess || sess.kind !== L.kind || sess.owner !== L.id) { newSession(); sess.owner = L.id; }
  var F = FORMAT[sess.kind], h = "";
  h += '<header class="a-head"><h1 lang="sa">अभ्यासः</h1><p class="iast">Abhyāsa · today’s practice</p>' +
       '<p class="sub">' + (sess.kind === "child" ? "Voice warm-up, the day’s lesson, then one bhajan to close, as in class."
                                                    : "Breathing for the first few minutes, then a song, as in class.") + '</p></header>';

  if (sess.idx < 0) {                                       // plan
    h += '<ol class="stages">' + F.map(function(s, i){
      return '<li class="stage"><span class="n" lang="sa">' + DEVA_NUM[i] + '</span><div><h3>' + esc(s.title) + '</h3><p>' + esc(s.hint) + '</p></div>' +
        '<div class="mins" aria-label="Minutes for ' + esc(s.title) + '"><button type="button" data-m="' + i + '" data-d="-1" aria-label="Less">−</button>' +
        '<b>' + sess.mins[i] + 'm</b><button type="button" data-m="' + i + '" data-d="1" aria-label="More">+</button></div></li>'; }).join("") + '</ol>';
    if (sess.kind === "child") {
      h += '<div class="panel"><label class="fld">Today’s lesson<select id="sLesson">' + lessonOptions(sess.lesson) + '</select></label>' +
           '<label class="fld">Closing bhajan<select id="sSong">' + songOptions(sess.song, ["Bhajan","Devaranama","Keertana","Kriti"]) + '</select></label>' +
           (mySongs().length ? "" : '<p class="fine">Add bhajans under Songs to choose one here.</p>') + '</div>';
    } else {
      h += '<div class="panel"><label class="fld">Today’s song<select id="sSong">' + songOptions(sess.song) + '</select></label>' +
           (mySongs().length ? "" : '<p class="fine">Add the songs you are learning under Songs to choose one here.</p>') + '</div>';
    }
    h += '<div class="ctl"><label class="pill-toggle"><input type="checkbox" id="sDrone"' + (S.settings.droneInSession ? " checked" : "") + '> Śruti drone during the session (' + NOTES[S.settings.shruti][0] + ' · ' + NOTES[S.settings.shruti][1] + ')</label></div>' +
         '<button class="btn solid wide" type="button" id="sGo">Begin the session</button>';
  } else if (sess.idx < F.length) {                         // running
    var s = F[sess.idx], what = "";
    if (s.key === "lesson") what = lessonTitle(sess.lesson);
    if (s.key === "bhajan" || s.key === "song") what = songTitle(sess.song);
    h += '<ol class="stages">' + F.map(function(x, i){
      return '<li class="stage' + (i === sess.idx ? " now" : i < sess.idx ? " done" : "") + '"><span class="n" lang="sa">' + DEVA_NUM[i] + '</span><div><h3>' + esc(x.title) + '</h3><p>' + sess.mins[i] + ' min</p></div><span></span></li>'; }).join("") + '</ol>';
    h += '<div class="panel now-card"><div class="clock" id="clock"><svg viewBox="0 0 220 220" aria-hidden="true"><circle class="trk" cx="110" cy="110" r="100"/>' +
         '<circle class="arc" cx="110" cy="110" r="100" stroke-dasharray="' + (2 * Math.PI * 100) + '" stroke-dashoffset="' + (2 * Math.PI * 100) + '"/></svg>' +
         '<div class="in"><div class="st">' + esc(s.title) + '</div><div class="tm">0:00</div><div class="of">of ' + sess.mins[sess.idx] + ' min</div></div></div>' +
         (what ? '<p class="what"><b>' + esc(what) + '</b></p>' : "") + '<p class="fine tot">Session 0:00</p>';
    if (s.checks) h += '<ul class="checks">' + s.checks.map(function(c, i){ return '<li><label><input type="checkbox" data-c="' + i + '"' + (sess.checks[i] ? " checked" : "") + '> ' + esc(c) + '</label></li>'; }).join("") + '</ul>';
    if (s.key === "lesson") h += '<div class="row c" style="margin-top:12px"><button class="btn sm" type="button" id="sLearnt">' + (myPath()[sess.lesson] === 2 ? "Learnt ✓" : "Mark this lesson learnt") + '</button></div>';
    h += '<div class="ctl"><button class="btn" type="button" id="sPause">' + (sess.running ? "Pause" : "Resume") + '</button>' +
         '<button class="btn solid" type="button" id="sNext">' + (sess.idx < F.length - 1 ? "Next: " + esc(F[sess.idx + 1].title) : "Finish") + '</button></div>' +
         '<div class="ctl"><label class="pill-toggle"><input type="checkbox" data-drone-chk' + (drone.on ? " checked" : "") + '> Śruti drone</label>' +
         '<button class="linkbtn" type="button" id="sStop">End now</button></div></div>';
  } else {                                                  // done
    var m = Math.max(1, Math.round(totalMs() / 60000)), bits = [];
    if (sess.kind === "child") { if (sess.lesson) bits.push(lessonTitle(sess.lesson)); if (sess.song) bits.push(songTitle(sess.song)); }
    else if (sess.song) bits.push(songTitle(sess.song));
    h += '<div class="panel hi now-card"><h2>Well sung</h2><p class="what">' + m + ' minute' + (m > 1 ? "s" : "") + ' of practice' + (bits.length ? ": " + esc(bits.join(" · ")) : "") + '.</p>' +
         '<button class="btn solid wide" type="button" id="sSave">Save to the practice log</button>' +
         '<button class="linkbtn" type="button" id="sDiscard" style="margin-top:8px">Discard</button></div>';
    sess.summary = { min:m, what:bits.join(" · ") };
  }
  el.innerHTML = h; paintClock();
}

/* ------------------------------------------------------------------ path tab */
function renderPath(){
  var p = myPath(), c = pathCounts(), L = me(), h = "";
  h += '<header class="a-head"><h1 lang="sa">पाठक्रमः</h1><p class="iast">Pāṭhakrama · the learning path</p>' +
       '<p class="sub">In the traditional order. Tap a lesson once when it is being learnt, again when it is learnt.</p></header>';
  h += '<div class="panel"><div class="row" style="justify-content:space-between"><b>' + esc(L.name) + '</b><span class="fine" style="margin:0">' + c.done + ' of ' + c.all + ' learnt</span></div>' +
       '<div class="prog-bar"><i style="width:' + Math.round(100 * c.done / c.all) + '%"></i></div>' +
       '<div class="legend"><span><i class="dot"></i>Not yet</span><span><i class="dot d1"></i>Learning</span><span><i class="dot d2"></i>Learnt</span></div></div>';
  PATH.forEach(function(g, gi){
    var d = g.items.filter(function(it){ return p[it[0]] === 2; }).length;
    h += '<div class="group"><div class="group-h"><span class="gn">' + (gi + 1) + '</span><h3>' + esc(g.title) + '</h3><small>' + (g.note ? g.note + " · " : "") + d + '/' + g.items.length + '</small></div>' +
         '<div class="lessons' + (g.count ? "" : " wide") + '">' + g.items.map(function(it){
           var lab = g.count ? g.title.split(" ")[0] + " " + it[0].split("-")[1] : it[1];
           return '<button type="button" class="lesson" data-l="' + it[0] + '" data-s="' + (p[it[0]] || 0) + '" title="' + esc(it[1]) + '"><span class="dot"></span>' + esc(lab) + '</button>'; }).join("") +
         '</div></div>';
  });
  h += '<p class="fine" style="text-align:center;margin-top:20px">Children who practise consistently move steadily up to the alankāras, learning each lesson in turn.</p>';
  $("#t-path").innerHTML = h;
}

/* ------------------------------------------------------------------ practice tab */
function renderPractice(){
  var log = myLog().slice().sort(function(a, b){ return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  var byDay = {}; log.forEach(function(e){ byDay[e.date] = (byDay[e.date] || 0) + (+e.min || 0); });
  var t = new Date(); t.setHours(0, 0, 0, 0);
  // streak: consecutive days ending today (or yesterday, if today is not yet done)
  var streak = 0, d = byDay[dkey(t)] ? t : addDays(t, -1);
  while (byDay[dkey(d)]) { streak++; d = addDays(d, -1); }
  var dow = (t.getDay() + 6) % 7, mon = addDays(t, -dow), wDays = 0, wMin = 0;
  for (var i = 0; i < 7; i++) { var k = dkey(addDays(mon, i)); if (byDay[k]) { wDays++; wMin += byDay[k]; } }
  var h = '<header class="a-head"><h1 lang="sa">साधना</h1><p class="iast">Sādhanā · practice at home</p>' +
          '<p class="sub">A little every day. Each session saved here, or added by hand, shows on the calendar.</p></header>';
  h += '<div class="stats"><div class="stat"><b>' + streak + '</b><span>day' + (streak === 1 ? "" : "s") + ' in a row</span></div>' +
       '<div class="stat"><b>' + wDays + '<small style="font-size:.9rem;color:var(--soft)">/7</small></b><span>days this week</span></div>' +
       '<div class="stat"><b>' + wMin + '</b><span>minutes this week</span></div></div>';
  if (log.length) {
    var gap = Math.round((t - parseD(log[0].date)) / 864e5);
    if (gap >= 2) h += '<p class="nudge">Last practice was ' + gap + ' days ago. When practice is skipped, the shruti and the last lesson begin to slip. Even ten minutes today holds them.</p>';
  }
  // five weeks, Monday first
  var start = addDays(mon, -28);
  h += '<h2 class="h">Last five weeks <small>darker = longer</small></h2><div class="heat">' +
       ["M","T","W","T","F","S","S"].map(function(x){ return '<span class="dn">' + x + '</span>'; }).join("");
  for (var j = 0; j < 35; j++) {
    var day = addDays(start, j), key = dkey(day), m = byDay[key] || 0, cls = "";
    if (day > t) cls = "fut"; else if (m >= 30) cls = "l3"; else if (m >= 15) cls = "l2"; else if (m > 0) cls = "l1";
    if (key === dkey(t)) cls += " today";
    h += '<i class="' + cls + '" title="' + esc(niceDate(key)) + (m ? " · " + m + " min" : "") + '">' + day.getDate() + '</i>';
  }
  h += '</div><button class="btn wide" type="button" id="pAdd">Add practice by hand</button>';
  h += '<h2 class="h">Practice log <small>' + log.length + ' entr' + (log.length === 1 ? "y" : "ies") + '</small></h2>';
  if (!log.length) h += '<p class="empty">Nothing yet. Finish a session, or add today’s practice by hand.</p>';
  else h += '<ul class="log">' + log.slice(0, 40).map(function(e){
    return '<li><span class="d">' + esc(niceDate(e.date)) + '</span><span>' + esc(e.what || "Practice") + '</span><span class="m">' + (+e.min || 0) + 'm</span>' +
           '<button class="x" type="button" data-del-log="' + e.id + '" aria-label="Delete this entry">×</button></li>'; }).join("") + '</ul>';
  $("#t-practice").innerHTML = h;
}

/* ------------------------------------------------------------------ songs tab */
var songFilter = "All";
function isAudio(u){ return /\.(mp3|m4a|aac|ogg|oga|wav|opus|webm)(\?|#|$)/i.test(u || ""); }
function safeUrl(u){ return /^https?:\/\//i.test(u || "") ? u : ""; }
function renderSongs(){
  var list = mySongs(), forms = ["All"].concat(FORMS.filter(function(f){ return list.some(function(s){ return s.form === f; }); }));
  if (forms.indexOf(songFilter) < 0) songFilter = "All";
  var shown = list.filter(function(s){ return songFilter === "All" || s.form === songFilter; });
  var h = '<header class="a-head"><h1 lang="sa">गीतानि</h1><p class="iast">Gītāni · songs and recordings</p>' +
          '<p class="sub">Kritis, keertanas, devaranamas, bhajans and more, with the recording sent after class.</p></header>';
  h += '<button class="btn solid wide" type="button" id="gAdd">Add a song</button>';
  if (list.length) h += '<div class="chips">' + forms.map(function(f){ return '<button type="button" class="chip" data-f="' + esc(f) + '" aria-pressed="' + (f === songFilter) + '">' + esc(f) + '</button>'; }).join("") + '</div>';
  if (!list.length) h += '<p class="empty">No songs yet. Add each kriti, bhajan or shloka as it is taught, with the link to its recording.</p>';
  h += '<ul class="songs">' + shown.map(function(s){
    var url = safeUrl(s.link), st = s.status === "learnt" ? '<span class="tag d">Learnt</span>' : '<span class="tag l">Learning</span>';
    return '<li class="song"><div class="top"><div style="flex:1"><h3>' + esc(s.title) + '</h3><p class="meta">' + esc([s.form, s.raga].filter(Boolean).join(" · ")) + '</p></div>' + st + '</div>' +
      (s.notes ? '<p class="notes">' + esc(s.notes) + '</p>' : "") +
      (url && isAudio(url) ? '<audio controls preload="none" src="' + esc(url) + '"></audio>' : "") +
      '<div class="acts">' + (url && !isAudio(url) ? '<a class="btn sm" href="' + esc(url) + '" target="_blank" rel="noopener">Open recording</a>' : "") +
      '<button class="btn sm" type="button" data-toggle-song="' + s.id + '">' + (s.status === "learnt" ? "Still learning" : "Mark learnt") + '</button>' +
      '<button class="btn sm" type="button" data-edit-song="' + s.id + '">Edit</button></div></li>'; }).join("") + '</ul>';
  $("#t-songs").innerHTML = h;
}

/* ------------------------------------------------------------------ tools tab */
function renderTools(){
  var T = TALAS[S.settings.tala], h = '<header class="a-head"><h1 lang="sa">श्रुतिः · तालः</h1><p class="iast">Śruti · Tāla</p>' +
      '<p class="sub">A drone to hold the shruti, and a tāla keeper for varase in three speeds.</p></header>';
  h += '<div class="panel tool"><h2>Śruti drone <span lang="sa">तम्बूरा</span></h2>' +
       '<p class="fine" style="margin:0">Choose Sa (kaṭṭai / pitch number shown under each note)</p><div class="pitches">' +
       NOTES.map(function(n, i){ return '<button type="button" class="pitch" data-p="' + i + '" aria-pressed="' + (i === S.settings.shruti) + '"><b>' + n[0] + '</b><small>' + n[1] + '</small></button>'; }).join("") + '</div>' +
       '<fieldset class="seg"><legend>First string</legend>' +
       '<label><input type="radio" name="first" value="pa"' + (S.settings.first !== "ma" ? " checked" : "") + '><span>Pa</span></label>' +
       '<label><input type="radio" name="first" value="ma"' + (S.settings.first === "ma" ? " checked" : "") + '><span>Ma (rāgas without Pa)</span></label></fieldset>' +
       '<div class="range"><span>Volume</span><input type="range" id="dVol" min="0.1" max="1" step="0.05" value="' + S.settings.drone + '"></div>' +
       '<button class="btn big-toggle" type="button" data-drone-btn aria-pressed="false">Play the drone</button></div>';
  h += '<div class="panel tool"><h2>Tāla keeper <span lang="sa">तालः</span></h2>' +
       '<fieldset class="seg" style="margin-top:0"><legend>Tāla</legend>' + Object.keys(TALAS).map(function(k){
         return '<label><input type="radio" name="tala" value="' + k + '"' + (k === S.settings.tala ? " checked" : "") + '><span>' + TALAS[k].name + '</span></label>'; }).join("") + '</fieldset>' +
       '<p class="fine">' + esc(T.sub) + '</p>' +
       '<div class="beats" style="grid-template-columns:repeat(' + T.k.length + ',minmax(0,1fr))">' + T.l.map(function(l, i){
         return '<div class="beat' + (T.sep.indexOf(i) >= 0 ? " sep" : "") + '"><b>' + (i + 1) + '</b><small>' + l + '</small></div>'; }).join("") + '</div>' +
       '<fieldset class="seg"><legend>Kāla · swaras per beat</legend>' + [1, 2, 3].map(function(k){
         return '<label><input type="radio" name="kala" value="' + k + '"' + (k === S.settings.kala ? " checked" : "") + '><span>' + ["First","Second","Third"][k - 1] + ' speed</span></label>'; }).join("") + '</fieldset>' +
       '<div class="range"><span>Tempo</span><input type="range" id="tTempo" min="30" max="160" step="1" value="' + S.settings.tempo + '"><output id="tOut">' + S.settings.tempo + ' bpm</output></div>' +
       '<button class="btn big-toggle" type="button" data-tala-btn aria-pressed="false">Start the tāla</button></div>';
  $("#t-tools").innerHTML = h; paintDrone(); paintTala();
}

/* ------------------------------------------------------------------ dialogs */
var dlg = $("#dlg"), dlgForm = $("#dlgForm"), dlgOk = null;
function openDlg(html, onOk){ dlgForm.innerHTML = html; dlgOk = onOk; if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  var f = $("input:not([type=hidden]),select,textarea", dlgForm); if (f) f.focus(); }
function closeDlg(){ if (dlg.close) dlg.close(); else dlg.removeAttribute("open"); }
dlgForm.addEventListener("submit", function(e){
  var btn = e.submitter; if (btn && btn.value === "cancel") return;
  if (dlgOk) { e.preventDefault(); if (dlgOk(new FormData(dlgForm), btn) !== false) closeDlg(); }
});

function learnerDlg(){
  var h = '<h2 id="dlgTitle">Learners</h2><ul class="dl-list">' + S.learners.map(function(l){
    return '<li><button type="button" class="pick" data-pick="' + l.id + '" aria-current="' + (l.id === S.current) + '">' + esc(l.name) + '<small>' + (l.kind === "child" ? "child" : "adult") + '</small></button>' +
           '<button type="button" class="x" data-rm="' + l.id + '" aria-label="Remove ' + esc(l.name) + '">×</button></li>'; }).join("") + '</ul>' +
    '<label class="fld">Add a learner<input name="name" maxlength="40" autocomplete="off" placeholder="Name"></label>' +
    '<fieldset class="seg"><label><input type="radio" name="kind" value="child" checked><span>Child</span></label><label><input type="radio" name="kind" value="adult"><span>Adult</span></label></fieldset>' +
    '<div class="row end" style="margin-top:14px"><button class="btn sm" value="cancel">Close</button><button class="btn sm solid" value="add">Add</button></div>' +
    '<p class="fine">Backup: <button type="button" class="linkbtn" id="exp">save a copy</button> · <button type="button" class="linkbtn" id="imp">restore from a copy</button>' +
    '<input type="file" id="impFile" accept="application/json,.json" hidden></p>' +
    '<p class="fine">Everything stays on this device. Save a copy now and then, or to move to another phone.</p>';
  openDlg(h, function(fd){ var n = String(fd.get("name") || "").trim(); if (!n) { toast("Type a name to add"); return false; }
    addLearner(n, fd.get("kind")); });
}
function addLearner(name, kind){ var l = { id:uid(), name:name, kind:kind === "adult" ? "adult" : "child", created:today() };
  S.learners.push(l); S.current = l.id; save(); sess = null; boot(); toast("Welcome, " + name); }

function logDlg(){
  openDlg('<h2 id="dlgTitle">Add practice</h2><div class="two-f"><label class="fld">Date<input type="date" name="date" required value="' + today() + '" max="' + today() + '"></label>' +
    '<label class="fld">Minutes<input type="number" name="min" required min="1" max="300" value="15" inputmode="numeric"></label></div>' +
    '<label class="fld">What was practised<input name="what" maxlength="80" placeholder="e.g. Sarali varase 5, bhajan"></label>' +
    '<div class="row end" style="margin-top:14px"><button class="btn sm" value="cancel" formnovalidate>Cancel</button><button class="btn sm solid" value="ok">Add</button></div>',
    function(fd){ myLog().push({ id:uid(), date:String(fd.get("date")), min:Math.max(1, Math.min(300, +fd.get("min") || 0)), what:String(fd.get("what") || "").trim(), src:"hand" });
      save(); renderPractice(); toast("Added to the log"); });
}

function songDlg(id){
  var s = mySongs().filter(function(x){ return x.id === id; })[0] || { form:"Bhajan", status:"learning" };
  openDlg('<h2 id="dlgTitle">' + (id ? "Edit song" : "Add a song") + '</h2>' +
    '<label class="fld">Title<input name="title" required maxlength="90" value="' + esc(s.title) + '"></label>' +
    '<div class="two-f"><label class="fld">Form<select name="form">' + FORMS.map(function(f){ return '<option' + (f === s.form ? " selected" : "") + '>' + f + '</option>'; }).join("") + '</select></label>' +
    '<label class="fld">Rāga · tāla<input name="raga" maxlength="60" value="' + esc(s.raga) + '" placeholder="optional"></label></div>' +
    '<label class="fld">Recording link<input name="link" type="url" maxlength="400" value="' + esc(s.link) + '" placeholder="https://…  (audio, video or Drive link)"></label>' +
    '<label class="fld">Notes<textarea name="notes" rows="2" maxlength="400" placeholder="Words to watch, which line to practise…">' + esc(s.notes) + '</textarea></label>' +
    '<fieldset class="seg"><label><input type="radio" name="status" value="learning"' + (s.status !== "learnt" ? " checked" : "") + '><span>Learning</span></label>' +
    '<label><input type="radio" name="status" value="learnt"' + (s.status === "learnt" ? " checked" : "") + '><span>Learnt</span></label></fieldset>' +
    '<div class="row end" style="margin-top:14px">' + (id ? '<button class="btn sm" value="delete" formnovalidate style="margin-right:auto">Delete</button>' : "") +
    '<button class="btn sm" value="cancel" formnovalidate>Cancel</button><button class="btn sm solid" value="ok">Save</button></div>',
    function(fd, btn){
      var list = mySongs();
      if (btn && btn.value === "delete") { if (!confirm("Delete “" + s.title + "”?")) return false;
        S.songs[S.current] = list.filter(function(x){ return x.id !== id; }); save(); renderSongs(); return; }
      var rec = { id:id || uid(), title:String(fd.get("title")).trim(), form:String(fd.get("form")), raga:String(fd.get("raga") || "").trim(),
                  link:String(fd.get("link") || "").trim(), notes:String(fd.get("notes") || "").trim(), status:String(fd.get("status")), added:s.added || today() };
      if (id) S.songs[S.current] = list.map(function(x){ return x.id === id ? rec : x; }); else list.push(rec);
      save(); renderSongs(); toast(id ? "Saved" : "Song added");
    });
}

/* backup */
function exportData(){
  var blob = new Blob([JSON.stringify(S, null, 1)], { type:"application/json" }), a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "kalakriti-backup-" + today() + ".json"; document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function importData(file){
  var r = new FileReader();
  r.onload = function(){ try { var d = JSON.parse(r.result); if (!d || d.v !== 1 || !Array.isArray(d.learners)) throw 0;
      if (!confirm("Replace what is on this device with this copy (" + d.learners.length + " learner" + (d.learners.length === 1 ? "" : "s") + ")?")) return;
      localStorage.setItem(KEY, JSON.stringify(d)); S = load(); sess = null; closeDlg(); boot(); toast("Restored");
    } catch(e) { toast("That file is not a Kalākṛti copy"); } };
  r.readAsText(file);
}

/* ------------------------------------------------------------------ tabs and events */
var TABS = ["session","path","practice","songs","tools"], cur = "session";
function show(tab){
  cur = tab; $$(".tab").forEach(function(t){ t.hidden = t.id !== "t-" + tab; });
  $$("#tabbar button").forEach(function(b){ if (b.dataset.tab === tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  ({ session:renderSession, path:renderPath, practice:renderPractice, songs:renderSongs, tools:renderTools })[tab]();
  try { history.replaceState(null, "", "#" + tab); } catch(e) {}
  window.scrollTo(0, 0);
}
function boot(){
  var L = me(); if (!L && S.learners.length) { S.current = S.learners[0].id; L = me(); save(); }
  $("#whoBtn").hidden = !L; $("#tabbar").hidden = !L;
  if (!L) { $$(".tab").forEach(function(t){ t.hidden = t.id !== "t-welcome"; }); return; }
  $("#whoName").textContent = L.name;
  var h = (location.hash || "").slice(1); show(TABS.indexOf(h) >= 0 ? h : cur);
}

$("#welcomeForm").addEventListener("submit", function(e){ e.preventDefault(); var fd = new FormData(e.target);
  var n = String(fd.get("name") || "").trim(); if (n) addLearner(n, fd.get("kind")); });
$("#whoBtn").addEventListener("click", learnerDlg);
$("#tabbar").addEventListener("click", function(e){ var b = e.target.closest("button[data-tab]"); if (b) show(b.dataset.tab); });

document.addEventListener("click", function(e){
  var t = e.target, b;
  // learners dialog
  if ((b = t.closest("[data-pick]"))) { S.current = b.dataset.pick; save(); sess = null; closeDlg(); boot(); return; }
  if ((b = t.closest("[data-rm]"))) { var l = S.learners.filter(function(x){ return x.id === b.dataset.rm; })[0];
    if (l && confirm("Remove " + l.name + " and their path, practice log and songs from this device?")) {
      S.learners = S.learners.filter(function(x){ return x.id !== l.id; }); delete S.path[l.id]; delete S.log[l.id]; delete S.songs[l.id]; delete S.mins[l.id];
      if (S.current === l.id) { S.current = S.learners.length ? S.learners[0].id : null; sess = null; } save(); closeDlg(); boot(); } return; }
  if (t.id === "exp") { exportData(); return; }
  if (t.id === "imp") { $("#impFile").click(); return; }
  // session
  if ((b = t.closest("[data-m]"))) { var i = +b.dataset.m, st = FORMAT[sess.kind][i];
    sess.mins[i] = Math.max(st.lo, Math.min(st.hi, sess.mins[i] + (+b.dataset.d)));
    (S.mins[S.current] = S.mins[S.current] || {})[sess.kind] = sess.mins.slice(); save(); renderSession(); return; }
  if (t.id === "sGo") { ac(); sessGo(); return; }
  if (t.id === "sPause") { sess.running ? sessPause() : sessGo(); return; }
  if (t.id === "sNext") { sessNext(); return; }
  if (t.id === "sStop") { if (confirm("End the session now?")) sessEnd(); return; }
  if (t.id === "sLearnt") { myPath()[sess.lesson] = 2; save(); toast(lessonTitle(sess.lesson) + " learnt"); renderSession(); return; }
  if (t.id === "sSave") { myLog().push({ id:uid(), date:today(), min:sess.summary.min, what:sess.summary.what, src:"session" }); save();
    sess = null; toast("Saved to the practice log"); show("practice"); return; }
  if (t.id === "sDiscard") { sess = null; renderSession(); return; }
  // path
  if ((b = t.closest("[data-l]"))) { var p = myPath(), id = b.dataset.l, s = ((p[id] || 0) + 1) % 3;
    if (s) p[id] = s; else delete p[id]; save(); renderPath(); return; }
  // practice
  if (t.id === "pAdd") { logDlg(); return; }
  if ((b = t.closest("[data-del-log]"))) { if (confirm("Delete this entry?")) { S.log[S.current] = myLog().filter(function(x){ return x.id !== b.dataset.delLog; }); save(); renderPractice(); } return; }
  // songs
  if (t.id === "gAdd") { songDlg(null); return; }
  if ((b = t.closest("[data-edit-song]"))) { songDlg(b.dataset.editSong); return; }
  if ((b = t.closest("[data-toggle-song]"))) { mySongs().forEach(function(x){ if (x.id === b.dataset.toggleSong) x.status = x.status === "learnt" ? "learning" : "learnt"; }); save(); renderSongs(); return; }
  if ((b = t.closest("[data-f]"))) { songFilter = b.dataset.f; renderSongs(); return; }
  // tools
  if ((b = t.closest("[data-p]"))) { S.settings.shruti = +b.dataset.p; save(); $$(".pitch").forEach(function(x){ x.setAttribute("aria-pressed", x === b); }); droneRetune(); return; }
  if (t.closest("[data-drone-btn]")) { drone.on ? droneStop() : droneStart(); return; }
  if (t.closest("[data-tala-btn]")) { tala.on ? talaStop() : talaStart(); return; }
});
document.addEventListener("change", function(e){
  var t = e.target;
  if (t.id === "sLesson") { sess.lesson = t.value; return; }
  if (t.id === "sSong") { sess.song = t.value; return; }
  if (t.id === "sDrone") { S.settings.droneInSession = t.checked; save(); return; }
  if (t.matches("[data-drone-chk]")) { t.checked ? droneStart() : droneStop(); return; }
  if (t.matches("[data-c]")) { sess.checks[t.dataset.c] = t.checked; return; }
  if (t.id === "impFile" && t.files[0]) { importData(t.files[0]); return; }
  if (t.name === "first") { S.settings.first = t.value; save(); droneRetune(); return; }
  if (t.name === "tala") { var was = tala.on; talaStop(); S.settings.tala = t.value; save(); renderTools(); if (was) talaStart(); return; }
  if (t.name === "kala") { S.settings.kala = +t.value; save(); return; }
});
document.addEventListener("input", function(e){
  var t = e.target;
  if (t.id === "dVol") { S.settings.drone = +t.value; if (drone.out) drone.out.gain.setTargetAtTime(S.settings.drone, ac().currentTime, 0.05); save(); }
  if (t.id === "tTempo") { S.settings.tempo = +t.value; $("#tOut").textContent = t.value + " bpm"; save(); }
});
document.addEventListener("visibilitychange", function(){ if (!document.hidden && sess && sess.running) tick(); });

boot();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(function(){});
})();
