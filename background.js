chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === "PREDICTION_STARTED") {
    const { streamer, title } = request;

    console.log(`Notification triggered for ${streamer}: ${title} (STARTED)`);
    const notifId = "start-" + Date.now();

    chrome.notifications.create(
      notifId,
      {
        type: "basic",
        iconUrl: "icon48.png",
        title: `🚨 Gamba Started: ${streamer}`,
        message: `${title}\nGet in there and vote!`,
        priority: 2,
      },
      (notificationId) => {
        if (chrome.runtime.lastError) {
          console.error(
            "Failed to create notification:",
            chrome.runtime.lastError,
          );
        }
        // Clear notification after 15 seconds
        setTimeout(() => {
          chrome.notifications.clear(notifId);
        }, 115000);
      },
    );
  } else if (request.type === "PREDICTION_COMPLETED") {
    const { streamer, title, result } = request;

    console.log(`Notification triggered for ${streamer}: ${title} (COMPLETED)`);
    const notifId = "complete-" + Date.now();

    chrome.notifications.create(
      notifId,
      {
        type: "basic",
        iconUrl: "icon48.png",
        title: `✅ Gamba Completed: ${streamer}`,
        message: `${title}\n${result}`,
        priority: 2,
      },
      (notificationId) => {
        if (chrome.runtime.lastError) {
          console.error(
            "Failed to create notification:",
            chrome.runtime.lastError,
          );
        }
        // Clear notification after 15 seconds
        setTimeout(() => {
          chrome.notifications.clear(notifId);
        }, 15000);
      },
    );
  } else if (request.type === "BONUS_POINTS_AVAILABLE") {
    const { streamer } = request;

    console.log(
      `Notification triggered for ${streamer}: Bonus Points (AVAILABLE)`,
    );
    const notifId = "bonus-" + Date.now();

    chrome.notifications.create(
      notifId,
      {
        type: "basic",
        iconUrl: "icon48.png",
        title: `🎁 Bonus Points!`,
        message: `Claimed your +50 points on ${streamer}'s stream!`,
        priority: 1,
      },
      (notificationId) => {
        if (chrome.runtime.lastError) {
          console.error(
            "Failed to create notification:",
            chrome.runtime.lastError,
          );
        }
        // Clear notification after 15 seconds
        setTimeout(() => {
          chrome.notifications.clear(notifId);
        }, 15000);
      },
    );
  }
});
