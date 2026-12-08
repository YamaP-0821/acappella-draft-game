    /* 見た目の仕上げ（立体文字の影の同期・火花）。ゲームの動きには関係しません */
    (function () {
      const MT = { "#yr": "silver", "#tot": "", "#rank": "", ".mbox h2": "", ".rc h2": "", "#nomName": "", ".ordnum": "", "#yr2": "silver", "#tot2": "", "#rank2": "", ".lcdT": null };
      function sync() {
        for (const sel in MT) document.querySelectorAll(sel).forEach((el) => {
          if (MT[sel] !== null && !el.classList.contains("mt")) { el.classList.add("mt"); if (MT[sel]) el.classList.add(MT[sel]); }
          if (el.dataset.t !== el.textContent) el.dataset.t = el.textContent;
        });
      }
      new MutationObserver(sync).observe(document.body, { subtree: true, childList: true, characterData: true });
      sync();
      const box = document.getElementById("sparks");
      for (let k = 0; k < 28; k++) {
        const s = document.createElement("i");
        s.style.left = Math.random() * 100 + "%";
        s.style.animationDuration = 6 + Math.random() * 9 + "s";
        s.style.animationDelay = -Math.random() * 14 + "s";
        s.style.setProperty("--dx", (Math.random() - 0.5) * 160 + "px");
        if (k % 3 === 0) { s.style.background = "#d9ecff"; s.style.boxShadow = "0 0 8px 2px #4fb4ff"; }
        box.appendChild(s);
      }
    })();
