/* ES5: konsol ve eski tarayıcılarla uyum için */
(function () {
  function $(id) { return document.getElementById(id); }
  var personas = {}, active = "jarvis", lang = "tr", muted = false, busy = false;
  var audio = window.Audio ? new Audio() : null, unlocked = false, ticket = 0;

  function api(url, data, done, blob) {
    var x = new XMLHttpRequest();
    x.open(data === null ? "GET" : "POST", url);
    x.setRequestHeader("Content-Type", "application/json");
    if (blob) x.responseType = "blob";
    x.onload = function () {
      var r = null;
      if (x.status === 200) { r = blob ? x.response : JSON.parse(x.responseText); return done(null, r); }
      if (x.status === 401) showLogin();
      try { r = JSON.parse(x.responseText).detail; } catch (e) {}
      done(typeof r === "string" ? r : "İstek başarısız (" + x.status + ")");
    };
    x.onerror = function () { done("Sunucuya ulaşılamıyor."); };
    x.send(data === null ? null : JSON.stringify(data));
  }
  function state(s) {
    $("state").textContent = s || "Hazır";
    $("core").className = "reactor small" + (s ? " busy" : "");
    $("wave").className = s === "Konuşuyor" || s === "Dinliyor" ? "on" : "";
  }
  function showLogin() { $("app").className = "hide"; $("login").className = ""; stopAudio(); }
  function start() {
    api("/api/me", null, function (err, r) {
      if (err) return showLogin();
      $("login").className = "hide"; $("app").className = "";
      $("personas").innerHTML = "";
      r.personas.forEach(function (p) {
        personas[p.key] = p;
        var b = document.createElement("button");
        b.textContent = p.name; b.id = "p-" + p.key;
        b.onclick = function () { select(p.key); };
        $("personas").appendChild(b);
      });
      select(active);
    });
  }
  function select(key) {
    active = key;
    for (var k in personas) $("p-" + k).style.borderColor = k === key ? personas[k].color : "#24465e";
    $("name").textContent = personas[key].name;
    $("name").style.color = personas[key].color;
    var glow = document.querySelectorAll("#core, #wave s");
    for (var i = 0; i < glow.length; i++) {
      if (glow[i].id) glow[i].style.borderColor = personas[key].color;
      else glow[i].style.background = personas[key].color;
    }
  }
  function bubble(text, key) {
    var d = document.createElement("div"), h = document.createElement("small"), t = new Date();
    d.className = "bubble" + (key ? "" : " me");
    h.textContent = (key ? personas[key].name : "Siz") + "  " + ("0" + t.getHours()).slice(-2) + ":" + ("0" + t.getMinutes()).slice(-2);
    if (key) { h.style.color = personas[key].color; d.style.borderColor = personas[key].color; }
    d.appendChild(h); d.appendChild(document.createTextNode(text));
    $("log").appendChild(d); $("log").scrollTop = $("log").scrollHeight;
  }
  function unlock() {
    if (unlocked || !audio) return;
    unlocked = true;
    audio.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
    var p = audio.play(); if (p && p["catch"]) p["catch"](function () {});
  }
  function stopAudio() { ticket++; if (audio) audio.pause(); state(); }
  function speak(text, key) {
    if (muted || !audio) return state();
    var mine = ++ticket;
    api("/api/tts", { text: text.slice(0, 4000), persona: key, lang: lang }, function (err, blob) {
      if (mine !== ticket) return;
      if (err) return state();
      if (audio.src.indexOf("blob:") === 0) URL.revokeObjectURL(audio.src);
      audio.src = URL.createObjectURL(blob);
      audio.volume = $("vol").value / 100;
      audio.onplaying = function () { audio.playbackRate = $("speed").value / 100; state("Konuşuyor"); };
      audio.onended = audio.onerror = function () { state(); };
      var p = audio.play(); if (p && p["catch"]) p["catch"](function () { state(); });
    }, true);
  }
  function send() {
    var text = $("text").value.replace(/^\s+|\s+$/g, "");
    if (!text || busy) return;
    unlock(); stopAudio(); busy = true; $("text").value = "";
    bubble(text); state("Düşünüyor");
    api("/api/chat", { text: text, persona: active, lang: lang }, function (err, r) {
      busy = false;
      if (err) { state(); return bubble(err, active); }
      select(r.persona); bubble(r.reply, r.persona); speak(r.reply, r.persona);
    });
  }

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, heard = "";
  if (!SR || window.isSecureContext === false) {
    $("mic").disabled = true;
    $("mic").textContent = SR ? "Mikrofon için HTTPS açın" : "Mikrofon desteklenmiyor";
  }
  function listen() {
    if (!SR || rec || busy || $("mic").disabled) return;
    unlock(); stopAudio(); heard = "";
    rec = new SR(); rec.lang = lang === "tr" ? "tr-TR" : "en-US"; rec.continuous = true; rec.interimResults = true;
    rec.onresult = function (e) {
      var s = "";
      for (var i = 0; i < e.results.length; i++) s += e.results[i][0].transcript;
      heard = s; $("text").value = s;
    };
    rec.onerror = function (e) { if (e.error !== "aborted") bubble("Mikrofon hatası: " + e.error, active); };
    rec.onend = function () { rec = null; $("mic").className = ""; state(); if (heard) send(); };
    rec.start(); $("mic").className = "on"; state("Dinliyor");
  }
  function release() { if (rec) rec.stop(); }
  var mic = $("mic");
  mic.onmousedown = listen; mic.onmouseup = mic.onmouseleave = release;
  mic.addEventListener("touchstart", function (e) { e.preventDefault(); listen(); });
  mic.addEventListener("touchend", release);
  mic.addEventListener("touchcancel", release);
  mic.onkeydown = function (e) { if (e.keyCode === 13 || e.keyCode === 32) { e.preventDefault(); listen(); } };
  mic.onkeyup = release;

  function focusMove(step) {
    var all = [].filter.call(document.querySelectorAll("button,input"), function (n) { return n.offsetParent && !n.disabled; });
    if (all.length) all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus();
  }
  document.addEventListener("keydown", function (e) {
    var input = document.activeElement.tagName === "INPUT";
    if (e.keyCode === 38 || (e.keyCode === 37 && !input)) { e.preventDefault(); focusMove(-1); }
    if (e.keyCode === 40 || (e.keyCode === 39 && !input)) { e.preventDefault(); focusMove(1); }
  });
  /* Gamepad: yön tuşları gezinir, X/A seçer, R2 basılıyken konuşulur */
  var prev = [];
  if (navigator.getGamepads) setInterval(function () {
    var g = navigator.getGamepads()[0];
    if (!g) return;
    function edge(i) { var now = !!(g.buttons[i] && g.buttons[i].pressed), was = prev[i]; prev[i] = now; return now === !!was ? 0 : now ? 1 : -1; }
    if (edge(12) === 1 || edge(14) === 1) focusMove(-1);
    if (edge(13) === 1 || edge(15) === 1) focusMove(1);
    if (edge(0) === 1 && document.activeElement !== mic) document.activeElement.click();
    var r = edge(7); if (r === 1) listen(); if (r === -1) release();
  }, 100);

  function login() {
    unlock();
    api("/api/login", { password: $("pw").value }, function (err) {
      $("lerr").textContent = err || ""; $("pw").value = "";
      if (!err) start();
    });
  }
  $("enter").onclick = login;
  $("pw").onkeydown = function (e) { if (e.keyCode === 13) login(); };
  $("send").onclick = send;
  $("text").onkeydown = function (e) { if (e.keyCode === 13) send(); };
  $("gear").onclick = function () { $("panel").className = $("panel").className ? "" : "hide"; };
  $("lang").onclick = function () { lang = lang === "tr" ? "en" : "tr"; this.textContent = lang === "tr" ? "Dil: Türkçe" : "Language: English"; };
  $("mute").onclick = function () { muted = !muted; this.textContent = muted ? "Ses: kapalı" : "Ses: açık"; if (muted) stopAudio(); };
  $("stop").onclick = stopAudio;
  $("vol").oninput = function () { if (audio) audio.volume = this.value / 100; };
  $("speed").oninput = function () { if (audio) audio.playbackRate = this.value / 100; };
  $("change").onclick = function () {
    api("/api/password", { old: $("old").value, "new": $("new").value }, function (err) {
      $("msg").textContent = err || "Şifre değiştirildi.";
      if (!err) $("old").value = $("new").value = "";
    });
  };
  $("logout").onclick = function () { api("/api/logout", {}, function () { $("log").innerHTML = ""; active = "jarvis"; showLogin(); }); };
  start();
})();
