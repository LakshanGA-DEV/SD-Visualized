(function(){
  "use strict";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------- marquee ---------------- */
  var words = ["Load balancing","Caching","Queues","Sharding","Replication","Rate limiting",
    "Idempotency","Consistency","Capacity planning","Backpressure","Retry storms",
    "Cache stampedes","Split brain","AI systems"];
  var track = document.getElementById("marquee-track");
  var seq = words.map(function(w){ return "<span>" + w + " <i>✕</i></span>"; }).join("");
  track.innerHTML = seq + seq;

  /* ---------------- 90 dots ---------------- */
  var grid = document.getElementById("dotgrid");
  var hot = {7:1, 23:1, 41:1, 58:1, 72:1, 86:1};
  for (var i = 0; i < 90; i++){
    var d = document.createElement("i");
    if (hot[i]) d.className = "hot";
    grid.appendChild(d);
  }

  /* ---------------- feature rows ---------------- */
  var features = [
    { name:"Topics", tag:"90 lessons · 9 modules",
      body:"<strong>SD001 to SD090</strong>, from requirements to AI systems. Each lesson has the intuition, why it exists, how it works, a worked example, the trade-offs, where real projects use it, common mistakes, practice and a quiz.",
      chips:["Intuition first","Worked examples","Trade-offs","Quizzes"] },
    { name:"Simulator", tag:"step by step",
      body:"A small system runs <strong>one step at a time</strong>: requests travel, servers fail, queues fill up. Change the values with sliders — or change the code itself. Under the code, every line is explained in plain words, and the player asks you to guess the next value before it shows the step.",
      chips:["Live variables","Plain-words lines","Guess the next value","Edit the code"] },
    { name:"Design Studio", tag:"<b>8 tasks</b> · budget · free mode",
      body:"Build an architecture from <strong>servers, cache, read copies, queue, workers and a rate limiter</strong> — then send a crowd at it. One minute of traffic is simulated request by request, and the result names your bottleneck and leads you to the lesson about it.",
      chips:["8 graded tasks","A real budget","Free mode","Bottleneck report"] },
    { name:"Failure Lab", tag:"<b>14 classic failures</b>",
      body:"Stampedes, split brains, retry storms, double charges. Each failure <strong>runs twice — without protection and with it</strong> — so the damage and the fix are both things you watch happen, not things you are told.",
      chips:["Damage vs fix","Idempotency","Retry storms","Split brain"] },
    { name:"Benchmarks", tag:"29 systems",
      body:"<strong>29 systems</strong> run across a row of values so you can see exactly where latency, errors or cost start to bend. Or enter your own values and find the bend yourself.",
      chips:["Latency curves","Error knees","Cost bends","Your own values"] },
    { name:"Capacity", tag:"every line shown",
      body:"From users to <strong>requests per second, servers, storage and model cost</strong> — with every line of the calculation shown, assumptions included. A first estimate you can defend, not a number from nowhere.",
      chips:["Users → req/s","Servers & storage","Model cost","Shown working"] },
    { name:"Fill the gaps", tag:"write the missing lines",
      body:"Lines of the script are missing. <strong>You write them</strong>, and the program itself checks your answer — so every solution that works counts. Hints say the line in words first. Your own programs work too, <strong>input()</strong> included.",
      chips:["Checked by running","Word-first hints","Playground","input() works"] },
    { name:"Projects", tag:"4 builds · 9 module tasks",
      body:"<strong>Four larger builds</strong> and nine module tasks, each with a checklist for the evidence. Reading a lesson, watching a run to its last step and answering the quiz are recorded by themselves; mastery is explain, implement, apply, retain.",
      chips:["Evidence checklists","Spaced reviews","1 · 3 · 7 · 21 · 60 days","Evaluations"] },
    { name:"Offline", tag:"no account · ~2 MB",
      body:"The first visit keeps a copy of all files — about <strong>2 MB</strong> — in your browser. After that it opens with no connection and installs like an app. Everything stays on your device; a backup file moves your progress, and restoring never replaces newer work with older work.",
      chips:["No server","No account","Installable","Backup & restore"] }
  ];
  var rowsEl = document.getElementById("rows");
  features.forEach(function(f, idx){
    var row = document.createElement("div");
    row.className = "row";
    row.innerHTML =
      '<button class="row-btn" type="button" aria-expanded="false">' +
        '<span class="row-idx">' + String(idx+1).padStart(2,"0") + '</span>' +
        '<span class="row-name">' + f.name + '</span>' +
        '<span class="row-tag">' + f.tag + '</span>' +
        '<span class="row-plus" aria-hidden="true">+</span>' +
      '</button>' +
      '<div class="row-panel"><div class="row-panel-inner">' +
        '<p>' + f.body + '</p>' +
        '<div class="chips">' + f.chips.map(function(c){ return '<span class="chip">' + c + '</span>'; }).join("") + '</div>' +
      '</div></div>';
    var btn = row.querySelector(".row-btn");
    var panel = row.querySelector(".row-panel");
    btn.addEventListener("click", function(){
      var open = row.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      panel.style.maxHeight = open ? panel.scrollHeight + "px" : "0px";
    });
    rowsEl.appendChild(row);
  });

  /* ---------------- reveal on scroll ---------------- */
  if ("IntersectionObserver" in window && !reduced){
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        if (e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, { threshold: 0.12 });
    document.querySelectorAll(".reveal").forEach(function(el){ io.observe(el); });
  } else {
    document.querySelectorAll(".reveal").forEach(function(el){ el.classList.add("in"); });
  }

  /* ============================================================
     LIVE SIMULATION
     clients -> load balancer -> 3 servers -> cache -> database
     Modes: normal | failure (server B dies, traffic reroutes,
     its queue errors out) | stampede (cache misses flood the DB)
     ============================================================ */
  var canvas = document.getElementById("sim");
  var ctx = canvas.getContext("2d");
  var W = 0, H = 0, DPR = 1;

  var mode = "normal";
  var traffic = 70;               // slider 20..160
  var particles = [];             // in-flight requests
  var flashes = [];               // error flashes
  var spawnAcc = 0;
  var errors = 0;
  var completed = [];             // timestamps for req/s
  var latencies = [];             // recent latencies (ms, simulated)
  var lastT = performance.now();
  var dashOff = 0;

  var notes = {
    normal: "Requests travel client → load balancer → server → cache. Watch the queues under each box — that is where latency is born.",
    failure: "<b>Server B is down.</b> The load balancer reroutes its traffic to A and C, their queues grow, and requests already queued on B drop as errors. This is the Failure Lab, live.",
    stampede: "<b>The cache just expired for everyone at once.</b> Every request misses and stampedes the database — its queue explodes and latency follows. One hot key, no protection."
  };
  var noteEl = document.getElementById("stage-note");

  // Node layout in fractions of canvas size; recomputed on resize.
  var nodes = {};
  function layout(){
    var narrow = W < 640;
    nodes = {
      clients: { x: narrow ? 0.115 : 0.09, y: 0.50, w: narrow ? 58 : 104, h: 64, label: "CLIENTS", sub: "the crowd" },
      lb:      { x: narrow ? 0.345 : 0.27, y: 0.50, w: narrow ? 58 : 104, h: 64, label: "LOAD", sub: "balancer" },
      s0:      { x: narrow ? 0.60 : 0.50, y: 0.20, w: narrow ? 76 : 112, h: 58, label: "SERVER A", sub: "" },
      s1:      { x: narrow ? 0.60 : 0.50, y: 0.50, w: narrow ? 76 : 112, h: 58, label: "SERVER B", sub: "" },
      s2:      { x: narrow ? 0.60 : 0.50, y: 0.80, w: narrow ? 76 : 112, h: 58, label: "SERVER C", sub: "" },
      cache:   { x: narrow ? 0.87 : 0.74, y: 0.30, w: narrow ? 68 : 104, h: 58, label: "CACHE", sub: "" },
      db:      { x: narrow ? 0.87 : 0.74, y: 0.72, w: narrow ? 68 : 104, h: 58, label: "DATABASE", sub: "" }
    };
    // per-server runtime state (kept across resizes)
    ["s0","s1","s2","db"].forEach(function(k){
      if (!nodes[k].queue) nodes[k].queue = 0;
    });
    if (serverState.s1.dead) nodes.s1.dead = true;
  }
  var serverState = { s0:{dead:false}, s1:{dead:false}, s2:{dead:false} };
  var queues = { s0:0, s1:0, s2:0, db:0 };

  function resize(){
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    var r = canvas.getBoundingClientRect();
    W = r.width; H = r.height;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    layout();
    if (reduced) draw(performance.now());
  }
  window.addEventListener("resize", resize);

  function pos(n){ return { x: n.x * W, y: n.y * H }; }

  function pickServer(){
    var alive = ["s0","s1","s2"].filter(function(k){ return !serverState[k].dead; });
    // least-queued, with a little randomness so it looks like real balancing
    alive.sort(function(a,b){ return (queues[a] + Math.random()*2) - (queues[b] + Math.random()*2); });
    return alive[0];
  }

  function spawn(now){
    particles.push({
      stage: "toLB", t: 0, speed: 0.9 + Math.random()*0.5,
      server: null, born: now, wait: 0, jitter: (Math.random()-0.5) * 26
    });
  }

  function seg(p, a, b, dt, rate){
    p.t += dt * rate * p.speed;
    var A = pos(nodes[a]), B = pos(nodes[b]);
    // slight arc
    var mx = (A.x + B.x)/2, my = (A.y + B.y)/2 + p.jitter;
    var t = Math.min(p.t, 1), u = 1 - t;
    p.x = u*u*A.x + 2*u*t*mx + t*t*B.x;
    p.y = u*u*A.y + 2*u*t*my + t*t*B.y;
    return p.t >= 1;
  }

  function step(now, dt){
    // spawn rate from traffic slider
    spawnAcc += dt * (traffic / 14);
    while (spawnAcc >= 1){ spawnAcc -= 1; spawn(now); }

    // queues drain: servers process, DB processes slower (much slower under stampede load)
    ["s0","s1","s2"].forEach(function(k){
      if (!serverState[k].dead) queues[k] = Math.max(0, queues[k] - dt * 4.0);
    });
    queues.db = Math.max(0, queues.db - dt * (mode === "stampede" ? 1.5 : 3.4));

    var cacheHitRate = mode === "stampede" ? 0.04 : 0.82;

    for (var i = particles.length - 1; i >= 0; i--){
      var p = particles[i];
      if (p.stage === "toLB"){
        if (seg(p, "clients", "lb", dt, 1.5)){ p.stage = "toServer"; p.t = 0; p.server = pickServer(); }
      } else if (p.stage === "toServer"){
        if (serverState[p.server].dead){
          // reroute mid-flight, small chance it was already queued -> error
          if (Math.random() < 0.35){
            errors++;
            flashes.push({ x: p.x, y: p.y, t: 0 });
            particles.splice(i, 1);
            continue;
          }
          p.server = pickServer();
        }
        if (seg(p, "lb", p.server, dt, 1.5)){
          p.stage = "processing"; p.t = 0;
          queues[p.server] += 1;
          // wait grows with queue depth; a dead server never drains
          p.wait = 0.16 + Math.min(queues[p.server], 14) * 0.055;
          var c = pos(nodes[p.server]); p.x = c.x; p.y = c.y;
        }
      } else if (p.stage === "processing"){
        if (serverState[p.server].dead){
          errors++;
          flashes.push({ x: p.x, y: p.y, t: 0 });
          queues[p.server] = Math.max(0, queues[p.server] - 1);
          particles.splice(i, 1);
          continue;
        }
        p.t += dt;
        if (p.t >= p.wait){
          queues[p.server] = Math.max(0, queues[p.server] - 1);
          p.t = 0;
          p.stage = Math.random() < cacheHitRate ? "toCache" : "toDB";
          if (p.stage === "toDB") queues.db += 1;
        }
      } else if (p.stage === "toCache"){
        if (seg(p, p.server, "cache", dt, 1.7)){ finish(p, now); particles.splice(i, 1); }
      } else if (p.stage === "toDB"){
        if (seg(p, p.server, "db", dt, 1.35)){
          p.stage = "dbWait"; p.t = 0;
          p.wait = 0.14 + Math.min(queues.db, 16) * (mode === "stampede" ? 0.075 : 0.03);
          var d = pos(nodes.db); p.x = d.x; p.y = d.y;
        }
      } else if (p.stage === "dbWait"){
        p.t += dt;
        if (p.t >= p.wait){
          queues.db = Math.max(0, queues.db - 1);
          finish(p, now);
          particles.splice(i, 1);
        }
      }
    }

    for (var j = flashes.length - 1; j >= 0; j--){
      flashes[j].t += dt;
      if (flashes[j].t > 0.7) flashes.splice(j, 1);
    }
  }

  function finish(p, now){
    completed.push(now);
    // simulated latency: base + queueing, scaled to believable ms
    var ms = 14 + (now - p.born) * 0.042 + Math.random() * 12;
    latencies.push(ms);
    if (latencies.length > 90) latencies.shift();
  }

  /* ---------- drawing ---------- */
  function drawNode(key){
    var n = nodes[key], c = pos(n);
    var dead = key === "s1" && serverState.s1.dead;
    var hot = key === "db" && mode === "stampede";
    var x = c.x - n.w/2, y = c.y - n.h/2;

    ctx.beginPath();
    ctx.roundRect(x, y, n.w, n.h, 12);
    ctx.fillStyle = dead ? "rgba(255,122,26,.10)" : hot ? "rgba(255,122,26,.13)" : "rgba(20,27,70,.88)";
    ctx.fill();
    ctx.strokeStyle = dead || hot ? "#ff7a1a" : "rgba(139,92,255,.65)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = dead ? "#ff7a1a" : "#eef0ff";
    ctx.font = "600 " + (W < 640 ? 10 : 12) + "px 'IBM Plex Mono', monospace";
    ctx.fillText(dead ? "SERVER B ✕" : n.label, c.x, c.y - 2);
    ctx.fillStyle = dead ? "#ff7a1a" : "#9aa3d0";
    ctx.font = "400 " + (W < 640 ? 9 : 10.5) + "px 'IBM Plex Mono', monospace";
    var sub = n.sub;
    if (key === "cache") sub = mode === "stampede" ? (W < 640 ? "hits ~0%" : "hit rate ~0%") : (W < 640 ? "hits ~82%" : "hit rate ~82%");
    if (key === "db") sub = hot ? "overloaded" : (W < 640 ? "storage" : "source of truth");
    if (dead) sub = "down — rerouting";
    else if (key[0] === "s") sub = "queue " + Math.round(queues[key]);
    ctx.fillText(sub, c.x, c.y + 15);

    // queue bar under servers / db
    if (queues[key] !== undefined){
      var q = Math.min(queues[key] / 16, 1);
      var bw = n.w, bx = x, by = y + n.h + 8;
      ctx.fillStyle = "rgba(154,163,208,.16)";
      ctx.beginPath(); ctx.roundRect(bx, by, bw, 5, 3); ctx.fill();
      if (q > 0.01){
        ctx.fillStyle = q > 0.55 ? "#ff7a1a" : "#8b5cff";
        ctx.beginPath(); ctx.roundRect(bx, by, bw * q, 5, 3); ctx.fill();
      }
    }
  }

  function drawLink(a, b, dead){
    var A = pos(nodes[a]), B = pos(nodes[b]);
    ctx.beginPath();
    ctx.moveTo(A.x, A.y);
    ctx.quadraticCurveTo((A.x+B.x)/2, (A.y+B.y)/2, B.x, B.y);
    ctx.strokeStyle = dead ? "rgba(255,122,26,.28)" : "rgba(139,92,255,.30)";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 7]);
    ctx.lineDashOffset = -dashOff;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function draw(now){
    ctx.clearRect(0, 0, W, H);

    drawLink("clients", "lb", false);
    ["s0","s1","s2"].forEach(function(k){ drawLink("lb", k, serverState[k].dead); });
    ["s0","s1","s2"].forEach(function(k){
      drawLink(k, "cache", false);
      drawLink(k, "db", mode === "stampede");
    });

    // particles
    particles.forEach(function(p){
      if (p.x === undefined) return;
      var toDB = p.stage === "toDB" || p.stage === "dbWait";
      ctx.beginPath();
      ctx.arc(p.x, p.y, toDB ? 3.4 : 3, 0, Math.PI * 2);
      ctx.fillStyle = toDB ? "#ff7a1a" : "#b79cff";
      ctx.shadowColor = toDB ? "rgba(255,122,26,.8)" : "rgba(139,92,255,.8)";
      ctx.shadowBlur = 9;
      ctx.fill();
      ctx.shadowBlur = 0;
    });

    // error flashes
    flashes.forEach(function(f){
      var a = 1 - f.t / 0.7;
      ctx.strokeStyle = "rgba(255,122,26," + a.toFixed(2) + ")";
      ctx.lineWidth = 2;
      var r = 5 + f.t * 16;
      ctx.beginPath();
      ctx.moveTo(f.x - r/2, f.y - r/2); ctx.lineTo(f.x + r/2, f.y + r/2);
      ctx.moveTo(f.x + r/2, f.y - r/2); ctx.lineTo(f.x - r/2, f.y + r/2);
      ctx.stroke();
    });

    ["clients","lb","s0","s1","s2","cache","db"].forEach(drawNode);
  }

  /* ---------- metrics ---------- */
  var mRps = document.getElementById("m-rps"),
      mLat = document.getElementById("m-lat"),
      mQueue = document.getElementById("m-queue"),
      mErr = document.getElementById("m-err"),
      latWrap = document.getElementById("m-lat-wrap"),
      queueWrap = document.getElementById("m-queue-wrap"),
      errWrap = document.getElementById("m-err-wrap");
  var metricTimer = 0;
  function updateMetrics(now){
    completed = completed.filter(function(t){ return now - t < 2000; });
    mRps.textContent = Math.round(completed.length / 2 * 14);
    var avg = latencies.length
      ? latencies.reduce(function(a,b){ return a+b; }, 0) / latencies.length : 0;
    mLat.textContent = Math.round(avg);
    var q = Math.round(queues.s0 + queues.s1 + queues.s2 + queues.db);
    mQueue.textContent = q;
    mErr.textContent = errors;
    latWrap.classList.toggle("warn", avg > 130);
    queueWrap.classList.toggle("warn", q > 22);
    errWrap.classList.toggle("warn", errors > 0);
  }

  /* ---------- loop (pauses off-screen) ---------- */
  var running = true, rafId = null;
  function frame(now){
    var dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;
    dashOff += dt * 26;
    step(now, dt);
    draw(now);
    metricTimer += dt;
    if (metricTimer > 0.25){ metricTimer = 0; updateMetrics(now); }
    if (running) rafId = requestAnimationFrame(frame);
  }
  function startLoop(){
    if (reduced || rafId !== null) return;
    lastT = performance.now();
    rafId = requestAnimationFrame(frame);
  }
  function stopLoop(){
    if (rafId !== null){ cancelAnimationFrame(rafId); rafId = null; }
  }
  if ("IntersectionObserver" in window){
    new IntersectionObserver(function(entries){
      running = entries[0].isIntersecting;
      if (running) startLoop(); else stopLoop();
    }, { threshold: 0.05 }).observe(canvas);
  }

  /* ---------- controls ---------- */
  document.querySelectorAll(".mode-btn").forEach(function(btn){
    btn.addEventListener("click", function(){
      mode = btn.getAttribute("data-mode");
      document.querySelectorAll(".mode-btn").forEach(function(b){
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      serverState.s1.dead = (mode === "failure");
      noteEl.innerHTML = notes[mode];
      if (reduced){ seedStatic(); draw(performance.now()); updateMetrics(performance.now()); }
    });
  });
  document.getElementById("traffic").addEventListener("input", function(e){
    traffic = Number(e.target.value);
  });

  function seedStatic(){
    // one frozen, representative frame for reduced-motion visitors
    particles = []; flashes = [];
    queues = { s0: 4, s1: mode === "failure" ? 0 : 3, s2: 5, db: mode === "stampede" ? 14 : 2 };
    var paths = [["clients","lb"],["lb","s0"],["lb","s2"],["s0","cache"],["s2","cache"],["s0","db"]];
    if (mode !== "failure") paths.push(["lb","s1"],["s1","cache"]);
    if (mode === "stampede") paths.push(["s1","db"],["s2","db"],["s0","db"]);
    paths.forEach(function(pr, i){
      for (var k = 0; k < 3; k++){
        var p = { stage:"static", t: 0.22 + k * 0.28, speed:1, jitter:(i-2)*8, born:0 };
        seg(p, pr[0], pr[1], 0, 0);
        p.stage = (pr[1] === "db") ? "toDB" : "toCache";
        particles.push(p);
      }
    });
    latencies = [mode === "stampede" ? 240 : mode === "failure" ? 150 : 62];
    errors = mode === "failure" ? 12 : 0;
    completed = [];
    for (var c = 0; c < 10; c++) completed.push(performance.now());
  }

  resize();
  if (reduced){
    seedStatic();
    draw(performance.now());
    updateMetrics(performance.now());
  } else {
    startLoop();
  }
})();
