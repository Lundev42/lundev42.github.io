/*
 * The 3D Wilson cycle on geologi.html (#wilson): everything around the model.
 *   - the box in the page: pictures of the eight steps, one after the other
 *   - opening it: the box grows until it fills the window (a modal <dialog>),
 *     and shrinks back into its place when it is closed
 *   - time: the wheel, a finger up and down, the keys, the time line, play
 *   - turning and zooming
 *   - the text, the names on the scene and the places of the map
 *   - fetching the model when the box is opened, and drawing it only while it
 *     is open and seen
 *   - on a phone, or where the model will not start: a film of it, in the
 *     box, instead of all that
 *
 * The model itself is assets/js/wilson-scene.js (window.WilsonScene).
 *
 * This file is loaded right after the section, not at the end of the page, so
 * the section has its full height before the browser jumps to a link further
 * down. Plain script, no dependencies, no inline handlers (script-src 'self').
 */
(function () {
  "use strict";

  var wil = document.getElementById("wilson");
  // (a browser without these keeps the first picture, and the steps as a list)
  if (!wil || !window.IntersectionObserver || !window.Promise || !wil.animate) return;

  var root = document.documentElement;
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  function one(sel) { return wil.querySelector(sel); }
  function all(sel) { return Array.prototype.slice.call(wil.querySelectorAll(sel)); }
  function clamp(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }
  function nothing() {}
  function after(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }

  /* ══ The box in the page ══ */
  var frame = one(".wil-frame");
  var pictures = one(".wil-pictures");
  var opener = one(".wil-open");
  var sign = one(".wil-sign-step");
  var listed = all(".wil-list .wil-step");
  var MAP = listed.length - 1;             // the last step is the map
  var QUIET = 4;                           // the one picture shown when less motion is asked for

  var front = pictures.querySelector("img"), spare = null;
  var FIRST = front.getAttribute("src");
  var shown = 0;                           // the step in the picture
  var changes = 0;
  var boxSeen = false, boxHeld = false, timer = 0;

  function pictureOf(i) { return FIRST.replace("-0.", "-" + i + "."); }

  // The address of a file with the version mark the deploy gives the scripts
  // (?v=...), so an old land or film never meets a new page.
  var holder = document.getElementById("wil-engine");
  function marked(address) {
    var at = holder.src.indexOf("?");
    return address + (at > 0 ? holder.src.slice(at) : "");
  }

  function copyText(to, from) {
    to.setAttribute("data-i18n", from.getAttribute("data-i18n"));   // so that it changes language too
    to.textContent = from.textContent;
  }

  function writeSign(i, softly) {
    function write() {
      copyText(sign.querySelector("strong"), listed[i].querySelector("h3"));
      copyText(sign.querySelector("span"), listed[i].querySelector(".wil-when"));
    }
    if (!softly) { write(); return; }
    var out = sign.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: "ease-in", fill: "forwards" });
    out.onfinish = function () {
      if (shown === i) write();
      out.cancel();
      sign.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 620, easing: "ease-out" });
    };
  }

  // The new picture lies on top of the old one and fades in.
  function showPicture(i, softly) {
    if (i === shown) return Promise.resolve();
    var turn = ++changes;
    var img = spare || front.cloneNode(false);
    spare = null;
    img.removeAttribute("loading");
    img.src = pictureOf(i);
    return (img.decode ? img.decode() : after(300)).then(function () {
      if (turn !== changes) return;
      spare = front;
      front = img;
      shown = i;
      pictures.appendChild(img);
      if (still) still.src = pictureOf(i);
      if (softly) img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1500, easing: "ease-in-out" });
      writeSign(i, softly);
    }).catch(nothing);
  }

  function runPictures() {
    clearTimeout(timer);
    if (!boxSeen || boxHeld || isOpen || document.hidden || calm.matches) return;
    timer = setTimeout(function () {
      showPicture((shown + 1) % (MAP + 1), true).then(runPictures);
    }, 4800);
  }

  // The picture stands still while the reader points at the box: what opens
  // is what was clicked.
  function hold(on) { return function (e) { if (e.pointerType !== "touch") { boxHeld = on; runPictures(); } }; }
  frame.addEventListener("pointerenter", hold(true));
  frame.addEventListener("pointerleave", hold(false));
  opener.addEventListener("focus", hold(true));
  opener.addEventListener("blur", hold(false));
  document.addEventListener("visibilitychange", runPictures);
  calm.addEventListener("change", runPictures);

  /* ══ The room: the opened model ══ */
  var room = one(".wil-room");
  var stage = one(".wil-stage");
  var pane = one(".wil-scene");
  var still = one(".wil-still");
  var canvas = one(".wil-canvas");
  var dark = one(".wil-dark");
  var isOpen = false;

  new IntersectionObserver(function (entries) {
    boxSeen = entries[entries.length - 1].isIntersecting;
    runPictures();
  }, { threshold: 0.35 }).observe(pictures);

  // a little before the reader comes to the box
  new IntersectionObserver(function (entries, io) {
    if (!entries[entries.length - 1].isIntersecting) return;
    io.disconnect();
    if (calm.matches) showPicture(QUIET);
    if (live) atRest(function () { if (live && !isOpen && !canDraw()) flatten(".wil-no3d"); });
  }, { rootMargin: "50% 0px 50% 0px" }).observe(pictures);

  // when the page has stood still for a moment (asking for a drawing takes the browser long enough to be felt while it scrolls)
  function atRest(what) {
    var wait = 0;
    function again() { clearTimeout(wait); wait = setTimeout(go, 300); }
    function go() { window.removeEventListener("scroll", again); what(); }
    window.addEventListener("scroll", again, { passive: true });
    again();
  }

  // the reader is taken to a note that tells what went wrong
  function leadTo(note, where) {
    note.setAttribute("tabindex", "-1");
    note.style.outline = "none";
    note.focus({ preventScroll: true });
    note.scrollIntoView({ behavior: calm.matches ? "instant" : "smooth", block: where });
  }

  /* ══ On a phone: a film of the model ══
     The model is a lot for a phone to draw, on a small screen. There the box
     plays a film of the same story, and nothing of the model is fetched. The
     sign says how far the film has come; when the film fills the screen, the
     browser writes the same words on it. The steps can be read under the box.
     (A tablet opens the model, like a computer. Where the model will not
     start, the box plays the film too. The line under it says why, and there
     the reader can try the model once more.) */
  function showsFilm() {
    return window.matchMedia("(any-pointer: coarse)").matches && Math.min(screen.width, screen.height) < 600;
  }

  var cinema = null;                       // turns the box into one for the film, and back

  // why: the line under the film that tells what happened to the model (none on a phone)
  function showFilm(why) {
    cinema = cinema || makeCinema();
    cinema(true, why);
  }

  function makeCinema() {
    var film = one(".wil-film");
    var name = sign.querySelector("strong"), when = sign.querySelector("span");
    var read = one(".wil-read"), note = one(".wil-nofilm"), does = Array.prototype.slice.call(opener.children, 1);
    var starts = film.getAttribute("data-steps").split(" ").map(Number);   // each step, and then the village
    var length = Number(film.getAttribute("data-length"));
    var village = starts.length - 1, at = -1;
    var tracks = {}, words = null;

    function nameOf(i) { return i < village ? listed[i].querySelector("h3") : one(".wil-list [data-place='village'] h4"); }
    function whenOf(i) { return i < village ? listed[i].querySelector(".wil-when") : null; }

    function follow() {
      if (film.hidden) return;
      var t = film.currentTime, i = village;
      while (i > 0 && t < starts[i]) i--;
      if (i === at) return;
      copyText(name, nameOf(i));
      if (whenOf(i)) copyText(when, whenOf(i));
      else {                               // (the village is a place and not a time)
        when.removeAttribute("data-i18n");
        when.textContent = "\u00a0";        // (its line stays, or the box would shrink)
      }
      if (at >= 0 && !calm.matches) sign.firstElementChild.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: "ease-out" });
      at = i;
    }

    // the same words, for the browser's own large player
    function subtitle() {
      if (!window.VTTCue || !film.addTextTrack) return;
      var lang = root.lang, old = words;
      words = tracks[lang];
      if (old && old !== words) old.mode = "disabled";
      if (words) return;
      words = tracks[lang] = film.addTextTrack("subtitles", lang === "en" ? "English" : "Norsk", lang);
      words.mode = "hidden";
      starts.forEach(function (from, i) {
        var to = i < village ? starts[i + 1] : length;
        words.addCue(new window.VTTCue(from, to, nameOf(i).textContent + (whenOf(i) ? "\n" + whenOf(i).textContent : "")));
      });
    }
    function isLarge() { return !!film.webkitDisplayingFullscreen || document.fullscreenElement === film; }
    function resized() {
      if (words) words.mode = isLarge() ? "showing" : "hidden";
      over();
    }

    // the button starts the film, and then it is Pause and Play
    function label() {
      var now = film.hidden ? 0 : film.paused && !film.ended ? 2 : 1;
      does.forEach(function (el, k) { el.hidden = k !== now; });
    }

    function start() {
      isOpen = true;                       // (the pictures rest meanwhile)
      clearTimeout(timer);
      changes++;                           // a picture that is just being fetched comes too late
      at = -1;
      note.hidden = true;
      subtitle();
      film.poster = front.src;
      film.src = marked(film.getAttribute("data-src"));
      film.hidden = false;
      wil.classList.add("is-rolling");
      follow();
      play();
    }
    // (when the browser says no, its own play button is there)
    function play() { var said = film.play(); if (said) said.catch(nothing); }

    function stop() {
      film.hidden = true;
      film.removeAttribute("src");         // (it gives its memory back)
      film.load();
      wil.classList.remove("is-rolling");
      isOpen = boxHeld = false;            // (a tapped button keeps the focus, but nobody points at the box)
      writeSign(shown);
      label();
      runPictures();
    }

    // it has ended: the box shows its last step again, and can play the film once more
    function over() {
      if (film.hidden || !film.ended || isLarge()) return;
      Promise.race([showPicture(MAP), after(700)]).then(function () {
        if (film.hidden || !film.ended || isLarge()) return;
        film.animate([{ opacity: 1 }, { opacity: 0 }], { duration: calm.matches ? 1 : 600, easing: "ease-in-out" }).onfinish = function () {
          if (!film.hidden && film.ended) stop();
        };
      });
    }

    opener.addEventListener("click", function () {
      if (live) return;                    // (it opens the model)
      if (film.hidden) start();
      else if (film.paused) play();
      else film.pause();
    });
    ["timeupdate", "seeking"].forEach(function (what) { film.addEventListener(what, follow); });
    ["play", "playing", "pause"].forEach(function (what) { film.addEventListener(what, label); });
    film.addEventListener("ended", over);
    film.addEventListener("webkitbeginfullscreen", resized);
    film.addEventListener("webkitendfullscreen", resized);
    document.addEventListener("fullscreenchange", resized);
    film.addEventListener("error", function () {
      if (film.hidden) return;
      stop();
      note.hidden = false;
      read.open = true;
      leadTo(note, "center");
    });

    return function (on, why) {
      if (!film.hidden) stop();
      wil.classList.toggle("is-film", on);
      all(".wil-of-model").forEach(function (el) { el.hidden = on; });
      all(".wil-of-film").forEach(function (el) { el.hidden = !on; });
      if (why) one(".wil-how .wil-of-film").hidden = true;
      [".wil-instead", ".wil-no3d"].forEach(function (sel) { one(sel).hidden = sel !== why; });
      if (on) opener.removeAttribute("aria-haspopup");
      else opener.setAttribute("aria-haspopup", "dialog");
      read.open = !on;
      note.hidden = true;
    };
  }

  if (showsFilm()) { showFilm(); return; }

  var live = !!(window.WebGL2RenderingContext && window.ResizeObserver && window.fetch && room.showModal);
  if (!live) { showFilm(".wil-no3d"); return; }
  wil.classList.add("is-live");

  function canDraw() {
    var gl = null;
    try { gl = document.createElement("canvas").getContext("webgl2"); } catch (e) { /* none */ }
    if (!gl) return false;
    var lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
    return true;
  }

  // No model after all: the box plays the film of it, as on a phone.
  function flatten(why) {
    live = false;
    wil.classList.remove("is-live");
    showFilm(why);
    runPictures();
  }

  // ... and the reader wants to try the model once more. (After two failures
  // in a row a browser may say no to all 3D for a while.)
  one(".wil-again").addEventListener("click", function () {
    if (!canDraw()) {
      flatten(".wil-no3d");
      leadTo(one(".wil-how"), "nearest");
      return;
    }
    cinema(false);
    live = true;
    wil.classList.add("is-live");
    losses = 0;
    newCanvas();
    openModel();
  });

  var bar = one(".wil-bar"), foot = one(".wil-foot"), text = one(".wil-text"), said = one(".wil-said"), hint = one(".wil-hint");
  var line = one(".wil-line"), rail = one(".wil-rail"), fill = one(".wil-rail-fill"), knob = one(".wil-knob"), stops = all(".wil-stop");
  var viewButton = one(".wil-view"), toggle = one(".wil-toggle"), playButton = one(".wil-play"), closer = one(".wil-close");
  var steps = [], panels = [];

  // the window is wide enough for the text to stand beside the scene, or it is
  // a phone held sideways (see wilson.css)
  var wide = window.matchMedia("(min-width: 900px) and (min-height: 541px)");
  var sideways = window.matchMedia("(max-height: 540px) and (min-width: 560px)");

  /* ── State ── */
  var scene = null;                        // the model, once it can draw
  var data = null;                         // its land, kept in case the drawing context is lost
  var openings = 0;                        // each opening waits for its own model (see openModel)
  var closing = false;
  var grown = false;                       // the box fills the window
  var size = { w: 0, h: 0 };
  var view = { x: 0, y: 0, w: 1280, h: 720 };   // where the picture of the box lies in the room
  var step = -1;                           // the step whose text is shown
  var place = null;                        // the open place of the map
  var time = { x: 0, v: 0 };
  var goal = 0;                            // the time the model is on its way to
  var film = null;                         // ... as in a film (see Time)
  var pace = 0.3;                          // how closely it follows, in seconds
  var loose = 0;                           // the reader is moving time by hand: when it may come to rest
  var way = 1;                             // ... and which way
  var playing = null;
  var yaw = { x: 0, v: 0, to: 0 }, pitch = { x: 0, v: 0, to: 0 }, zoom = { x: 0, v: 0, to: 0 };   // (zoom: as a power of e)
  var turnPace = 0.1;
  var free = [0, 0, 0, 0], freeTo = [0, 0, 0, 0], freePace = 0.22;   // what the text covers: top, right, bottom, left
  var taken = [];                          // the boxes on the scene where no name may stand
  var flyUntil = 0;
  var raf = 0, nap = 0, last = 0, stirred = 0, wasMoving = false, lively = false;

  /* A critically damped spring: it never swings past its goal, and it feels
     the same at 60 and at 120 frames a second. */
  function ease(s, to, seconds, dt) {
    var w = 2 / seconds;
    var d = s.x - to;
    var k = (s.v + w * d) * dt;
    var e = Math.exp(-w * dt);
    s.x = to + (d + k) * e;
    s.v = (s.v - w * k) * e;
    if (Math.abs(s.x - to) < 0.0004 && Math.abs(s.v) < 0.002) { s.x = to; s.v = 0; return false; }
    return true;
  }

  // the first time the box is opened: the texts of the list, in the room
  function furnish() {
    if (steps.length) return;
    [".wil-steps", ".wil-panels"].forEach(function (sel) { said.appendChild(one(".wil-list " + sel).cloneNode(true)); });
    steps = all(".wil-room .wil-step");
    panels = all(".wil-room .wil-panel");
    panels.forEach(function (p) {
      p.id = "wil-" + p.getAttribute("data-place");
      p.querySelector("h4").setAttribute("tabindex", "-1");
    });
    names.forEach(function (n) { if (n.isPlace) n.word.setAttribute("aria-controls", "wil-" + n.id); });
  }

  /* ── Opening ── */
  var held = null;                         // the page behind, while it stands still
  var backTo = null;                       // where the reader goes when the room is closed by a link in it

  // where it stood; in a window of another width it has another length, and
  // then the box is what the reader finds again
  function putPage() {
    if (window.innerWidth !== held.width) frame.scrollIntoView({ block: "center", behavior: "instant" });
    else if (Math.abs(window.scrollY - held.y) > 0.5) window.scrollTo({ top: held.y, behavior: "instant" });
  }

  function holdPage(on) {
    if (on) {
      held = { y: window.scrollY, width: window.innerWidth };
      root.style.setProperty("--wil-bar", window.innerWidth - root.clientWidth + "px");
      root.classList.add("wil-held");
    } else {
      root.classList.remove("wil-held");
      if (!backTo) putPage();
      held = null;
    }
  }

  /* The box grows into the window: a hole opens in the stage (clip-path) while
     what is in it moves and swells with it. Nothing is laid out again. On the
     way in that is the picture of the box; on the way back the model itself
     shrinks into the box, and the picture is there when the stage has faded. */
  var IN_EASE = "cubic-bezier(0.5, 0, 0.08, 1)", OUT_EASE = "cubic-bezier(0.45, 0, 0.12, 1)";

  function fade(from, to) { return room.animate([{ opacity: from }, { opacity: to }], { duration: 200, easing: "linear", fill: "both" }).finished; }

  function grow(out, withModel) {
    var b = pictures.getBoundingClientRect(), W = size.w, H = size.h;
    var seen = Math.min(b.bottom, H) - Math.max(b.top, 0);
    // (no movement: it only fades, and on the way back that comes last in any case)
    if (calm.matches || backTo || seen < b.height * 0.3) return out ? fade(0, 1) : Promise.resolve();
    var how = { duration: out ? 560 : 460, easing: out ? IN_EASE : OUT_EASE, fill: "both" };
    function run(el, from, to) { return el.animate(out ? [from, to] : [to, from], how).finished; }

    // what is to cover the box: its size, and the point of it that comes to the middle
    var w = withModel ? W : view.w, h = withModel ? H : view.h, k = Math.max(b.width / w, b.height / h);
    var x = withModel ? (W + free[3] - free[1]) / 2 : view.x + w / 2, y = withModel ? (H + free[0] - free[2]) / 2 : view.y + h / 2;
    var midX = b.left + b.width / 2 - W / 2, midY = b.top + b.height / 2 - H / 2;
    var dx = midX - (x - W / 2) * k, dy = midY - (y - H / 2) * k;
    if (withModel) {                       // (never past its edge)
      dx = clamp(dx, midX - (w * k - b.width) / 2, midX + (w * k - b.width) / 2);
      dy = clamp(dy, midY - (h * k - b.height) / 2, midY + (h * k - b.height) / 2);
    }
    var moves = [
      run(stage,
        { clipPath: "inset(" + b.top + "px " + (W - b.right) + "px " + (H - b.bottom) + "px " + b.left + "px round " + getComputedStyle(frame).borderTopLeftRadius + ")" },
        { clipPath: "inset(0px 0px 0px 0px round 0px)" }),
      run(pane, { transform: "translate(" + dx + "px," + dy + "px) scale(" + k + ")" }, { transform: "translate(0px,0px) scale(1)" }),
      run(dark, { opacity: 0 }, { opacity: 1 })
    ];
    // the words on the box's picture fade under the same picture without them
    if (out) stage.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: "linear" });
    return Promise.all(moves);
  }

  function clearMoves() {
    [room, stage, pane, dark].forEach(function (el) { el.getAnimations().forEach(function (a) { a.cancel(); }); });
  }

  function openModel(fromHistory) {
    if (isOpen || !live) return;
    var turn = ++openings;
    function here() { return isOpen && !closing && turn === openings; }   // (it may be closed, and opened again, before the model has come)
    isOpen = true;
    closing = grown = reopen = false;
    backTo = null;
    clearTimeout(timer);
    clearTimeout(leaving);
    changes++;                             // a picture that is just being fetched comes too late
    furnish();
    still.src = pictureOf(shown);
    // the model wakes at the step in the picture, seen as the picture is
    playing = null;
    standAt(shown);
    [yaw, pitch, zoom].forEach(function (s) { s.x = s.v = s.to = 0; });
    step = -1;
    showStep(shown);
    mark(shown);
    moved();

    holdPage(true);
    room.showModal();
    room.focus({ preventScroll: true });
    if (!fromHistory && !(history.state && history.state.wil)) history.pushState({ wil: true }, "");
    fit();
    showProgress();
    var ready = load();
    ready.catch(nothing);
    grow(true).then(function () {
      if (!here()) return;
      clearMoves();
      grown = true;
      room.classList.add("is-in");
      measureRoom();
      return ready.then(function () { if (here()) return scene ? wakeUp() : make(); });
    }).catch(function (err) { if (here()) giveUp(err); });
  }

  // the words go, and the dark ground under them in the model's last picture
  function unveil() {
    var from = performance.now();
    requestAnimationFrame(function next(t) {
      if (closing && scene && drawVeil(Math.max(t - from, 0) / 1000, calm.matches, true)) requestAnimationFrame(next);
      from = t;
    });
  }

  /* how: "back" (the browser has gone back already), or anything else */
  function closeModel(how) {
    if (!isOpen || closing) return;
    closing = true;
    stopPlaying();
    handsOff();
    if (how !== "back" && history.state && history.state.wil) history.back();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    room.classList.remove("is-in", "is-new");
    // the box shows the step the reader has come to
    var drawn = !!scene && room.classList.contains("is-ready"), box = showPicture(clamp(step, 0, MAP));
    if (drawn) unveil();
    function there(ms) { return Promise.race([box, after(ms)]); }
    (drawn ? grow(false, true) : there(260).then(function () { return grow(false); }))
      .then(function () { return there(700); })
      .then(function () { return fade(1, 0); })
      .catch(nothing).then(closed);
  }

  function closed() {
    if (!isOpen) return;
    isOpen = closing = grown = false;
    if (place) openPlace(null, true);
    room.classList.remove("is-in", "is-ready");
    if (room.open) room.close();
    clearMoves();
    holdPage(false);
    if (backTo) {
      var heading = backTo.querySelector("h2") || backTo;
      heading.setAttribute("tabindex", "-1");
      heading.style.outline = "none";
      heading.focus({ preventScroll: true });
      backTo = null;
    } else if (live) {
      opener.focus({ preventScroll: true });
    }
    runPictures();
    if (tooSlow > 1 && coarser()) drop();
    tooSlow = 0;
    // a model nobody has looked at for a while gives its memory back
    leaving = setTimeout(drop, 90000);
    if (reopen) openModel(true);
  }
  var leaving = 0, reopen = false;

  function drop() {
    if (!scene || isOpen) return;
    scene.destroy();
    scene = null;
    newCanvas();
  }

  // the room closes, or the model is lost, while a hand is on something
  function handsOff() {
    drag = scrub = null;
    fingers = [];
    loose = loose ? 1 : 0;                 // (time comes to rest)
    line.classList.remove("is-held");
    room.classList.remove("is-turning");
  }

  opener.addEventListener("click", function () { openModel(); });
  closer.addEventListener("click", function () { closeModel(); });

  // Escape closes the innermost thing first: a place, then the room
  function escape() { if (place) openPlace(null); else closeModel(); }
  room.addEventListener("cancel", function (e) { e.preventDefault(); escape(); });
  // (this comes a little late: the room may be open again)
  room.addEventListener("close", function () { if (isOpen && !closing && !room.open) { if (history.state && history.state.wil) history.back(); closed(); } });

  // the browser's Back closes the room, and Forward opens it again
  window.addEventListener("popstate", function () {
    var there = !!(history.state && history.state.wil);
    if (!live && !room.open) return;       // (the film runs in the box)
    if (isOpen && !there) closeModel("back");
    else if (!isOpen && there) openModel(true);
    reopen = closing && there;             // (Forward while it closes: it opens again when it has closed)
    // (after this the browser puts the page where it stood when the room was opened)
    requestAnimationFrame(keepPage);
  });
  // nothing but the browser moves the page behind the room; a scroll event comes before the next picture is painted
  function keepPage() { if (held && !backTo) putPage(); }
  window.addEventListener("scroll", keepPage, { passive: true });
  // (the page was loaded again while the room was open: one step back is the page itself)
  if (history.state && history.state.wil) history.back();

  // a link in the text to another part of this page
  room.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("a[href^='#']") : null;
    var to = a && document.getElementById(a.getAttribute("href").slice(1));
    // (a new tab or window still follows the link)
    if (!to || closing || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    backTo = to;
    history.replaceState(null, "", a.getAttribute("href"));   // the room's step in the history becomes this link's
    to.scrollIntoView({ behavior: "instant", block: "start" });
    closeModel();
  });

  /* ── Fetching ── */
  var got = { land: 0, engine: 0, scene: 0 };
  var fetching = null;

  // the drawing's own script (the deploy has marked its address)
  function getEngine() {
    if (window.WilsonScene) return Promise.resolve();
    return new Promise(function (ok, no) {
      var s = document.createElement("script");
      s.src = holder.src;
      s.onload = function () { got.engine = 1; showProgress(); if (window.WilsonScene) ok(); else no(new Error("no engine")); };
      s.onerror = function () { s.remove(); no(new Error("wilson-scene.js could not be fetched")); };
      document.head.appendChild(s);
    });
  }

  // the land, with the share of it that has arrived
  function getLand() {
    if (data && data.byteLength) return Promise.resolve();
    return fetch(marked(holder.getAttribute("data-land"))).then(function (r) {
      if (!r.ok) throw new Error("wilson-land.bin: " + r.status);
      var whole = Number(r.headers.get("Content-Length"));
      if (!whole || !r.body || !r.body.getReader) return r.arrayBuffer();
      var reader = r.body.getReader(), bits = [], length = 0;
      return reader.read().then(function next(x) {
        if (!x.done) {
          bits.push(x.value);
          length += x.value.length;
          got.land = Math.min(1, length / whole);
          showProgress();
          return reader.read().then(next);
        }
        var sum = new Uint8Array(length), at = 0;
        bits.forEach(function (b) { sum.set(b, at); at += b.length; });
        return sum.buffer;
      });
    }).then(function (buffer) { data = buffer; got.land = 1; showProgress(); });
  }

  function load() {
    if (!fetching) {
      fetching = Promise.all([getLand(), getEngine()]);
      fetching.catch(function () { fetching = null; });   // the next click tries again
    }
    return fetching;
  }

  function showProgress() {
    if (!room.classList.contains("is-ready")) fill.style.transform = "scaleX(" + (0.7 * got.land + 0.1 * got.engine + 0.2 * got.scene).toFixed(3) + ")";
  }

  // pointing at the box, or coming to it with the keyboard, starts the fetching
  function early() { if (live) load().catch(nothing); }
  frame.addEventListener("pointerenter", early);
  frame.addEventListener("pointerdown", early);
  opener.addEventListener("focus", function () { if (!isOpen && !closing) early(); });

  /* ── The model ── */
  var making = null;                       // the model that is on its way: one at a time, they would share the canvas

  // How finely the model is built. A computer that could not keep up the last
  // time, or would not start it, gets a coarser one for a week (see weigh and
  // judge). (Under its first name, wilson-fineness, this is wrong for many:
  // then Chrome on Windows would not start the model, however coarse it was.)
  var TIERS = ["high", "mid", "low"], WEEK = 6048e5, weak = 0, tooSlow = 0;
  try {
    var noted = (localStorage.getItem("wilson-detail") || "").split(" ");   // how much coarser, and since when
    if (Date.now() - noted[1] < WEEK) weak = clamp(Number(noted[0]) || 0, 0, 2);
  } catch (e) { /* storage unavailable */ }
  function strength() {
    var small = window.matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency || 8) < 4;
    return TIERS[Math.max(small ? 1 : 0, weak)];
  }
  // a coarser one from now on, also when the page is opened again; the
  // coarsest there is when it would not start
  function coarser(failed) {
    var i = TIERS.indexOf(strength());
    if (i > 1) return false;
    weak = failed ? 2 : i + 1;
    try { localStorage.setItem("wilson-detail", weak + " " + Date.now()); } catch (e) { /* storage unavailable */ }
    return true;
  }

  /* How sharp the picture can be here. Before anyone sees it the model draws
     some pictures while time runs, first with a quarter of the points, then
     with half of them, and what that takes tells how many points there can be.
     Gives back the first of the two. (judge goes on from there.) */
  var SOON = 13, SLOW = 22, LATE = 11;     // ms for a picture: what is hoped for, when the model is too fine, and what a screen of 120 a second surely does not get
  function weigh(s) {
    calmest = 1;
    s.quality(quality = 0.5);
    resizeScene(s);
    return s.cost().then(function (few) {
      if (!(few < SLOW)) return weighRest(s, few).then(function () { return few; });
      s.quality(0.75);
      return s.cost().then(function (more) {
        // some of it goes with the number of points, the rest is always the same
        var points = Math.max(more - few, 0.1) / (0.5625 - 0.25), rest = Math.max(few - points * 0.25, 0);
        var can = Math.sqrt(Math.max(SOON - rest, rest * 0.6) / points);
        s.quality(quality = can > 0.9 ? 1 : Math.max(0.5, can));
        least = rest + points * quality * quality > LATE ? TWO : 0;
        return weighRest(s, rest + points * quality * quality).then(function () { return few; });
      });
    });
  }

  /* The picture at rest (see rest) may take longer, for nobody sees that it
     comes later. But not longer than LONG, or the first move of the hand would
     have to wait for it: then it has fewer points too. live: how long one takes
     while something moves. */
  var LONG = 100, calmest = 1, BEAT = 60, beat = BEAT;
  function weighRest(s, live) {
    function heavy(ms) {
      if (ms > LONG) { calmest = Math.sqrt(LONG / ms); resizeScene(s); }
      beat = Math.max(BEAT, 1.5 * Math.min(ms, LONG));   // (the card has a rest between two of them)
    }
    var ms = live * resizeScene(s);
    if (ms < 4 * LONG) return s.cost(true).then(function (is) { heavy(is || ms); });
    heavy(ms || LONG);
    return Promise.resolve();
  }

  // a model that has been weighed
  function build() {
    // The graphics card would not have it: as light as it can be the next time.
    // (Where nothing can be drawn at all, that is not the model's fault.)
    function refused() {
      if (canvas.getContext("webgl2")) coarser(true);
      throw new Error("the drawing did not start");
    }
    got.scene = 0.1;
    showProgress();
    madeCalm = calm.matches;
    return Promise.resolve(window.WilsonScene.create(canvas, {
      data: data, reduced: calm.matches, tier: strength(),
      told: function (k) { got.scene = 0.1 + 0.7 * k; showProgress(); }
    })).then(function (s) {
      if (!s) refused();
      if (calm.matches) return s;          // (one picture for each press: that may take its time)
      return weigh(s).then(function (ms) {
        if (isNaN(ms)) refused();
        var fine = strength();
        while (ms > SLOW && coarser()) ms *= 0.6;
        if (strength() === fine) return s;
        // far too much for this computer: a coarser one instead, at once
        s.destroy();
        newCanvas();
        return build();
      });
    });
  }

  function make() {
    if (making) return making;
    making = build().then(function (s) {
      making = null;
      scene = s;
      got.scene = 1;
      showProgress();
      gaps = [];
      slowest = shaky = 0;
      settled = rested = false;
      calmSince = 0;
      warm = 12;
      if (isOpen && !closing && grown) wakeUp();
    });
    making.catch(function () { making = null; });
    return making;
  }

  // The first frame stands exactly where the picture does and fades in over
  // it; then the camera makes room for the text.
  function wakeUp() {
    free = pictureRoom();
    freePace = 0.5;
    resizeScene();
    scene.place(place);
    railAt = calm.matches ? null : { x: 1, v: 0 };   // the line of the fetching runs back and is the time line
    last = 0;
    veilDue = true;                        // (a new model has not seen it yet)
    draw(performance.now(), 0, true);
    room.classList.remove("is-drawn");
    canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: calm.matches ? 200 : 800, easing: "ease-in-out" }).onfinish = function () { room.classList.add("is-drawn"); };
    if (!known) room.classList.add("is-new");
    room.classList.add("is-ready");
    measureRoom();
    if (calm.matches) free = freeTo.slice();
    wake();
  }

  // It cannot be shown: back to the box, which has the film instead.
  function giveUp(err) {
    if (window.console) console.warn("The 3D model could not be shown, so there is a film of it instead.", err);
    scene = null;
    function instead() { flatten(".wil-instead"); leadTo(one(".wil-how"), "nearest"); }
    if (!isOpen) { instead(); return; }
    live = false;
    closeModel();
    (function wait() { if (isOpen) setTimeout(wait, 50); else instead(); })();
  }

  /* The browser can take the drawing context away: Safari does, from a page in
     the background, and so does a graphics card that is given too much to do.
     The picture of the step stands in until it is back. */
  var losses = 0;                          // how often, while the reader was looking
  function lost(e) {
    e.preventDefault();
    if (e.target !== canvas || !scene) return;
    scene = null;
    got.scene = 0;
    stopPlaying();
    handsOff();
    standAt(step);
    still.src = pictureOf(step);
    room.classList.remove("is-ready");
    showProgress();
    if (isOpen && !document.hidden) {
      coarser();
      if (++losses > 1) { giveUp(new Error("the drawing was lost again")); return; }
    }
    var mine = canvas;
    // it does not come back by itself: a new canvas, and if that fails too, the film
    setTimeout(function again() {
      if (scene || making || canvas !== mine || !live) return;
      if (document.hidden) { setTimeout(again, 1500); return; }
      newCanvas();
      if (isOpen && !closing) make().catch(giveUp);
    }, 4000);
  }

  function restored(e) {
    if (e.target === canvas && !scene && isOpen && !closing) make().catch(giveUp);
  }

  function listen() {
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
  }
  listen();

  function newCanvas() {
    var fresh = canvas.cloneNode(false);
    canvas.replaceWith(fresh);
    canvas = fresh;
    listen();
  }

  // (A browser that is asked what the reader wants while it draws does not tell
  // of the change any more, so tick looks too.)
  var madeCalm = false;                    // the model that is shown was made for less motion
  function newWish() {
    if (!scene || madeCalm === calm.matches) return;
    scene.destroy();
    scene = null;
    newCanvas();
    still.src = pictureOf(clamp(step, 0, MAP));
    room.classList.remove("is-ready");
    if (isOpen && !closing) make().catch(giveUp);
  }
  calm.addEventListener("change", newWish);

  /* ── Size, and what is free for the scene ── */
  function fit() {
    var w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h || !isOpen) return;
    if (!backTo) putPage();
    size.w = w;
    size.h = h;
    calmSince = 0;
    rest(false);
    namesMeasured = false;
    measureRoom();
    free = freeTo.slice();
    fitPicture();
    if (!scene) return;
    resizeScene();
    // drawn at once: a canvas that has got a new size is empty
    if (room.classList.contains("is-ready") && !closing && !document.hidden) draw(performance.now(), 0, true);
    wake();
  }
  new ResizeObserver(fit).observe(stage);

  /* How many points the pictures have. While something moves: sharp, but never
     more than a small graphics chip can fill (and fewer where that is still too
     many, see quality). When nothing does, all the points of the screen (see
     rest). Both kinds are kept ready, so the large one may be the larger the
     smaller the other is. */
  function resizeScene(s) {
    var all = size.w * size.h, screen = Math.min(window.devicePixelRatio || 1, 2);
    function within(most) { return Math.min(screen, Math.max(1, Math.sqrt(most / all))); }
    var live = within(3.2e6), still = calm.matches ? live : within(clamp(5.6e6 - all * Math.pow(live * quality, 2), 3.2e6, 4.7e6)) * calmest;
    (s || scene).resize(size.w, size.h, live, Math.max(still, live * quality));
    return Math.max(1, Math.pow(still / (live * quality), 2));   // (so many times more at rest)
  }

  /* The picture of the box, in the room: it covers the window (the stage cuts
     off what is outside). In a tall window that would leave only a slice of
     it, so there it is as wide as the window, with soft edges. */
  function fitPicture() {
    var tall = size.w / size.h < 1.15, k = tall ? size.w / 1280 : Math.max(size.w / 1280, size.h / 720);
    view.w = 1280 * k;
    view.h = 720 * k;
    view.x = (size.w - view.w) / 2;
    view.y = tall ? free[0] + (size.h - free[0] - free[2] - view.h) / 2 : (size.h - view.h) / 2;
    still.classList.toggle("is-soft", tall);
    still.style.width = view.w + "px";
    still.style.height = view.h + "px";
    still.style.left = view.x + "px";
    still.style.top = view.y + "px";
  }

  // the free room round the block in that picture, for the model's first frame
  function pictureRoom() {
    var r = pictures.getAttribute("data-room").split(" ").map(Number), k = view.w / 1280;
    return [view.y + r[0] * k, size.w - view.x - view.w + r[1] * k, size.h - view.y - view.h + r[2] * k, view.x + r[3] * k];
  }

  function boxOf(el) {
    var s = stage.getBoundingClientRect(), b = el.getBoundingClientRect();
    return [b.left - s.left, b.top - s.top, b.right - s.left, b.bottom - s.top];
  }

  function measureRoom() {
    if (!isOpen || !size.w) return;
    var open = place && panelOf(place);
    var words = boxOf(open || one(".wil-room .wil-steps"));
    var low = boxOf(foot), sky = boxOf(closer)[3] + 50;      // (sky: the top line, and some air under it)
    if (open) words[3] = boxOf(text)[3];
    if (sideways.matches) freeTo = [sky * 0.5, 0, size.h - low[1], words[2]];
    else if (wide.matches) {
      // the block may reach in behind the text; the map and a place stand clear of it
      if (open) freeTo = [sky, 0, size.h - low[1], words[2] * 0.86];
      else if (step === MAP) freeTo = [sky + 108, 0, size.h - low[1] + 20, words[2] * 0.7];
      else freeTo = [sky, 0, size.h - low[1] + (low[1] - words[1]) * 0.36, words[2] * 0.46];
    } else freeTo = [sky, 0, size.h - words[1], 0];
    layShades(words, low, sky, !!open);
    taken = [words, low, boxOf(closer), boxOf(toggle)];
    if (room.classList.contains("is-moved")) taken.push(boxOf(viewButton));
    if (room.classList.contains("is-new")) taken.push(boxOf(hint));
    namesPlaced = "";
  }

  /* The ground under the words (see .wil-shade): each a box, and how far its
     soft edge goes outside it on each side. The page draws them over the
     picture of the step, and the model draws the same ones in its own picture
     (see drawVeil). */
  var shades = all(".wil-shade").map(function (el) {
    var under = el.getAttribute("data-under");
    // what it does: 0 all a little darker, 1 nothing above the ceiling, 2 the same for white words only
    return { el: el, under: under, does: el.classList.contains("is-plain") ? 0 : under === "bar" ? 2 : 1, on: false, now: 0, at: "", box: [0, 0, 0, 0], soft: [0, 0, 0, 0] };
  });
  function layShades(words, low, sky, open) {
    var W = size.w, H = size.h;
    var at = {
      // on the map the land fills the window: a darker sky and a darker foot
      top: step === MAP && [[0, 0, W, 24], 0, sky + 78],
      base: step === MAP && [[0, low[1] + 24, W, H], 0, 170],
      text: !open && [words, 150, 110],
      place: open && [words, 150, 110],
      foot: [[0, low[1], W, H], 0, 80],
      bar: [[0, 0, W, boxOf(room.classList.contains("is-moved") ? viewButton : toggle)[3]], 0, 130],
      hint: room.classList.contains("is-new") && [boxOf(hint), 110, 80]
    };
    shades.forEach(function (s) {
      var a = at[s.under];
      if (s.on !== !!a) s.el.classList.toggle("is-on", s.on = !!a);
      if (!a) return;                      // (it fades where it is)
      var b = a[0], l = Math.min(a[1], Math.max(0, b[0])), r = Math.min(a[1], Math.max(0, W - b[2])), t = Math.min(a[2], Math.max(0, b[1])), d = Math.min(a[2], Math.max(0, H - b[3]));
      // text standing close to the window's edge: whole all the way out
      if (l < 60) l = 0;
      if (r < 60) r = 0;
      s.box = [Math.round(l ? b[0] - l : 0), Math.round(b[1] - t), Math.round((r ? b[2] + r : W) - (l ? b[0] - l : 0)), Math.round(b[3] + d - b[1] + t)];
      s.soft = [l, t, r, d];
      var now = s.box.concat(s.soft).join(" ");
      if (now === s.at) return;
      s.at = now;
      veilDue = true;
      s.el.style.width = s.box[2] + "px";
      s.el.style.height = s.box[3] + "px";
      s.el.style.transform = "translate(" + s.box[0] + "px," + s.box[1] + "px)";
      s.el.style.setProperty("--l", l + "px");
      s.el.style.setProperty("--r", r + "px");
      s.el.style.setProperty("--t", t + "px");
      s.el.style.setProperty("--b", d + "px");
    });
  }

  /* The model darkens its own picture under the words. The page's shades lie
     under it by then, and are taken away. Each of them is blended with what
     lies behind it, and over a picture that never stands still the browser has
     to do that anew for every frame: two thirds of its own work went to that.
     What the model gets is a small map of the window, one point for every
     eight pixels. */
  var veil = { w: 0, h: 0, sum: null, map: null }, veilDue = true;

  // how dark a shade is at a place along one side of its box: from is its soft edge at the start, to the one at the end (as in the style sheet)
  function edge(at, long, from, to) {
    if (at <= 0 || at >= long) return 0;
    var k = Math.min(from ? at / from : 1, to ? (long - at) / to : 1);
    return k < 0.25 ? 0.6 * k : k < 0.5 ? 0.15 + 1.4 * (k - 0.25) : k < 0.77 ? 0.5 + (k - 0.5) / 0.75 : k < 1 ? 0.86 + (k - 0.77) * 0.14 / 0.23 : 1;
  }

  function drawVeil(dt, atOnce, again) {
    var moving = false;
    shades.forEach(function (s) {
      var to = s.on && !closing ? 1 : 0;
      if (s.now === to) return;
      s.now = atOnce ? to : to ? Math.min(1, s.now + dt / 0.3) : Math.max(0, s.now - dt / 0.3);
      veilDue = true;
      if (s.now !== to) moving = true;
    });
    var w = Math.ceil(size.w / 8), h = Math.ceil(size.h / 8), n = w * h, i, j;
    if (!veilDue && w === veil.w && h === veil.h) return moving;
    veilDue = false;
    if (w !== veil.w || h !== veil.h) veil = { w: w, h: h, sum: new Float32Array(n * 3), map: new Uint8Array(n * 4), across: new Float32Array(w) };
    var sum = veil.sum.fill(1), map = veil.map, across = veil.across;
    shades.forEach(function (s) {
      if (!s.now) return;
      for (i = 0; i < w; i++) across[i] = edge((i + 0.5) * size.w / w - s.box[0], s.box[2], s.soft[0], s.soft[2]);
      for (j = 0; j < h; j++) {
        var down = edge((j + 0.5) * size.h / h - s.box[1], s.box[3], s.soft[1], s.soft[3]) * s.now * (s.does ? 1 : 0.42);
        if (down) for (i = 0; i < w; i++) sum[(j * w + i) * 3 + s.does] *= 1 - down * across[i];
      }
    });
    for (i = 0; i < n; i++) {
      map[i * 4] = Math.round(255 * sum[i * 3]);
      map[i * 4 + 1] = Math.round(255 * (1 - sum[i * 3 + 1]));
      map[i * 4 + 2] = Math.round(255 * (1 - sum[i * 3 + 2]));
    }
    scene.veil(map, w, h, again);
    return moving;
  }

  function newWords() {
    namesMeasured = false;
    measureRoom();
    wake();
  }
  // the words change width with the language and when their font arrives
  new MutationObserver(newWords).observe(root, { attributes: true, attributeFilter: ["lang"] });
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", newWords);

  /* ── Time ── */
  // The text is read aloud (.wil-said) when it is that of the step time is on
  // its way to, not at every step it passes.
  var told = -1;
  function tell(i) {
    told = i;
    steps.forEach(function (el, k) { el.setAttribute("aria-hidden", k !== i); });
  }

  function showStep(i) {
    if (i === step) return;
    step = i;
    tell(awake() ? -1 : i);
    wil.setAttribute("data-step", i);
    steps.forEach(function (el, k) { el.classList.toggle("is-on", k === i); });
    if (place && i !== MAP) openPlace(null, true);
    measureRoom();
  }

  // The mark of the step time is on its way to changes at once, long before
  // the text: whoever presses sees that it was heard.
  var headed = -1;
  function mark(i) {
    if (i === headed) return;
    headed = i;
    stops.forEach(function (el, k) {
      if (k === i) el.setAttribute("aria-current", "step"); else el.removeAttribute("aria-current");
      el.tabIndex = k === i ? 0 : -1;      // one stop for Tab; the arrow keys go on from there
    });
  }

  /* From step to step time runs like a film, so that one sees what moves: a
     point goes evenly along the time line (film.x), and the spring draws time
     after it. So it starts and stops softly, and a press on the way changes
     its speed, or its way, without a jerk. */
  // How long the point needs for each step, in seconds; time comes to rest about
  // 1.4 seconds after it. In the sixth the continents meet, and most happens. The
  // last one is the flight in to the mountains: nothing is run faster than that.
  var SECONDS = [4.6, 4.6, 4.6, 4.6, 4.6, 6.6, 0.8];
  var LONGEST = 5.5;                         // ... and for a way over several steps, however long it is
  var FOLLOW = 0.7;                        // the pace of the spring behind it
  var HASTE = 1.5;                         // so much faster it runs after a press on the way, or a hand on time

  // least: how many times faster than the film it runs, at the least
  function roll(to, least) {
    if (calm.matches) { goal = to; return; }
    var x = film ? film.x : goal, side = to - time.x;   // (what time has followed until now)
    if ((x - time.x) * side < 0) x = time.x + time.v * FOLLOW / 2;   // the other way: it turns soon, but softly
    else if ((to - x) * side < 0) x = to;                            // it was further on already
    var sum = 0, a = Math.min(x, to), b = Math.max(x, to);
    SECONDS.forEach(function (s, i) { sum += s * Math.max(0, Math.min(b, i + 1) - Math.max(a, i)); });
    film = { x: x, rate: Math.max(least, sum / LONGEST) };
    goal = to;
    pace = FOLLOW;
  }

  // the point goes on; the way back takes half its time
  function rollOn(dt) {
    while (film.x !== goal && dt > 0) {
      var back = goal < film.x, i = back ? Math.ceil(film.x) - 1 : Math.floor(film.x);
      var end = back ? Math.max(goal, i) : Math.min(goal, i + 1);
      var speed = Math.min(film.rate / SECONDS[i], 1 / SECONDS[MAP - 1]) * (back ? 2 : 1), needs = Math.abs(end - film.x) / speed;
      film.x = needs > dt ? film.x + (back ? -speed : speed) * dt : end;
      dt -= needs;
    }
    if (film.x === goal) film = null;
  }

  // The step whose text is shown on the way: the next one after a third of the
  // way to it, since it says what one is about to see (at once on the flight to
  // the map, and from it). It never goes back, and never past the goal.
  function passing() {
    var on = goal > time.x, n = on ? Math.floor(time.x) : Math.ceil(time.x);
    var late = (on ? n : n - 1) === MAP - 1 ? 0 : 1 / 3;
    if (Math.abs(time.x - n) > late) n += on ? 1 : -1;
    return on ? Math.min(goal, Math.max(step, n)) : Math.max(goal, Math.min(step, n));
  }

  // at a step at once, without a way to it
  function standAt(i) {
    film = null;
    loose = 0;
    time.x = goal = i;
    time.v = 0;
  }

  // by the wheel or a finger, in steps: free while it lasts
  function push(by, runsOut) {
    stopPlaying();
    film = null;
    var t = performance.now();
    if (!loose) goal = time.x;             // it goes on from what is seen
    goal = clamp(goal + by, 0, MAP);
    if (by) way = by > 0 ? 1 : -1;
    if (!loose || !runsOut) loose = t + 170;
    pace = 0.24;
    used();
    wake();
  }

  // let go: it is drawn on to the next whole step, the way it was going
  function settle() {
    loose = 0;
    var low = Math.floor(goal + 0.0001), part = goal - low;
    roll(clamp(way > 0 ? (part > 0.15 ? low + 1 : low) : (part < 0.85 ? low : low + 1), 0, MAP), HASTE);
  }

  function goTo(i) {
    i = clamp(i, 0, MAP);
    var left = goal - time.x;              // the way it still has
    stopPlaying();
    if (place) openPlace(null, true);
    loose = 0;
    if (i === goal && Math.abs(left) > 0.02) {   // asked for once more on the way there: in a moment, then
      film = null;
      pace = clamp(0.42 + 0.12 * Math.abs(left), 0.42, 1.15);
    } else roll(i, film && left * (i - time.x) > 0 ? film.rate * HASTE : 1);
    mark(i);
    if (!film) showStep(i);
    used();
    wake();
  }

  // the next whole step from where time is heading
  function stepBy(d) { goTo(d > 0 ? Math.floor(goal + 0.02) + 1 : Math.ceil(goal - 0.02) - 1); }

  // (in a low window the text may be longer than its place)
  function isLong(words) { return words.scrollHeight > words.clientHeight + 1; }

  var sweep = { x: 0, y: 0, way: "", most: 0, at: 0 };

  room.addEventListener("wheel", function (e) {
    var words = e.target.closest ? e.target.closest(".wil-panel, .wil-step") : null;
    if (words && isLong(words) && !e.ctrlKey) return;   // a long text scrolls
    e.preventDefault();
    if (!scene || closing) return;
    var unit = e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? size.h : 1, dy = e.deltaY * unit, dx = e.deltaX * unit;
    if (e.ctrlKey) { zoomTo(zoom.to - clamp(dy, -28, 28) * 0.01); return; }   // (a pinch on a trackpad comes as this too)
    // A sweep over a trackpad goes one way, up and down or sideways, though the
    // fingers stray: the way is chosen when it has come a few pixels, and
    // changes only when it clearly goes the other way.
    var t = performance.now(), across, along;
    if (t - sweep.at > 160) sweep = { x: 0, y: 0, way: "", most: 0 };
    sweep.at = t;
    if (!sweep.way) {
      dx = sweep.x += dx;
      dy = sweep.y += dy;
      if (Math.hypot(dx, dy) < 6) return;
    }
    across = Math.abs(dx);
    along = Math.abs(dy);
    if (!sweep.way || (sweep.way === "turn" ? along > 3 * across + 6 : across > 3 * along + 6)) sweep.way = across > along ? "turn" : "time";
    if (sweep.way === "turn") { turnBy(dx / 420, 0); return; }
    if (calm.matches) { wheelStep(dy); return; }
    // (it runs out in ever smaller bits, which should not keep time from coming
    // to rest; but fingers that go slowly all the way do move it)
    sweep.most = Math.max(sweep.most, along);
    push(clamp(dy, -240, 240) / 360, along < 2 && sweep.most > 8);
  }, { passive: false });

  // (Safari on a Mac tells of a pinch on the trackpad in its own way, and
  // would make the whole page larger)
  var pinchFrom = 0;
  room.addEventListener("gesturestart", function (e) { e.preventDefault(); pinchFrom = zoom.to; });
  room.addEventListener("gesturechange", function (e) {
    e.preventDefault();
    if (awake() && !fingers.length && e.scale > 0) zoomTo(pinchFrom + Math.log(e.scale));
  });

  // less motion: the wheel goes a whole step at a time
  var wheeled = 0, wheelRest = 0;
  function wheelStep(dy) {
    var t = performance.now();
    if (t < wheelRest) return;
    wheeled = wheeled * dy < 0 ? dy : wheeled + dy;
    if (Math.abs(wheeled) < 60) return;
    wheelRest = t + 420;
    stepBy(wheeled);
    wheeled = 0;
  }

  /* ── The time line ── */
  var scrub = null, railAt = { x: 1, v: 0 };
  line.addEventListener("pointerdown", function (e) {
    if (!scene || (e.pointerType === "mouse" && e.button !== 0)) return;
    scrub = { id: e.pointerId, x: e.clientX, on: false, rail: rail.getBoundingClientRect() };
  });
  line.addEventListener("pointermove", function (e) {
    if (!scrub || e.pointerId !== scrub.id) return;
    if (!scrub.on) {
      if (!e.buttons) { scrub = null; return; }   // (it was let go of outside the window)
      if (Math.abs(e.clientX - scrub.x) < 5) return;
      scrub.on = true;
      try { line.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ }
      line.classList.add("is-held");
      stopPlaying();
      if (place) openPlace(null, true);
      used();
    }
    var t = clamp((e.clientX - scrub.rail.left) / scrub.rail.width, 0, 1) * MAP, near = Math.round(t);
    film = null;
    goal = calm.matches || Math.abs(t - near) < 0.07 ? near : t;
    loose = 0;
    pace = 0.13;
    wake();
  });
  function dropLine(e) {
    if (!scrub || e.pointerId !== scrub.id) return;
    if (scrub.on) {
      line.classList.remove("is-held");
      scrubbed = performance.now();
      // close to a mark it goes there; between two it stays where it was put
      if (Math.abs(goal - Math.round(goal)) < 0.22) roll(Math.round(goal), HASTE);
      wake();
    }
    scrub = null;
  }
  var scrubbed = 0;
  // (it may be let go of beside the line)
  window.addEventListener("pointerup", dropLine);
  window.addEventListener("pointercancel", dropLine);
  stops.forEach(function (stop, i) {
    stop.addEventListener("click", function () { if (performance.now() - scrubbed > 60) goTo(i); });
  });

  /* ── Play: the whole story in about a minute, with a rest at each step ── */
  var REST = 2.9;

  // (less motion: from step to step, without the way between, so it rests longer)
  function waiting(seconds) { return seconds + (calm.matches ? 2.4 : 0); }

  function startPlaying() {
    if (!scene) return;
    if (place) openPlace(null, true);
    loose = 0;
    if (time.x > MAP - 0.02) {             // from the start again
      film = null;
      goal = 0;
      pace = 0.9;
      playing = { wait: waiting(1.4) };
    } else playing = { wait: film ? 0 : waiting(0.35) };
    room.classList.add("is-playing");
    sayPlaying(true);
    used();
    wake();
  }

  function stopPlaying() {
    if (!playing) return;
    playing = null;
    room.classList.remove("is-playing");
    sayPlaying(false);
  }

  // stopped by the reader on its way: on to the step it is closest to
  function pause() {
    stopPlaying();
    if (goal !== time.x) roll(Math.round(time.x), HASTE);
  }

  function sayPlaying(on) {
    var says = playButton.querySelectorAll("span");
    says[0].hidden = on;
    says[1].hidden = !on;
  }

  function playOn(dt) {
    if (playing.wait > 0) {
      if (film || Math.abs(time.x - goal) > 0.01) return;   // (nobody sees the last bit of the way)
      if (goal === MAP) { stopPlaying(); return; }
      playing.wait -= dt;
      if (playing.wait > 0) return;
    }
    roll(Math.floor(time.x + 0.02) + 1, 1);
    playing.wait = waiting(REST);
  }

  playButton.addEventListener("click", function () { if (playing) pause(); else startPlaying(); wake(); });

  /* ── Turning and zooming ── */
  var drag = null, fingers = [];
  var TURN = Math.PI * 2, LOW = -0.42, HIGH = 0.85, OUT = Math.log(0.6), IN = Math.log(3);

  function moved() {
    var on = Math.abs(yaw.to) > 0.03 || Math.abs(pitch.to) > 0.03 || Math.abs(zoom.to) > 0.03;
    if (on === room.classList.contains("is-moved")) return;
    room.classList.toggle("is-moved", on);
    measureRoom();
  }

  function turnBy(dx, dy) {
    turnPace = 0.12;
    yaw.to += dx;
    pitch.to = clamp(pitch.to + dy, LOW, HIGH);
    moved();
    used();
    wake();
  }

  function zoomTo(z) {
    zoom.to = clamp(z, OUT, IN);
    moved();
    used();
    wake();
  }

  function startView() {
    var turns = Math.round(yaw.x / TURN) * TURN;   // the short way round
    yaw.x -= turns;
    yaw.to = pitch.to = zoom.to = 0;
    turnPace = 0.6;
    moved();
    wake();
  }
  viewButton.addEventListener("click", function () { startView(); room.focus({ preventScroll: true }); });

  // how far a pixel turns the model: the land follows the hand
  function perPixel() { return 1 / (Math.max(210, size.w * 0.22) * Math.sqrt(Math.exp(zoom.x))); }

  function gap() { return Math.hypot(fingers[0].x - fingers[1].x, fingers[0].y - fingers[1].y) || 1; }

  function catchIt(e) { try { pane.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ } }

  function grab(e) {
    if (!awake() || (e.pointerType === "mouse" && e.button !== 0)) return;
    var onDot = e.currentTarget !== pane;  // (it may be a press on the dot, or the start of a turn)
    fingers.push({ id: e.pointerId, x: e.clientX, y: e.clientY });
    if (!onDot) catchIt(e);
    if (fingers.length === 1) {
      drag = { onDot: onDot, touch: e.pointerType !== "mouse", how: "", x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, yaw: yaw.to, pitch: pitch.to, at: time.x, trail: [] };
      if (!playing) { yaw.to = drag.yaw = yaw.x; }   // a hand on it stops its spinning
    } else if (fingers.length === 2) {
      drag = { how: "pinch", gap: gap(), zoom: zoom.x };
      loose = loose ? 1 : 0;
      used();
    } else drag = null;
  }

  function pull(e) {
    var f = fingers.filter(function (p) { return p.id === e.pointerId; })[0];
    if (!f) return;
    f.x = e.clientX;
    f.y = e.clientY;
    if (!drag) return;
    if (drag.how === "pinch") {
      if (fingers.length === 2) zoomTo(drag.zoom + Math.log(gap() / drag.gap));
      return;
    }
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.how) {
      var slack = drag.touch ? 9 : 4, far = Math.hypot(dx, dy);
      if (far < slack) return;
      if (drag.onDot) catchIt(e);
      // a finger moves time up and down, and turns the model sideways
      drag.how = drag.touch && Math.abs(dy) > Math.abs(dx) ? "time" : "turn";
      drag.x += dx * slack / far;
      drag.y += dy * slack / far;
      dx = e.clientX - drag.x;
      dy = e.clientY - drag.y;
      if (drag.how === "turn") room.classList.add("is-turning");
      else { stopPlaying(); film = null; drag.at = goal = time.x; }
      used();
    }
    var t = performance.now();
    drag.trail.push([t, e.clientX, e.clientY]);
    while (drag.trail.length > 2 && t - drag.trail[0][0] > 90) drag.trail.shift();
    if (drag.how === "turn") {
      turnPace = 0.09;
      yaw.to = drag.yaw - dx * perPixel();
      if (!drag.touch) pitch.to = clamp(drag.pitch + dy * perPixel() * 0.8, LOW, HIGH);
      moved();
    } else if (!calm.matches) {
      goal = clamp(drag.at - dy / (size.h * 0.4), 0, MAP);
      if (Math.abs(dy) > 2) way = dy < 0 ? 1 : -1;
      loose = Infinity;                    // the finger holds it
      pace = 0.1;
    }
    wake();
  }

  function letGo(e) {
    var n = fingers.length;
    fingers = fingers.filter(function (p) { return p.id !== e.pointerId; });
    if (!drag || fingers.length === n) return;
    var d = drag;
    if (d.how === "pinch" || fingers.length) { drag = null; return; }   // (a finger left behind does nothing)
    drag = null;
    room.classList.remove("is-turning");
    // the speed of the hand when it let go (none if it had stopped first)
    var a = d.trail[0], b = d.trail[d.trail.length - 1], now = performance.now(), ms = a && now - b[0] < 80 ? now - a[0] : 0;
    var vx = ms > 8 ? (b[1] - a[1]) / ms * 1000 : 0, vy = ms > 8 ? (b[2] - a[2]) / ms * 1000 : 0;
    if (d.how === "turn") {
      if (!calm.matches && Math.abs(vx) > 60) { yaw.to -= clamp(vx * perPixel(), -5, 5) * 0.32; turnPace = 0.62; }
      moved();
    } else if (d.how === "time") {
      if (calm.matches) { if (Math.abs(e.clientY - d.y0) > 40) stepBy(d.y0 - e.clientY); }
      else {
        goal = clamp(goal - clamp(vy / (size.h * 0.4) * 0.2, -0.85, 0.85), 0, MAP);
        settle();
      }
    } else if (e.type === "pointerup" && step === MAP && !place) {
      // a tap beside a place's word still finds its dot
      var s = stage.getBoundingClientRect(), near = null, far = 30;
      names.forEach(function (n) {
        if (!n.isPlace || n.shown < 0.5) return;
        var off = Math.hypot(n.at.x - (e.clientX - s.left), n.at.y - (e.clientY - s.top));
        if (off < far) { far = off; near = n; }
      });
      if (near) openPlace(near.id);
    } else if (e.type === "pointerup" && !d.onDot) pick(dotAt(e, d.touch ? 30 : 16));
    wake();
  }
  function forHand(el) {
    el.addEventListener("pointerdown", grab);
    el.addEventListener("pointermove", pull);
    el.addEventListener("pointerup", letGo);
    el.addEventListener("pointercancel", letGo);
  }
  forHand(pane);

  /* ── The keys ── */
  // (heard by the whole page: when what has the focus goes from the scene, the
  // focus falls out of the room)
  document.addEventListener("keydown", function (e) {
    if (!isOpen) return;
    if (e.key === "Escape") { e.preventDefault(); escape(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || !scene || closing) return;
    var key = e.key, on = document.activeElement, isButton = on && /^(BUTTON|A)$/.test(on.tagName);
    var words = place ? panelOf(place) : steps[step];
    if (e.shiftKey && /^Arrow/.test(key)) turnBy(key === "ArrowLeft" ? 0.16 : key === "ArrowRight" ? -0.16 : 0, key === "ArrowUp" ? -0.09 : key === "ArrowDown" ? 0.09 : 0);
    else if (key === " ") { if (isButton) return; if (playing) pause(); else startPlaying(); wake(); }
    else if (key === "+" || key === "=") zoomTo(zoom.to + 0.2);
    else if (key === "-") zoomTo(zoom.to - 0.2);
    else if (isLong(words) && /(Up|Down)$/.test(key)) {   // a long text scrolls
      var by = /^Page/.test(key) ? words.clientHeight - 40 : 44;
      words.scrollBy({ top: /Down$/.test(key) ? by : -by, behavior: calm.matches ? "instant" : "smooth" });
    }
    else if (key === "ArrowRight" || key === "ArrowDown" || key === "PageDown") stepBy(1);
    else if (key === "ArrowLeft" || key === "ArrowUp" || key === "PageUp") stepBy(-1);
    else if (key === "Home") goTo(0);
    else if (key === "End") goTo(MAP);
    else return;
    e.preventDefault();
    if (stops.indexOf(on) >= 0) stops[headed].focus({ preventScroll: true });
  });

  /* ── The hint, until the reader has found out ── */
  var known = false;
  try { known = localStorage.getItem("wilson") === "known"; } catch (e) { /* storage unavailable */ }
  function used() {
    if (!room.classList.contains("is-new")) return;
    known = true;
    try { localStorage.setItem("wilson", "known"); } catch (e) { /* storage unavailable */ }
    room.classList.remove("is-new");
    measureRoom();
  }

  /* ── Names on the scene ──
     The engine says where each spot is in the window. The word stands above
     its spot on a thin line, or beside or below it: wherever it is clear of the
     other words, the other spots, the buttons and the text.
     Only what matters most at a step is written out, or the words would hide
     the model. The others are dots, and say their name when they are pointed
     at, have the focus or are pressed. Close by there is room for more words. */
  // for each step: how many are written out, and its names, the most important first
  var SAID = [
    [0],
    [3, "faults", "thinned", "melt", "riftvalley"],
    [3, "newcrust", "baremantle", "neck", "blocks", "caldera"],
    [3, "ridge", "islands", "sediment", "shelf"],
    [4, "slab", "trench", "arc", "ridge", "chamber", "dikes", "islands"],
    [3, "slab", "terrane", "trench", "wedge", "arc", "chamber", "dikes"],
    [3, "suture2", "root", "foreland", "pluton"],
    [0]
  ];
  var HIT = 14;                            // a dot can be hit this far from its middle
  function Name(el) {
    this.el = el;
    this.id = el.getAttribute("data-name");
    this.word = el.querySelector(".wil-word");
    this.lead = el.querySelector(".wil-lead");
    this.spot = el.querySelector(".wil-spot");   // the button on its dot
    this.isPlace = el.classList.contains("wil-place");
    // a few stand best under their spot, to one side of it (which one, and how
    // many px under it): above it they would hide what they are about
    var below = (el.getAttribute("data-below") || "").split(" ");
    this.below = { left: -1, right: 1 }[below[0]] || 0;
    this.deep = Number(below[1]) || 0;
    // a place's word is a button: its touch area reaches this far outside the letters
    this.pad = this.isPlace ? 8 : 0;
    this.air = this.isPlace ? 11 : 0;
    this.at = { x: 0, y: 0, on: 0 };
    this.w = this.h = 0;
    this.to = null;                        // where the word is to stand
    this.up = this.dx = this.foot = 0;     // where it stands as drawn
    this.fit = this.fitTo = 1;
    this.shown = -1;
    this.alone = false;
    this.was = { x: 0, y: 0 };
    this.rank = 0;
    this.dot = false;                      // only a dot ...
    this.close = false;                    // ... and so close to one that matters more that it stays away
  }
  var names = all(".wil-name").map(function (el) { return new Name(el); });
  var namesMeasured = false, namesPlaced = "", namesOn = true;

  // the one dot that says its name now: the one pointed at, or else the one that was pressed
  var pointed = null, picked = null, saying = null;
  function say() {
    var n = pointed || picked;
    if (n && !n.dot) n = null;
    if (n === saying) return;
    if (saying) saying.el.classList.remove("is-said");
    if (n) n.el.classList.add("is-said");
    saying = n;
  }
  function pick(n) { picked = n; say(); }

  // the dot at a press beside it
  function dotAt(e, far) {
    var s = stage.getBoundingClientRect(), near = null;
    names.forEach(function (n) {
      if (!n.dot || n.close || n.shown < 0.5) return;
      var off = Math.hypot(n.at.x - (e.clientX - s.left), n.at.y - (e.clientY - s.top));
      if (off < far) { far = off; near = n; }
    });
    return near;
  }

  names.forEach(function (n) {
    if (!n.spot) return;
    forHand(n.spot);
    n.spot.addEventListener("click", function () { pick(picked === n ? null : n); });
    function point(on) { if (on) pointed = n; else if (pointed === n) pointed = null; say(); }
    n.spot.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") point(true); });
    n.spot.addEventListener("pointerleave", function () { point(false); });
    n.spot.addEventListener("focus", function () { if (n.spot.matches(":focus-visible")) point(true); });
    n.spot.addEventListener("blur", function () { point(false); });
  });

  // Where a word may stand: above its spot on a line (up, and which way it
  // leans), beside it, or just below. The cheapest ones are the ones to prefer.
  var SPOTS = [];
  [28, 50, 72, 96, 122].forEach(function (up) {
    [0, 1, -1].forEach(function (lean) { SPOTS.push({ up: up, lean: lean, cost: up / 24 + (lean ? 0.7 : 0) }); });
  });
  SPOTS.push({ up: 0, lean: 1, cost: 2.1 }, { up: 0, lean: -1, cost: 2.3 });
  [26, 48].forEach(function (down) {
    [0, 1, -1].forEach(function (lean) { SPOTS.push({ up: -down, lean: lean, cost: 2.4 + down / 22 + (lean ? 0.6 : 0) }); });
  });

  function measureNames() {
    names.concat(layers).forEach(function (n) { n.w = n.word.offsetWidth; n.h = n.word.offsetHeight; });
    namesMeasured = true;
    namesPlaced = "";
  }

  // how much two boxes [left, top, right, bottom] cover each other: 1 is 5 px or more
  function meet(a, b) {
    var x = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
    var y = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
    return x > 0 && y > 0 ? Math.min(1, x / 5, y / 5) : 0;
  }

  // the word of n on spot number i, and what is wrong with it there. A new
  // spot must be clear by some pixels more than the one it stands on now, so
  // that no word hops to and fro.
  function stand(n, i) {
    var s = SPOTS[i], beside = s.up === 0, more = n.to && n.to.spot !== i ? 6 : 0;
    var up = s.up * (size.w < 769 ? 1 : 1.25), own = n.below && s.up === -26 && s.lean === n.below;
    if (own) up = -n.deep;
    var x = n.at.x + (beside ? (s.lean > 0 ? 9 : -9 - n.w) : s.lean === 0 ? -n.w / 2 : s.lean > 0 ? -12 : 12 - n.w);
    var kept = clamp(x, 10, Math.max(10, size.w - 10 - n.w));
    // the word's foot, seen from the spot
    var foot = beside ? n.h / 2 : up > 0 ? n.pad - up : n.h - up - n.pad;
    var box = [kept - 4, n.at.y + foot - n.h - 1, kept + n.w + 4, n.at.y + foot + 1];
    var ink = [box[0] + n.pad - more, box[1] + n.air - more / 2, box[2] - n.pad + more, box[3] - n.air + more / 2];
    var cost = beside && n.isPlace ? (s.lean < 0 ? 1.1 : 0.8) : own ? 0 : s.cost;
    // pushed in from the edge of the window
    cost += beside ? 70 * Math.min(1, Math.abs(kept - x) / 6) : n.at.x < kept + 3 || n.at.x > kept + n.w - 3 ? 40 : Math.abs(kept - x) / 30;
    cost += 50 * clamp((8 - ink[1] - more / 2) / 6, 0, 1);
    // over the text or a button
    taken.forEach(function (b) { cost += 50 * meet(ink, b); });
    return {
      spot: i, cost: cost, up: up, dx: kept - n.at.x, foot: foot, box: box, ink: ink,
      pole: [n.at.x - 1, n.at.y - Math.max(up, 0), n.at.x + 1, n.at.y - Math.min(up, 0)]
    };
  }

  // What the best spot for n costs, clear of the words that stand already; n.to is that spot.
  function choose(n, words) {
    var best = null, least = Infinity;
    n.may.forEach(function (m) {
      var cost = m.cost;
      words.forEach(function (other) {
        var w = other.to;
        if (other === n || !w) return;
        cost += 60 * meet(m.ink, w.ink) + 4 * meet(m.box, w.box);
        if (meet(m.pole, w.ink)) cost += 12;
        if (meet(m.ink, w.pole)) cost += 12;
      });
      if (n.to && n.to.spot === m.spot) cost -= 0.4;
      if (cost < least) { least = cost; best = m; }
    });
    n.to = best;
    return least;
  }

  function placeNames(list, many) {
    // the nearest (lowest) spot chooses first, so its line stays short
    list.sort(function (a, b) { return b.at.y - a.at.y; });
    list.forEach(function (n) {
      n.may = SPOTS.map(function (s, i) { return stand(n, i); });
      n.may.forEach(function (m) {
        list.forEach(function (other) {
          if (other === n) return;
          // not over another spot, and no line through one
          var o = other.at;
          if (o.x > m.ink[0] - 3 && o.x < m.ink[2] + 3 && o.y > m.ink[1] - 3 && o.y < m.ink[3] + 3) m.cost += 14;
          // (nor so close beside one that the dot seems to be this word's)
          else if (o.x > m.ink[0] - 18 && o.x < m.ink[2] + 18 && o.y > m.ink[1] - 2 && o.y < m.ink[3] + 2) m.cost += 7;
          if (Math.abs(o.x - n.at.x) < 7 && o.y > m.pole[1] - 6 && o.y < m.pole[3] + 6) m.cost += 9;
        });
      });
      n.to = n.to ? n.may[n.to.spot] : null;   // the choice until now, at today's place
    });
    // everyone chooses, then chooses again now that they know what the others took
    var words = list.filter(function (n) { return n.isPlace || n.rank < many[0]; });
    for (var round = 0; round < 3; round++) {
      words.forEach(function (n) {
        var cost = choose(n, words);
        n.fitTo = n.isPlace && !n.under ? 1 : +(cost < 40);
      });
    }
    if (onThePlaces(list)) return;
    // where there is no room for a word its dot is left, and where there is room to spare more of them are written
    words = words.filter(function (n) { return n.fitTo && !n.under; });
    list.slice().sort(function (a, b) { return a.rank - b.rank; }).forEach(function (n) {
      var in_ = words.indexOf(n) >= 0, was = !n.dot;
      n.fitTo = 1;
      if (!in_ && !n.under && words.length < many[1] && choose(n, words) < (was ? 14 : 9)) { words.push(n); in_ = true; }
      n.dot = !in_;
    });
    list.forEach(function (n) {
      if (!n.dot) { n.close = false; return; }
      choose(n, words);
      // (nor may it lie so close to a word or a key that they cannot be told apart by a finger)
      var hit = [n.at.x - HIT, n.at.y - HIT, n.at.x + HIT, n.at.y + HIT];
      n.close = list.some(function (o) { return o.rank < n.rank && Math.hypot(o.at.x - n.at.x, o.at.y - n.at.y) < (n.close ? 24 : 20); });
      if (taken.some(function (b) { return meet(hit, b); })) n.under = true;
    });
  }

  // (of the map every name is a key to its place, so they are all written out)
  function onThePlaces(list) { return list.some(function (n) { return n.isPlace; }); }

  // a dot is a button that says the name; a name that is written out is just a word
  function tellDot(n) {
    var now = n.close ? 2 : +n.dot;
    if (n.kind === now) return;
    n.kind = now;
    n.el.classList.toggle("is-dot", n.dot);
    n.el.classList.toggle("is-close", n.close);
    n.spot.hidden = now !== 1;
    if (now === 1) n.word.setAttribute("aria-hidden", "true"); else n.word.removeAttribute("aria-hidden");   // (one of the two is read aloud)
    if (picked === n && now !== 1) picked = null;
    say();
  }

  function put(n, what, el, value) {
    if (n[what] === value) return;
    n[what] = value;
    el.style.transform = value;
  }

  function drawNames(dt, atOnce) {
    if (!namesMeasured) measureNames();
    var onMap = step === MAP && time.x > MAP - 0.45;
    // how many are written out whatever it takes, and how many where there is room: more of them when the model is seen from close by
    var said = SAID[clamp(step, 0, MAP)], many = [said[0], said[0] + Math.floor(Math.max(0, Math.exp(zoom.x) - 1) / 0.35 + 0.01)];
    var list = [], today = step + "/" + many[1] + " ", moving = false, changed = false;
    names.forEach(function (n) {
      scene.anchor(n.id, n.at);
      var on = namesOn ? clamp(n.at.on || 0, 0, 1) : 0;
      if (n.isPlace && (!onMap || (place && place !== n.id))) on = 0;
      if (n.at.x > size.w - 6 || n.at.x < 6 || n.at.y < 6 || n.at.y > size.h - 6) on = 0;
      n.on = on;
      if (on <= 0.01) return;
      // its spot lies under the text or a button
      n.under = taken.some(function (b) { return n.at.x > b[0] && n.at.x < b[2] && n.at.y > b[1] && n.at.y < b[3]; });
      var no = said.indexOf(n.id);
      n.rank = n.isPlace ? 0 : no < 0 ? 99 : no - 1;
      list.push(n);
      today += n.id + (n.under ? "- " : " ");
      if (Math.abs(n.at.x - n.was.x) + Math.abs(n.at.y - n.was.y) > 0.3) changed = true;
    });
    if (changed || today !== namesPlaced) {
      list.forEach(function (n) { n.was.x = n.at.x; n.was.y = n.at.y; });
      placeNames(list, many);
      list.forEach(function (n) { if (n.under) n.fitTo = 0; });
      namesPlaced = today;
    }

    var k = atOnce ? 1 : 1 - Math.exp(-dt / 0.11);
    names.forEach(function (n) {
      if (n.on <= 0.01) {
        if (n.shown !== 0) { n.el.style.visibility = "hidden"; n.el.style.opacity = "0"; n.shown = 0; n.to = null; }
        if (picked === n) pick(null);
        return;
      }
      if (n.spot) tellDot(n);
      if (n.shown <= 0 || n.dot) { n.up = n.to.up; n.dx = n.to.dx; n.foot = n.to.foot; n.fit = n.fitTo; }
      n.fit += (n.fitTo - n.fit) * k;
      n.up += (n.to.up - n.up) * k;
      n.dx += (n.to.dx - n.dx) * k;
      n.foot += (n.to.foot - n.foot) * k;
      if (Math.abs(n.to.up - n.up) + Math.abs(n.to.dx - n.dx) + Math.abs(n.to.foot - n.foot) > 0.5 || Math.abs(n.fitTo - n.fit) > 0.02) moving = true;
      var alone = place === n.id;          // an open place keeps its dot; its name is the heading of the text
      var o = Math.round(n.on * n.fit * 100) / 100;
      put(n, "elAt", n.el, "translate3d(" + n.at.x.toFixed(1) + "px," + n.at.y.toFixed(1) + "px,0)");
      put(n, "leadAt", n.lead, "scaleY(" + (alone ? 0 : n.up.toFixed(1)) + ")");
      put(n, "wordAt", n.word, "translate3d(" + n.dx.toFixed(1) + "px," + n.foot.toFixed(1) + "px,0)");
      if (alone !== n.alone) { n.alone = alone; n.el.classList.toggle("is-alone", alone); }
      if (o !== n.shown) {
        n.el.style.opacity = o;
        n.el.style.visibility = o > 0.02 ? "visible" : "hidden";
        n.shown = o || 0.001;              // (hidden, but still in its place)
      }
    });
    return drawLayers(k) || moving;
  }

  /* ── The layers of the old continent ──
     Each name stands in its own layer, on the side of the block. To the right
     of them are two brackets, for what the layers are together: the crust, and
     the lithosphere. The engine says where the layers are (scene.section), so
     a bracket always reaches just as far as what it stands for. They stand in
     the free air beside the block, or on its side where there is no room. */
  var layers = all(".wil-layer").map(function (el) {
    return { el: el, id: el.getAttribute("data-name"), word: el.querySelector(".wil-word"), brace: el.querySelectorAll("path"), w: 0, h: 0, fit: -1, shown: 0 };
  });
  var layer = {};
  layers.forEach(function (n) { layer[n.id] = n; });
  var cut = { x: [], y: [], on: 0, parts: 0, corner: 0, end: 0, within: 0 };
  var REACH = 11;                          // how far the point of a bracket stands out

  // may n be here? Not over the text or a button, and not half out of the window
  function isFree(box) {
    return box[0] > 6 && box[1] > 6 && box[2] < size.w - 6 && box[3] < size.h - 6 && !taken.some(function (b) { return meet(box, b); });
  }

  // a bracket from the origin to (x, y), its point to the right
  function braceTo(x, y) {
    var r = Math.min(12, y / 4), half = REACH / 2;
    function p(out, down) { return (out + x * down / y).toFixed(1) + "," + down.toFixed(1); }
    return "M" + p(0, 0) + "C" + p(half * 0.8, 0) + " " + p(half, r * 0.4) + " " + p(half, r) + "L" + p(half, y / 2 - r) +
      "C" + p(half, y / 2 - r * 0.4) + " " + p(half * 1.2, y / 2) + " " + p(REACH, y / 2) + "C" + p(half * 1.2, y / 2) + " " + p(half, y / 2 + r * 0.4) + " " + p(half, y / 2 + r) +
      "L" + p(half, y - r) + "C" + p(half, y - r * 0.4) + " " + p(half * 0.8, y) + " " + p(0, y);
  }

  // the word n between the upper sides of two layers, its middle x px from the block's corner
  function onLayer(n, x, from, to) {
    scene.section(x, cut);
    var midX = (cut.x[from] + cut.x[to]) / 2, midY = (cut.y[from] + cut.y[to]) / 2, high = cut.y[to] - cut.y[from];
    if (n.id === "asthenosphere") { midX = cut.x[to]; midY = cut.y[to]; high *= 2; }     // (this one has no lower side: it goes over into the dark)
    n.x = midX - n.w / 2;
    n.y = midY + n.h / 2;
    n.fits = high > (n.fit > 0.5 ? 17 : 20) && isFree([n.x - 4, n.y - n.h, n.x + n.w + 4, n.y]);
  }

  // the bracket of n over the layers down to the upper side of number to, x px from the corner, and its word
  function bracket(n, x, to) {
    scene.section(x, cut);
    n.x = cut.x[0];
    n.y = cut.y[0];
    var dx = cut.x[to] - n.x, dy = cut.y[to] - n.y, out = dx / 2 + REACH + 7;
    n.fits = dy > n.h && isFree([n.x + Math.min(dx, 0), n.y, n.x + out + n.w, n.y + dy]);
    if (n.fits) {
      var d = braceTo(dx, dy);
      if (d !== n.path) { n.path = d; n.brace.forEach(function (p) { p.setAttribute("d", d); }); }
    }
    n.out = out;
    n.foot = dy / 2 + n.h / 2;
  }

  function drawLayers(k) {
    scene.section(0, cut);
    var on = namesOn ? cut.on : 0, parts = namesOn ? cut.parts : 0, moving = false;
    if (on > 0.01) {
      var crust = layer.crust, whole = layer.lithosphere;
      var second = REACH + 7 + crust.w + 13, wide = second + REACH + 7 + whole.w;
      // where the inner bracket stands, from the corner: in the air if there is room, or on the side of the block
      var first = Math.min(cut.end - cut.corner + 9, size.w - 16 - wide - cut.corner);
      first += (Math.min(first, -8 - wide) - first) * cut.within;
      var last = Math.min(first, 9) - 18;                           // where the names end
      onLayer(layer.uppercrust, last - layer.uppercrust.w / 2, 0, 1);
      onLayer(layer.lowercrust, last - layer.lowercrust.w / 2, 1, 2);
      onLayer(layer.mantle, last - layer.mantle.w / 2, 2, 3);
      onLayer(layer.asthenosphere, last - layer.asthenosphere.w / 2, 3, 4);
      layer.uppercrust.fits = layer.lowercrust.fits = layer.uppercrust.fits && layer.lowercrust.fits;
      bracket(crust, first, 2);
      bracket(whole, first + second, 3);
    }
    layers.forEach(function (n) {
      var now = /^(upper|lower)/.test(n.id) ? parts : on;
      if (now <= 0.01) {
        if (n.shown !== 0) { n.el.style.visibility = "hidden"; n.el.style.opacity = "0"; n.shown = 0; n.fit = -1; }
        return;
      }
      n.fit = n.fit < 0 ? +n.fits : n.fit + (n.fits - n.fit) * k;
      if (Math.abs(n.fits - n.fit) > 0.02) moving = true;
      put(n, "elAt", n.el, "translate3d(" + n.x.toFixed(1) + "px," + n.y.toFixed(1) + "px,0)");
      if (n.brace.length) put(n, "wordAt", n.word, "translate3d(" + n.out.toFixed(1) + "px," + n.foot.toFixed(1) + "px,0)");
      var o = Math.round(now * n.fit * 100) / 100;
      if (o === n.shown) return;
      n.el.style.opacity = o;
      n.el.style.visibility = o > 0.02 ? "visible" : "hidden";
      n.shown = o || 0.001;
    });
    return moving;
  }

  toggle.addEventListener("click", function () {
    namesOn = !namesOn;
    var says = toggle.querySelectorAll("span");
    says[0].hidden = !namesOn;
    says[1].hidden = namesOn;
    measureRoom();
    wake();
  });

  /* ── The places of the map ── */
  function panelOf(id) {
    for (var i = 0; i < panels.length; i++) if (panels[i].getAttribute("data-place") === id) return panels[i];
    return null;
  }

  var focusOn = null;

  function openPlace(id, quietly) {
    if (id === place || (id && !panelOf(id))) return;
    var before = place;
    place = id;
    panels.forEach(function (p) { p.classList.toggle("is-on", p === panelOf(id)); });
    room.classList.toggle("has-place", !!id);
    if (id) {
      panelOf(id).scrollTop = 0;
      // the heading takes the focus, so the text is read aloud and Tab goes on from there
      if (!quietly) panelOf(id).querySelector("h4").focus({ preventScroll: true });
      used();
    } else if (text.contains(document.activeElement)) {
      if (!quietly) focusOn = before;      // its name takes the focus back as soon as it can be seen
      room.focus({ preventScroll: true });
    }
    measureRoom();
    freePace = 0.35;
    if (scene) {
      change(function () { scene.place(id); });
      flyUntil = performance.now() + 2200;
      startView();                         // a place is seen from its own side first
    }
    wake();
  }

  function giveFocusBack() {
    // (not when the reader has gone on to something else meanwhile)
    if (place || step !== MAP || document.activeElement !== room) { focusOn = null; return; }
    names.forEach(function (n) {
      if (n.id !== focusOn || n.shown < 0.3) return;
      focusOn = null;
      n.word.focus({ preventScroll: true });
    });
  }

  names.forEach(function (n) {
    if (n.isPlace) n.word.addEventListener("click", function () { openPlace(n.id); });
  });
  one(".wil-next").addEventListener("click", function () {
    var ids = panels.map(function (p) { return p.getAttribute("data-place"); });
    openPlace(ids[(ids.indexOf(place) + 1) % ids.length]);
  });
  one(".wil-back").addEventListener("click", function () { openPlace(null); });

  /* ── Less motion: the old picture fades away over the new one ── */
  var was = null;
  function change(what) {
    if (!calm.matches || !scene || !canvas.width || !room.classList.contains("is-ready")) { what(); return; }
    scene.frame(performance.now());
    if (was) was.remove();
    var mine = was = document.createElement("canvas");
    mine.className = "wil-was";
    mine.setAttribute("aria-hidden", "true");
    mine.width = canvas.width;
    mine.height = canvas.height;
    var pen = mine.getContext("2d");
    if (pen) {
      pen.drawImage(canvas, 0, 0);
      canvas.insertAdjacentElement("afterend", mine);
      mine.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, fill: "forwards" }).onfinish = function () { mine.remove(); };
    }
    what();
  }

  /* ── Drawing ── */
  function awake() { return isOpen && !closing && scene && !document.hidden && room.classList.contains("is-ready"); }

  function ask() {
    if (raf || !awake()) return;
    if (nap) { clearTimeout(nap); nap = 0; }
    raf = requestAnimationFrame(tick);
  }

  function wake() {
    stirred = performance.now();
    ask();
  }

  // what the model says when it has drawn: does anything on it move by itself?
  var moves = false, drawnAt = 0;

  // onlyWords: the picture stays as it is, but not what stands on it
  function draw(t, dt, atOnce, onlyWords) {
    lively = false;
    if (!onlyWords) {
      scene.insets(free[0], free[1], free[2], free[3]);
      scene.time(clamp(time.x, 0, MAP));
      scene.orbit(yaw.x, pitch.x);
      scene.zoom(Math.exp(zoom.x));
    }
    if (drawVeil(dt, atOnce, onlyWords)) lively = true;
    if (!onlyWords) { moves = scene.frame(t); drawnAt = t; }
    if (drawNames(dt, atOnce)) lively = true;
    var at = clamp(railAt === null ? time.x / MAP : railAt.x, 0, 1);
    fill.style.transform = "scaleX(" + at.toFixed(4) + ")";
    knob.style.transform = "translateX(" + (clamp(time.x, 0, MAP) / MAP * 100).toFixed(3) + "%)";
  }

  /* When nothing has been moved for a moment (no hand on the model, no time
     running, no flight) the picture gets all its points, and comes at a calm
     beat: only the mist, the smoke and the water move then. And the names,
     which are almost gone while something moves, come back. */
  var CALM = 200;                          // ms
  var rested = false, restedAt = 0, calmSince = 0;   // (0: from the next beat on)
  function rest(on) {
    if (on === rested || !scene) return;
    rested = on;
    scene.rest(on);
  }

  /* A screen of 120 pictures a second asks for twice the work of an ordinary
     one. A model that is too heavy for that would come now after one beat of
     the screen and now after two, and the eye sees that as trembling. Then it
     is drawn at every second beat: half as many, but evenly. (judge sees it.) */
  var TWO = 10.5, least = 0;               // ms between two pictures at the least (more than one beat of such a screen)

  function tick(t) {
    raf = 0;
    if (!awake()) { last = 0; return; }
    if (madeCalm !== calm.matches) { newWish(); return; }
    if (last && t - last < least) { ask(); return; }
    var gap = last ? t - last : 16.7;
    last = t;
    var dt = clamp(gap, 1, 400) / 1000;
    var moving = false, busy = false, i;   // the model is moved; something on the page moves

    if (playing) { playOn(dt); busy = true; }
    if (calm.matches) {
      film = null;
      if (time.x !== goal) {
        goal = Math.round(goal);
        change(function () { time.x = goal; scene.time(goal); });
        busy = true;
      }
      yaw.x = yaw.to; pitch.x = pitch.to; zoom.x = zoom.to;
    } else {
      if (loose && performance.now() > loose) settle();
      if (film) rollOn(dt);
      if (ease(time, film ? film.x : goal, pace, dt) || film || loose) moving = true;
      if (ease(yaw, yaw.to, turnPace, dt)) moving = true;
      if (ease(pitch, pitch.to, Math.min(turnPace, 0.4), dt)) moving = true;
      if (ease(zoom, zoom.to, 0.2, dt)) moving = true;
      if (t < flyUntil) moving = true;
    }
    if (drag || scrub) busy = true;
    if ((drag && drag.how) || (scrub && scrub.on)) moving = true;
    if (railAt) { if (ease(railAt, time.x / MAP, 0.5, dt)) busy = true; else railAt = null; }
    showStep(film ? passing() : Math.round(goal));
    mark(Math.round(goal));
    if (told !== step && !loose && !scrub && (step === goal || Math.abs(time.x - goal) < 0.1)) tell(step);

    var k = calm.matches ? 1 : 1 - Math.exp(-dt / freePace), glides = false;
    for (i = 0; i < 4; i++) {
      var d = freeTo[i] - free[i];
      if (Math.abs(d) > 0.5) { free[i] += d * k; glides = busy = true; } else free[i] = freeTo[i];
    }
    if (!glides) freePace = 0.22; else if (!calm.matches) moving = true;

    if (moving || !calmSince) calmSince = t;
    var still = !moving && (calm.matches || t - calmSince >= CALM), fresh = still && !rested;
    if (!calm.matches) rest(still);
    if (fresh) restedAt = t;
    fresh = rested && t - restedAt < 260;  // (the picture grows sharp within a moment)
    room.classList.toggle("is-stirring", !still);

    draw(t, dt, calm.matches, rested && !fresh && t - drawnAt < beat - 8);
    if (lively) busy = true;
    if (focusOn) giveFocusBack();
    if (calm.matches && moves) busy = true;

    if (moving && wasMoving) judge(gap);
    wasMoving = moving && !calm.matches;
    if (moving || busy || fresh) {
      stirred = Math.max(stirred, playing ? performance.now() : 0);
      ask();
    } else if (!calm.matches && (!rested || (moves && performance.now() - stirred < 60000))) {
      // nothing but the waves and the mist moves: a slower beat is enough, and
      // none at all once the reader has been still for a minute
      nap = setTimeout(function () { nap = 0; ask(); }, rested ? beat : BEAT);
    } else {
      last = 0;
    }
  }

  /* Slow frames: draw with fewer pixels. If that does not help (a phone in low
     power mode draws 30 frames a second whatever the size), go back. If it
     helps, but not enough, the model is a coarser one the next time. */
  var gaps = [], quality = 1, slowest = 0, shaky = 0, settled = false, warm = 0;
  function judge(gap) {
    if (settled || warm-- > 0) return;     // (the first frames are always slower)
    gaps.push(gap);
    // (very slow: it does not take thirty of them to see it)
    var crawls = gaps.length === 8 && Math.min.apply(null, gaps) > 70;
    if (gaps.length < 30 && !crawls) return;
    gaps.sort(function (a, b) { return a - b; });
    var usual = gaps[gaps.length >> 1];
    // some after one beat of a quick screen and some after two, and the same again: no short stop, but a tremble
    shaky = !least && gaps[3] < TWO && gaps[gaps.length - 6] > gaps[3] * 1.5 ? shaky + 1 : 0;
    if (shaky > 1) least = TWO;
    gaps = [];
    if (usual > 23 && quality > 0.55) {
      // (two steps before the verdict: a screen shows 60, 30 or 20 pictures a
      // second and nothing between, so one step may not show)
      slowest = slowest || usual;
      quality = crawls ? 0.5 : Math.max(0.5, quality - 0.25);
    } else if (slowest && usual > slowest * 0.9) {
      quality = 1;
      settled = true;
    } else {
      if (usual > 34) tooSlow++;
      slowest = 0;
      return;
    }
    scene.quality(quality);
    resizeScene();
  }

  ["pointermove", "keydown"].forEach(function (what) {
    // someone is there again: the mist drifts on
    room.addEventListener(what, function () { if (!raf && !nap) wake(); }, { passive: true });
  });
  document.addEventListener("visibilitychange", function () { last = 0; if (isOpen) wake(); });
})();
