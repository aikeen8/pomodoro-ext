let displayInterval;
const display = document.querySelector('.timer-display');
const modeBtns = document.querySelectorAll('.mode-btn');
const startBtn = document.getElementById('start-btn');
const categoryList = document.getElementById('category-list');
const addCatBtn = document.getElementById('add-cat-btn');

let currentMode = 'focus'; 
let isRunning = false;
let isRinging = false; 
let categories = [];
let activeCatIndex = null;
let pausedSeconds = null; // Tracks remaining time when paused

chrome.storage.local.get(['isRunning', 'endTime', 'savedCategories', 'savedActiveIndex', 'savedMode', 'pausedSeconds'], (data) => {
  if (data.savedCategories) categories = data.savedCategories;
  if (data.savedActiveIndex !== undefined) activeCatIndex = data.savedActiveIndex;
  
  // Restore paused seconds if you closed the popup while it was paused
  if (data.pausedSeconds !== undefined) pausedSeconds = data.pausedSeconds;

  if (data.savedMode) {
    currentMode = data.savedMode;
    modeBtns.forEach(b => b.classList.remove('active'));
    if (currentMode === 'focus') modeBtns[0].classList.add('active');
    if (currentMode === 'short') modeBtns[1].classList.add('active');
    if (currentMode === 'long') modeBtns[2].classList.add('active');
  }

  renderCategories();

  chrome.runtime.sendMessage({ command: "checkAudioState" }, (response) => {
    if (response && response.isPlaying) {
      isRinging = true;
      startBtn.innerText = "Stop";
      startBtn.classList.add('running');
      updateDisplay(0);
    } else if (data.isRunning && data.endTime) {
      isRunning = true;
      startBtn.innerText = "Pause";
      startBtn.classList.add('running');
      startUIDowncount(data.endTime);
    } else if (pausedSeconds !== null) {
      // Keeps the screen showing the paused time instead of resetting
      updateDisplay(pausedSeconds);
    } else {
      setTimerFromMode();
    }
  });
});

function getDurationForCurrentMode() {
  if (activeCatIndex !== null && categories[activeCatIndex]) {
    return categories[activeCatIndex][currentMode];
  }
  if (currentMode === 'focus') return 25;
  if (currentMode === 'short') return 5;
  if (currentMode === 'long') return 15;
}

function setTimerFromMode() {
  const mins = getDurationForCurrentMode();
  updateDisplay(mins * 60);
}

// Resets everything back to full duration
function resetTimerState() {
  pausedSeconds = null;
  chrome.storage.local.remove('pausedSeconds');
  setTimerFromMode();
}

modeBtns.forEach(btn => {
  btn.addEventListener('click', (e) => {
    if (isRunning || isRinging) return;

    // Clear paused time when switching to a different mode
    resetTimerState();

    modeBtns.forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');

    if (e.target.innerText === "Focus") currentMode = 'focus';
    if (e.target.innerText === "Short Break") currentMode = 'short';
    if (e.target.innerText === "Long Break") currentMode = 'long';

    chrome.storage.local.set({ savedMode: currentMode });
    setTimerFromMode();
  });
});

startBtn.addEventListener('click', () => {
  if (isRinging) {
    chrome.runtime.sendMessage({ command: "stopAudio" });
    isRinging = false;
    startBtn.innerText = "Start";
    startBtn.classList.remove('running');
    resetTimerState();
  } else if (isRunning) {
    // Actually pause it instead of resetting
    pauseTimerLogic();
  } else {
    // Use paused seconds if they exist, otherwise fetch the full duration
    let secondsToRun = pausedSeconds !== null ? pausedSeconds : (getDurationForCurrentMode() * 60);
    
    chrome.storage.local.set({ savedMode: currentMode });
    
    // Clear the pause state because the timer is running now
    pausedSeconds = null;
    chrome.storage.local.remove('pausedSeconds');
    
    chrome.runtime.sendMessage({ command: "startTimer", remainingSeconds: secondsToRun });
    const endTime = Date.now() + secondsToRun * 1000;
    isRunning = true;
    startBtn.innerText = "Pause";
    startBtn.classList.add('running');
    startUIDowncount(endTime);
  }
});

function pauseTimerLogic() {
  chrome.runtime.sendMessage({ command: "stopTimer" });
  clearInterval(displayInterval);
  isRunning = false;

  // Grab the exact time left on the screen right now and save it
  const timeParts = display.innerText.split(':');
  pausedSeconds = parseInt(timeParts[0]) * 60 + parseInt(timeParts[1]);
  chrome.storage.local.set({ pausedSeconds: pausedSeconds });

  startBtn.innerText = "Start";
  startBtn.classList.remove('running');
}

function startUIDowncount(endTime) {
  clearInterval(displayInterval);
  displayInterval = setInterval(() => {
    const timeLeft = Math.round((endTime - Date.now()) / 1000);
    if (timeLeft <= 0) {
      clearInterval(displayInterval);
      isRunning = false;
      isRinging = true; 
      startBtn.innerText = "Stop";
      updateDisplay(0);
    } else {
      updateDisplay(timeLeft);
    }
  }, 1000);
}

function updateDisplay(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  display.innerText = `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function renderCategories() {
  categoryList.innerHTML = '';
  if (categories.length === 0) {
    categoryList.innerHTML = '<div class="empty-instruction">Add a category to customize your timer durations.</div>';
    activeCatIndex = null;
    return;
  }
  if (activeCatIndex >= categories.length) activeCatIndex = categories.length - 1;

  categories.forEach((cat, index) => {
    const card = document.createElement('div');
    card.className = `category-card ${index === activeCatIndex ? 'selected' : ''}`;
    card.setAttribute('data-index', index);

    card.innerHTML = `
      <div class="category-header">
        <input type="text" class="cat-name-input" value="${cat.name}" data-index="${index}">
        <div class="card-actions">
          <button class="edit-btn" data-index="${index}">Edit</button>
          <button class="delete-btn" data-index="${index}">Delete</button>
        </div>
      </div>
      <div class="durations">
        <div class="duration-item">
          <label>Focus</label>
          <input type="number" class="time-input" data-type="focus" data-index="${index}" value="${cat.focus}">
        </div>
        <div class="duration-item">
          <label>Short</label>
          <input type="number" class="time-input" data-type="short" data-index="${index}" value="${cat.short}">
        </div>
        <div class="duration-item">
          <label>Long</label>
          <input type="number" class="time-input" data-type="long" data-index="${index}" value="${cat.long}">
        </div>
      </div>
    `;
    categoryList.appendChild(card);
  });
  attachCategoryEvents();
}

function attachCategoryEvents() {
  document.querySelectorAll('.category-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT') return;
      activeCatIndex = parseInt(card.getAttribute('data-index'));
      saveCategories();
      renderCategories();
      // Only reset timer state if a timer isn't active
      if (!isRunning && !isRinging) {
        resetTimerState();
      }
    });
  });

  document.querySelectorAll('.edit-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const card = e.target.closest('.category-card');
      const idx = e.target.getAttribute('data-index');
      const isEditing = card.classList.toggle('is-editing');
      if (isEditing) {
        e.target.innerText = 'Save';
      } else {
        e.target.innerText = 'Edit';
        saveCategories();
        if (activeCatIndex == idx && !isRunning && !isRinging) {
          resetTimerState();
        }
      }
    });
  });

  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const idx = parseInt(e.target.getAttribute('data-index'));
      categories.splice(idx, 1);
      if (activeCatIndex === idx) {
        activeCatIndex = categories.length > 0 ? 0 : null;
      } else if (activeCatIndex > idx) {
        activeCatIndex--;
      }
      saveAndRender();
      if (!isRunning && !isRinging) resetTimerState();
    });
  });

  document.querySelectorAll('.cat-name-input').forEach(input => {
    input.addEventListener('input', (e) => {
      const idx = e.target.getAttribute('data-index');
      categories[idx].name = e.target.value;
    });
  });

  document.querySelectorAll('.time-input').forEach(input => {
    input.addEventListener('input', (e) => {
      const idx = e.target.getAttribute('data-index');
      const type = e.target.getAttribute('data-type');
      categories[idx][type] = parseInt(e.target.value) || 0;
    });
  });
}

addCatBtn.addEventListener('click', () => {
  categories.push({ name: 'New Category', focus: 25, short: 5, long: 15 });
  if (categories.length === 1) activeCatIndex = 0; 
  saveAndRender();
  if (!isRunning && !isRinging) resetTimerState();
});

function saveCategories() {
  chrome.storage.local.set({ 
    savedCategories: categories,
    savedActiveIndex: activeCatIndex
  });
}

function saveAndRender() {
  saveCategories();
  renderCategories();
}