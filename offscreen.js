// Play the audio as soon as this hidden page opens
const audio = document.getElementById('audio');
audio.play();

// Notify background script when sound finishes naturally so it can update the popup UI
audio.onended = () => {
  chrome.runtime.sendMessage({ command: "audioEnded" });
};