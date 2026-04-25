// Listen for messages from the popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.command === "startTimer") {
    // Calculates exact end time using the remaining seconds sent from popup
    const endTime = Date.now() + request.remainingSeconds * 1000;
    chrome.storage.local.set({ endTime: endTime, isRunning: true });
    
    // Chrome alarms handle decimals for partial minutes
    chrome.alarms.create("pomodoroAlarm", { delayInMinutes: request.remainingSeconds / 60 });
    sendResponse({ status: "started" });
  }

  if (request.command === "stopTimer") {
    // Kills the timer and cleans up storage
    chrome.alarms.clear("pomodoroAlarm");
    chrome.storage.local.set({ isRunning: false, endTime: null });
    closeAudio(); 
    sendResponse({ status: "stopped" });
  }

  if (request.command === "stopAudio") {
    closeAudio();
    sendResponse({ status: "stopped" });
  }

  if (request.command === "checkAudioState") {
    chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })
      .then(contexts => {
        sendResponse({ isPlaying: contexts.length > 0 });
      });
    return true; 
  }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === "pomodoroAlarm") {
    chrome.storage.local.set({ isRunning: false, endTime: null });
    await playAlarmSound();
  }
});

async function playAlarmSound() {
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
  });
  
  if (existingContexts.length > 0) return; 

  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['AUDIO_PLAYBACK'],
    justification: 'Play Pomodoro completion ringtone',
  });
}

function closeAudio() {
  chrome.offscreen.closeDocument().catch(() => {
    // Ignore errors if already closed
  });
}