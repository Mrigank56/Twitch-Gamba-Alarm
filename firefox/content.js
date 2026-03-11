// content.js
console.log("Twitch Gamba Alarm Content Script Loaded");

let isPredictionCurrentlyActive = false;
let lastSeenPredictionTime = 0;
let lastStreamer = "";

let enableGamba = true;
let enableBonus = true;

try {
  if (chrome && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get({
      gambaEnabled: true,
      bonusEnabled: true
    }, (res) => {
      enableGamba = res.gambaEnabled;
      enableBonus = res.bonusEnabled;
    });

    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace === 'local') {
        if (changes.gambaEnabled !== undefined) {
          enableGamba = changes.gambaEnabled.newValue;
          if (!enableGamba) isPredictionCurrentlyActive = false;
        }
        if (changes.bonusEnabled !== undefined) {
          enableBonus = changes.bonusEnabled.newValue;
        }
      }
    });
  }
} catch(e) {}


function sendToBackground(msg) {
  try {
    if (chrome && chrome.runtime && chrome.runtime.id) {
      chrome.runtime.sendMessage(msg, () => {
        const err = chrome.runtime.lastError;
        if (err && err.message && !err.message.includes('message port closed')) {
          console.error("[Gamba Alarm] Communication error:", err.message);
        }
      });
    } else {
      console.warn("[Gamba Alarm] Extension context invalidated. Please refresh the Twitch page.");
    }
  } catch (e) {
    console.error("[Gamba Alarm] Could not send message.", e);
  }
}

function checkPrediction() {
  const streamer = getStreamerName();
  if (!streamer) return;

  // Reset if we changed streams
  if (streamer !== lastStreamer) {
    lastStreamer = streamer;
    isPredictionCurrentlyActive = false;
    lastSeenPredictionTime = 0;
  }

  const predictionSelectors = [
    '[data-test-selector="channel-points-prediction-highlight"]',
    '[data-test-selector="community-prediction-highlight-body"]',
    '[data-test-selector="prediction-checkout-active-header"]',
    '.prediction-summary',
    '.channel-points-prediction-context',
    '[data-test-selector="chat-prediction-message"]' // common for inline chat predictions
  ];

  let activePredictionFound = false;
  let completedPredictionFound = false;
  
  let activeTitle = "A prediction";
  let completedTitle = "A prediction";
  let completedResultMsg = "Voting is closed and the results are in!";

  function tryExtractTitle(n) {
    if (!n) return null;
    const titleEl = n.querySelector('[data-test-selector="prediction-title"], [data-a-target="prediction-title"], .prediction-title');
    if (titleEl && titleEl.textContent) return titleEl.textContent.trim();
    const strongEl = n.querySelector('strong, p.tw-strong');
    if (strongEl && strongEl.textContent) return strongEl.textContent.trim();
    return null;
  }

  function processNode(n, text) {
    if (isPredictionClosed(text)) {
      completedPredictionFound = true;
      const t = tryExtractTitle(n);
      if (t) completedTitle = t;

      const lower = text.toLowerCase();
      let winningTitle = null;
      const winningNode = n.querySelector('.channel-points-prediction-context-badge, [data-test-selector="prediction-winner"]');
      if (winningNode && winningNode.textContent) {
         winningTitle = winningNode.textContent.trim();
      }

      if (lower.includes("canceled") || lower.includes("cancelled") || lower.includes("refunded")) {
        completedResultMsg = "Prediction was canceled/refunded.";
      } else if (winningTitle) {
        completedResultMsg = `Winning Outcome: ${winningTitle}`;
      } else if (lower.includes("result is") || lower.includes("winning outcome")) {
        let cleanText = text.replace(/view on mobile/ig, '').trim();
        if (cleanText.length < 100) {
           completedResultMsg = cleanText;
        }
      }
    } else if (isPredictionActiveText(text)) {
      activePredictionFound = true;
      const t = tryExtractTitle(n);
      if (t) activeTitle = t;
    }
  }

  if (enableGamba) {
    // 1. Precise Match
    for (const selector of predictionSelectors) {
      const nodes = document.querySelectorAll(selector);
    for (const n of nodes) {
      if (n.textContent) {
        processNode(n, n.textContent);
      }
    }
  }

  // 2. Fuzzy Match across chat container
  if (!activePredictionFound && !completedPredictionFound) {
    const allContainers = document.querySelectorAll(
      '[data-test-selector="chat-scrollable-area__message-container"] *, .chat-room *'
    );
    for (const n of allContainers) {
      if (!n.children || n.children.length > 5) continue; 
      if (typeof n.className === 'string' && typeof n.textContent === 'string') {
        const text = n.textContent || "";
        if (text.length > 5) {
          processNode(n, text);
        }
      }
    }
  }

  // ----- STATE MACHINE -----
  if (activePredictionFound) {
    lastSeenPredictionTime = Date.now();
    if (!isPredictionCurrentlyActive) {
      isPredictionCurrentlyActive = true;
      console.log(`[Gamba Alarm] Prediction started: ${activeTitle} on ${streamer}`);
      sendToBackground({
        type: "PREDICTION_STARTED",
        streamer: streamer,
        title: activeTitle
      });
    }
  } else if (completedPredictionFound) {
    lastSeenPredictionTime = Date.now();
    if (isPredictionCurrentlyActive) {
      isPredictionCurrentlyActive = false;
      console.log(`[Gamba Alarm] Prediction completed: ${completedTitle} on ${streamer}`);
      sendToBackground({
        type: "PREDICTION_COMPLETED",
        streamer: streamer,
        title: completedTitle,
        result: completedResultMsg
      });
    }
  } else {
    // Neither active nor completed found.
    // If we've been active, but haven't seen it for 20 seconds, reset state silently. // Prevent ghosting
    if (isPredictionCurrentlyActive && (Date.now() - lastSeenPredictionTime > 20000)) {
      console.log(`[Gamba Alarm] Active prediction vanished for 20s. Resetting state silently.`);
      isPredictionCurrentlyActive = false;
    }
  }
  } // End of enableGamba check

  if (enableBonus) {
    // 3. Bonus Points Chest Check
    const bonusSelectors = [
    'button[aria-label="Claim Bonus"]',
    'button[aria-label="Claim bonus"]',
    'button[aria-label="Claim bonus" i]', 
    'button[data-test-selector="community-points-claim"]',
    'button[data-a-target="chat-claim-bonus-button"]'
  ];

  let bonusButton = null;
  for (const sel of bonusSelectors) {
    bonusButton = document.querySelector(sel);
    if (bonusButton && bonusButton.offsetParent !== null) {
      break;
    } else {
      bonusButton = null;
    }
  }

  if (bonusButton) {
    if (!lastBonusTime || (Date.now() - lastBonusTime > 45000)) { 
      lastBonusTime = Date.now();
      console.log(`[Gamba Alarm] Bonus points chest detected on ${streamer}'s stream`);
      
      try {
        bonusButton.click();
        console.log(`[Gamba Alarm] Auto-clicked the bonus chest for you!`);
      } catch(err) {}

      sendToBackground({
        type: "BONUS_POINTS_AVAILABLE",
        streamer: streamer
      });
    }
  }
  } // End of enableBonus check
}

let lastBonusTime = 0;

function isPredictionClosed(text) {
  if (!text) return false;
  const lower = text.toLowerCase();
  
  const isComplete = lower.includes("prediction complete") || 
                     lower.includes("prediction completed");
  const isCanceled = lower.includes("canceled") || 
                     lower.includes("cancelled") ||
                     lower.includes("refunded");
  const mentionsWinning = lower.includes("winning outcome") ||
                          lower.includes("won") ||
                          lower.includes("result is") ||
                          lower.includes("result:");

  const isAwaiting = lower.includes("awaiting results") || 
                     lower.includes("waiting for results") ||
                     lower.includes("calculating results");

  return (isComplete || isCanceled || mentionsWinning) && !isAwaiting;
}

function isPredictionActiveText(text) {
  const lower = text.toLowerCase();
  return (lower.includes("predict with channel points") || 
          lower.includes("prediction started") || 
          lower.includes("a prediction has started") ||
          lower.includes("choose an outcome") ||
          lower.includes("submissions closed") || 
          lower.includes("voting closed") ||
          lower.includes("predicting")) && 
         !isPredictionClosed(text);
}

function getStreamerName() {
  const pathParts = window.location.pathname.split('/').filter(Boolean);
  if (pathParts.length > 0) {
    const streamer = pathParts[0];
    const ignoreList = ['directory', 'videos', 'settings', 'subscriptions', 'wallet', 'drops', 'popout', 'embed'];
    if (ignoreList.includes(streamer.toLowerCase())) return null;
    return streamer;
  }
  return null;
}

try {
  const workerCode = `
    setInterval(() => {
      postMessage('tick');
    }, 1000);
  `;
  const blob = new Blob([workerCode], { type: 'application/javascript' });
  const workerUrl = URL.createObjectURL(blob);
  const worker = new Worker(workerUrl);
  
  worker.onmessage = function(e) {
    if (e.data === 'tick') {
      checkPrediction();
    }
  };
} catch (error) {
  console.warn("[Gamba Alarm] Cross-origin worker blocked. Falling back to native interval.", error);
  setInterval(checkPrediction, 1000);
}
