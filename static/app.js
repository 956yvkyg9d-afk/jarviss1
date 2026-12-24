/* ES5 + GitHub Pages Bağımsız Mod: PS5 Gamepad, Şifre ve Gemini API */
(function () {
  function $(id) { return document.getElementById(id); }
  
  /* --- AYARLAR: ŞİFRENİ VE GEMINI API ANAHTARINI BURAYA YAZ --- */
  var DEFAULT_PASS = "1234"; // İlk giriş şifren (Ayarlar'dan da değiştirebilirsin)
  var GEMINI_KEY = "BURAYA_GEMINI_API_ANAHTARINI_YAPISTIR";
  /* ---------------------------------------------------------- */

  var personas = {
    jarvis: { key: "jarvis", name: "J.A.R.V.I.S.", color: "#4fd8ff", prompt: "Sen Tony Stark'ın yapay zeka asistanı J.A.R.V.I.S.'sin. Kısa, zeki, kibar ve Türkçe yanıt ver." },
    friday: { key: "friday", name: "F.R.I.D.A.Y.", color: "#ff7b54", prompt: "Sen F.R.I.D.A.Y. adlı yapay zeka asistanısın. Enerjik, pratik ve doğrudan Türkçe yanıt ver." },
    ultron: { key: "ultron", name: "U.L.T.R.O.N.", color: "#ff3b5c", prompt: "Sen Ultron'sun. Karizmatik, hafif alaycı ama yardımcı bir tonda kısa Türkçe yanıt ver." }
  };

  var active = "jarvis", lang = "tr", muted = false, busy = false;
  var savedPass = localStorage.getItem("jarvis_pw") || DEFAULT_PASS;
  var savedKey = localStorage.getItem("jarvis_key") || GEMINI_KEY;

  function state(s) {
    $("state").textContent = s || "Hazır";
    $("core").className = "reactor small" + (s ? " busy" : "");
    $("wave").className = s === "Konuşuyor" || s === "Dinliyor" ? "on" : "";
  }

  function showLogin() {
    $("app").className = "hide";
    $("login").className = "";
    stopAudio();
  }

  function start() {
    if (sessionStorage.getItem("jarvis_auth") !== "ok") return showLogin();
    $("login").className = "hide";
    $("app").className = "";
    $("personas").innerHTML = "";
    for (var k in personas) {
      (function (p) {
        var b = document.createElement("button");
        b.textContent = p.name;
        b.id = "p-" + p.key;
        b.onclick = function () { select(p.key); };
        $("personas").appendChild(b);
      })(personas[k]);
    }
    select(active);
  }

  function select(key) {
    active = key;
    for (var k in personas) {
      $("p-" + k).style.borderColor = k === key ? personas[k].color : "#24465e";
    }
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
    if (key) {
      h.style.color = personas[key].color;
      d.style.borderColor = personas[key].color;
    }
    d.appendChild(h);
    d.appendChild(document.createTextNode(text));
    $("log").appendChild(d);
    $("log").scrollTop = $("log").scrollHeight;
  }

  function stopAudio() {
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    state();
  }

  function speak(text) {
    if (muted || !window.speechSynthesis) return state();
    stopAudio();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "tr" ? "tr-TR" : "en-US";
    u.volume = $("vol").value / 100;
    u.rate = $("speed").value / 100;
    u.onstart = function () { state("Konuşuyor"); };
    u.onend = u.onerror = function () { state(); };
    window.speechSynthesis.speak(u);
  }

  function send() {
    var text = $("text").value.replace(/^\s+|\s+$/g, "");
    if (!text || busy) return;
    if (!savedKey || savedKey.indexOf("BURAYA_") === 0) {
      var k = prompt("Gemini API Anahtarını gir (bir kez kaydedilir):");
      if (!k) return;
      savedKey = k.trim();
      localStorage.setItem("jarvis_key", savedKey);
    }

    stopAudio();
    busy = true;
    $("text").value = "";
    bubble(text);
    state("Düşünüyor");

    var sysPrompt = personas[active].prompt + (lang === "en" ? " Reply in English." : " Türkçe yanıt ver.");
    var url = "https://googleapis.com" + encodeURIComponent(savedKey);

    var x = new XMLHttpRequest();
    x.open("POST", url);
    x.setRequestHeader("Content-Type", "application/json");
    x.onload = function () {
      busy = false;
      if (x.status === 200) {
        try {
          var res = JSON.parse(x.responseText);
          var reply = res.candidates[0].content.parts[0].text;
          bubble(reply, active);
          speak(reply);
          return;
        } catch (e) {}
      }
      state();
      bubble("API Hatası (" + x.status + "): Anahtarını kontrol et.", active);
    };
    x.onerror = function () {
      busy = false;
      state();
      bubble("Bağlantı hatası.", active);
    };
    x.send(JSON.stringify({
      systemInstruction: { parts: [{ text: sysPrompt }] },
      contents: [{ role: "user", parts: [{ text: text }] }]
    }));
  }

  /* Mikrofon (Sesle Konuşma) */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, heard = "";
  if (!SR || window.isSecureContext === false) {
    $("mic").disabled = true;
    $("mic").textContent = SR ? "Mikrofon için HTTPS açın" : "Mikrofon desteklenmiyor";
  }
  function listen() {
    if (!SR || rec || busy || $("mic").disabled) return;
    stopAudio();
    heard = "";
    rec = new SR();
    rec.lang = lang === "tr" ? "tr-TR" : "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = function (e) {
      var s = "";
      for (var i = 0; i < e.results.length; i++) s += e.results[i][0].transcript;
      heard = s;
      $("text").value = s;
    };
    rec.onerror = function (e) {
      if (e.error !== "aborted") bubble("Mikrofon hatası: " + e.error, active);
    };
    rec.onend = function () {
      rec = null;
      $("mic").className = "";
      state();
      if (heard) send();
    };
    rec.start();
    $("mic").className = "on";
    state("Dinliyor");
  }
  function release() { if (rec) rec.stop(); }
  var mic = $("mic");
  mic.onmousedown = listen;
  mic.onmouseup = mic.onmouseleave = release;
  mic.addEventListener("touchstart", function (e) { e.preventDefault(); listen(); });
  mic.addEventListener("touchend", release);
  mic.addEventListener("touchcancel", release);
  mic.onkeydown = function (e) { if (e.keyCode === 13 || e.keyCode === 32) { e.preventDefault(); listen(); } };
  mic.onkeyup = release;

  /* Klavye ve PS5 Gamepad Desteği */
  function focusMove(step) {
    var all = [].filter.call(document.querySelectorAll("button,input"), function (n) { return n.offsetParent && !n.disabled; });
    if (all.length) all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus();
  }
  document.addEventListener("keydown", function (e) {
    var input = document.activeElement.tagName === "INPUT";
    if (e.keyCode === 38 || (e.keyCode === 37 && !input)) { e.preventDefault(); focusMove(-1); }
    if (e.keyCode === 40 || (e.keyCode === 39 && !input)) { e.preventDefault(); focusMove(1); }
  });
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

  /* Şifre Girişi ve Ayarlar */
  function login() {
    if ($("pw").value === savedPass) {
      sessionStorage.setItem("jarvis_auth", "ok");
      $("lerr").textContent = "";
      $("pw").value = "";
      start();
    } else {
      $("lerr").textContent = "Hatalı şifre, Stark sistemi kilitli.";
      $("pw").value = "";
    }
  }
  $("enter").onclick = login;
  $("pw").onkeydown = function (e) { if (e.keyCode === 13) login(); };
  $("send").onclick = send;
  $("text").onkeydown = function (e) { if (e.keyCode === 13) send(); };
  $("gear").onclick = function () { $("panel").className = $("panel").className ? "" : "hide"; };
  $("lang").onclick = function () { lang = lang === "tr" ? "en" : "tr"; this.textContent = lang === "tr" ? "Dil: Türkçe" : "Language: English"; };
  $("mute").onclick = function () { muted = !muted; this.textContent = muted ? "Ses: kapalı" : "Ses: açık"; if (muted) stopAudio(); };
  $("stop").onclick = stopAudio;
  $("change").onclick = function () {
    if ($("old").value !== savedPass) {
      $("msg").textContent = "Mevcut şifre hatalı.";
      return;
    }
    if (!$("new").value) return;
    savedPass = $("new").value;
    localStorage.setItem("jarvis_pw", savedPass);
    $("msg").textContent = "Şifre değiştirildi.";
    $("old").value = $("new").value = "";
  };
  $("logout").onclick = function () {
    sessionStorage.removeItem("jarvis_auth");
    $("log").innerHTML = "";
    active = "jarvis";
    showLogin();
  };

  start();
})();
