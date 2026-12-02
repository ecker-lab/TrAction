// TrAction project page interactions. No dependencies.
(function () {
  "use strict";

  /* ---------- "Which action is shown?" quiz ---------- */
  var labels = {
    1: "Tearing [something] into two pieces",
    2: "Rolling [something] on a flat surface",
    3: "Moving [something] up"
  };

  var panels = document.querySelectorAll(".quiz-panel");
  panels.forEach(function (panel) {
    var answer = panel.getAttribute("data-answer");
    var feedback = panel.querySelector(".quiz-feedback");
    var buttons = panel.querySelectorAll(".guess");
    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var choice = btn.getAttribute("data-choice");
        buttons.forEach(function (b) {
          b.setAttribute("aria-pressed", "false");
          b.classList.remove("is-right", "is-wrong");
        });
        btn.setAttribute("aria-pressed", "true");
        if (choice === answer) {
          btn.classList.add("is-right");
          feedback.innerHTML = "Correct: <strong>" + labels[answer] + "</strong>";
        } else {
          btn.classList.add("is-wrong");
          feedback.textContent = "Not quite. Try another one.";
        }
      });
    });
  });

  var reveal = document.getElementById("quiz-reveal");
  if (reveal) {
    reveal.addEventListener("click", function () {
      panels.forEach(function (panel) {
        var answer = panel.getAttribute("data-answer");
        panel.querySelectorAll(".guess").forEach(function (b) {
          var isAnswer = b.getAttribute("data-choice") === answer;
          b.setAttribute("aria-pressed", isAnswer ? "true" : "false");
          b.classList.remove("is-wrong");
          b.classList.toggle("is-right", isAnswer);
        });
        panel.querySelector(".quiz-feedback").innerHTML = "<strong>" + labels[answer] + "</strong>";
      });
      reveal.textContent = "Answers shown";
      reveal.disabled = true;
    });
  }

  /* ---------- Attention viewer ---------- */
  var examples = {
    closer: {
      src: "static/images/attention_example1.webp",
      alt: "Four frames of a 'moving X closer to Y' clip. The 25 trajectories with the highest [cls] attention cluster on the manipulated object.",
      note: document.getElementById("viewer-note").innerHTML
    },
    bottle: {
      note: '<span class="label">Figure 6:</span> <strong>Last-layer [cls] attention overlay over all heads.</strong> Different heads focus on different trajectories. Heads 1 and 3 focus on the trajectories covering the bottle cap, whereas heads 2 and 4 focus on the hand movement either directly through trajectories on the hand or through background trajectories which get occluded.'
    }
  };

  var img = document.getElementById("viewer-img");
  var note = document.getElementById("viewer-note");
  var headSeg = document.getElementById("head-seg");
  var exampleButtons = document.querySelectorAll("[data-example]");
  var headButtons = document.querySelectorAll("[data-head]");
  var currentHead = "1";

  function press(group, active) {
    group.forEach(function (b) { b.setAttribute("aria-pressed", b === active ? "true" : "false"); });
  }

  function showBottleHead(head) {
    currentHead = head;
    img.src = "static/images/attention_head" + head + ".webp";
    img.alt = "Four frames of a clip in which a hand reaches for a bottle, with the top-25 trajectories of attention head " + head + " overlaid.";
    note.innerHTML = examples.bottle.note;
  }

  exampleButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      press(exampleButtons, btn);
      var ex = btn.getAttribute("data-example");
      if (ex === "closer") {
        headSeg.hidden = true;
        img.src = examples.closer.src;
        img.alt = examples.closer.alt;
        note.innerHTML = examples.closer.note;
      } else {
        headSeg.hidden = false;
        showBottleHead(currentHead);
      }
    });
  });

  headButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      press(headButtons, btn);
      showBottleHead(btn.getAttribute("data-head"));
    });
  });

  // Preload the head images so switching is instant.
  [1, 2, 3, 4].forEach(function (h) { var i = new Image(); i.src = "static/images/attention_head" + h + ".webp"; });

  /* ---------- Copy BibTeX ---------- */
  var copyBtn = document.getElementById("copy-bibtex");
  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      var text = document.getElementById("bibtex-text").textContent;
      var done = function () {
        copyBtn.textContent = "Copied";
        setTimeout(function () { copyBtn.textContent = "Copy"; }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
      } else {
        fallbackCopy(text); done();
      }
    });
  }
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "absolute"; ta.style.left = "-9999px";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  /* ---------- Table of contents highlighting ---------- */
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".toc a"));
  var tocTargets = tocLinks.map(function (a) { return document.getElementById(a.getAttribute("href").slice(1)); });
  var ticking = false;
  function updateToc() {
    ticking = false;
    var line = window.innerHeight * 0.3;
    var active = 0;
    tocTargets.forEach(function (el, i) {
      if (el && el.getBoundingClientRect().top <= line) active = i;
    });
    // At the very bottom of the page, highlight the last entry.
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) active = tocLinks.length - 1;
    tocLinks.forEach(function (a, i) {
      a.classList.toggle("is-active", i === active);
      if (i === active) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
  }
  if (tocLinks.length) {
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(updateToc); }
    }, { passive: true });
    window.addEventListener("resize", updateToc);
    updateToc();
  }
})();
