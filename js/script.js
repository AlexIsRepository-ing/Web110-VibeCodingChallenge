// ========================================
// ADVENTURE CONFIGURATION
// ========================================

const sessions = {
  short: {
    title: "Deliver Supplies",
    bonusXP: 30,
    // 24 minutes of focus + 6 minutes of rest = 30 minutes total.
    steps: [
      { type: "study", minutes: 12 },
      { type: "break", minutes: 6 },
      { type: "study", minutes: 12 },
    ],
  },

  medium: {
    title: "City-to-City Delivery",
    bonusXP: 50,
    // 48 minutes of focus + 12 minutes of rest = 60 minutes total.
    steps: [
      { type: "study", minutes: 0.1 },
      { type: "break", minutes: 0.1, choice: true },
      { type: "study", minutes: 0.1 },
      { type: "break", minutes: 0.1 },
      { type: "study", minutes: 0.1 },
    ],
  },

  long: {
    title: "The Grand Courier Route",
    bonusXP: 70,
    // 105 minutes of focus + 15 minutes of rest = 120 minutes total.
    // Each 35-minute focus leg is followed by a 7:30 rest stop.
    steps: [
      { type: "study", minutes: 0.1 },
      { type: "break", minutes: 0.1, arrival: "redleaf" },
      { type: "study", minutes: 0.1 },
      { type: "break", minutes: 0.1, arrival: "amethyst" },
      { type: "study", minutes: 0.1 },
    ],
  },
};

// ========================================
// DESTINATION THEMES
// ========================================

const destinations = {
  home: {
    name: "Mossbrook Village",
    theme: null,
    caption: "MOSSBROOK VILLAGE",
    heading: "Back to Mossbrook Village",
    message:
      "The courier has returned home safely. The guild welcomes you back!",
    icon: "⌂",
    description: "The courier's home village",
  },
  redleaf: {
    name: "Redleaf City",
    theme: "theme-redleaf",
    caption: "REDLEAF CITY",
    heading: "Delivery to Redleaf City",
    message:
      "You've delivered the parcel to Redleaf City, where the autumn leaves are turning red. The townsfolk send their thanks!",
    icon: "🍂",
    description: "A quiet autumn town",
  },
  amethyst: {
    name: "Amethyst Reach",
    theme: "theme-amethyst",
    caption: "AMETHYST REACH",
    heading: "Delivery to Amethyst Reach",
    message:
      "You've reached Amethyst Reach and delivered your parcel beneath its glowing crystal spires. The city sends its thanks!",
    icon: "✧",
    description: "A city of glowing crystals",
  },
};

// ========================================
// ELEMENT REFERENCES
// ========================================

const timeDisplay = document.getElementById("timeDisplay");
const timerCircle = document.getElementById("timerCircle");
const timerStatus = document.getElementById("timerStatus");
const phaseLabel = document.getElementById("phaseLabel");

const startButton = document.getElementById("startButton");
const resetButton = document.getElementById("resetButton");

const stepIndicators = document.getElementById("stepIndicators");
const choicePanel = document.getElementById("choicePanel");
const choicePlaceholder = document.getElementById("choicePlaceholder");

function syncChoicePlaceholder() {
  // The guild note belongs only to the Questboard and is replaced by live choices.
  choicePlaceholder.hidden =
    !document.body.classList.contains("layout-atlas") ||
    !choicePanel.hidden ||
    !breakNotice.hidden;
}
const breakNotice = document.getElementById("breakNotice");

const character = document.getElementById("character");
const mapTrack = document.getElementById("mapTrack");
const mapProgress = document.getElementById("mapProgress");
const mapPercentage = document.getElementById("mapPercentage");
const checkpointMarkers = document.getElementById("checkpointMarkers");

const adventureTitle = document.getElementById("adventureTitle");
const questName = document.getElementById("questName");
const worldScene = document.getElementById("worldScene");
const destinationLabel = document.getElementById("destinationLabel");
const sceneCaption = document.getElementById("sceneCaption");

const completionOverlay = document.getElementById("completionOverlay");
const completionMessage = document.getElementById("completionMessage");
const profileDropdown = document.getElementById("profileDropdown");
const profileToggle = document.getElementById("profileToggle");
const profileDetails = document.getElementById("profileDetails");

const circumference = 2 * Math.PI * 135;

timerCircle.style.strokeDasharray = circumference;

// ========================================
// TIMER STATE
// ========================================

let selectedSession = "short";
let currentStep = 0;

let remainingSeconds = 15 * 60;
let elapsedSeconds = 0;
let totalDuration = 0;

let timerInterval = null;
let timerRunning = false;
let awaitingChoice = false;

let destination = null;
const LOCATION_STORAGE_KEY = "studyspace-current-village";
const validLocations = Object.keys(destinations);
let currentLocation = loadCurrentLocation();
let longRouteOrigin = currentLocation;
let longRouteStops = [];

function loadCurrentLocation() {
  try {
    const savedLocation = localStorage.getItem(LOCATION_STORAGE_KEY);
    return savedLocation && validLocations.includes(savedLocation)
      ? savedLocation
      : "home";
  } catch (error) {
    return "home";
  }
}

function saveCurrentLocation(locationKey) {
  if (!destinations[locationKey]) return;
  currentLocation = locationKey;
  try {
    localStorage.setItem(LOCATION_STORAGE_KEY, locationKey);
  } catch (error) {
    // The current location still works for this page if storage is unavailable.
  }
}

let sessionCount = 0;

// XP earned through actual study time
let totalStudySeconds = 0;

// Bonus XP earned from completed quests
let completedQuestBonus = 0;

// ========================================
// XP AND LEVELING SYSTEM
// ========================================

const rankTiers = [
  { level: 1, name: "Wanderer", emblem: "✦" },
  { level: 3, name: "Pathfinder", emblem: "⚑" },
  { level: 5, name: "Ranger", emblem: "🏹" },
  { level: 8, name: "Knight", emblem: "⚔" },
  { level: 12, name: "Champion", emblem: "♛" },
  { level: 16, name: "Hero", emblem: "★" },
  { level: 20, name: "Legend", emblem: "✧" },
];

// Each level requires 50 more XP than the previous level.
// Level 1 = 0 XP
// Level 2 = 100 XP
// Level 3 = 250 XP
// Level 4 = 450 XP

function xpForLevel(level) {
  const completedLevels = level - 1;

  return 25 * completedLevels * (completedLevels + 3);
}

function getTotalXP() {
  return Math.floor(totalStudySeconds / 60) + completedQuestBonus;
}

function getLevelData(xp) {
  let level = 1;

  while (xp >= xpForLevel(level + 1)) {
    level++;
  }

  const currentLevelXP = xpForLevel(level);
  const nextLevelXP = xpForLevel(level + 1);

  const progress =
    ((xp - currentLevelXP) / (nextLevelXP - currentLevelXP)) * 100;

  let rank = rankTiers[0];

  for (const tier of rankTiers) {
    if (level >= tier.level) {
      rank = tier;
    }
  }

  return {
    level,
    rank,
    currentLevelXP,
    nextLevelXP,
    progress,
  };
}

function updateXPDisplay() {
  const xp = getTotalXP();
  const data = getLevelData(xp);

  const xpNeeded = data.nextLevelXP - xp;

  // Summary profile

  document.getElementById("summaryRank").textContent = data.rank.name;

  document.getElementById("summaryLevel").textContent = "Level " + data.level;

  document.getElementById("summaryXP").textContent = xp + " XP";

  document.getElementById("summaryNextXP").textContent =
    xpNeeded + " XP to next level";

  document.getElementById("summaryXPFill").style.width = data.progress + "%";

  // Expanded profile

  document.getElementById("profileRank").textContent = data.rank.name;

  document.getElementById("profileLevel").textContent =
    "Level " + data.level + " Adventurer";

  document.getElementById("profileXP").textContent = xp + " XP";

  document.getElementById("profileXPFill").style.width = data.progress + "%";

  document.getElementById("xpRemaining").textContent =
    xpNeeded + " XP needed for your next level";

  // Rank badges

  document.getElementById("rankEmblem").textContent = data.rank.emblem;

  document.getElementById("largeRankEmblem").textContent = data.rank.emblem;

  // Study time

  document.getElementById("focusedMinutes").textContent = Math.floor(
    totalStudySeconds / 60,
  );

  // Quest count

  document.getElementById("sessionCount").textContent = sessionCount;

  // Highlight unlocked ranks

  document.querySelectorAll(".rank-list-items span").forEach((item, index) => {
    item.classList.toggle("unlocked", data.level >= rankTiers[index].level);
  });
}

// ========================================
// HELPER FUNCTIONS
// ========================================

function getSchedule() {
  if (selectedSession !== "long") return sessions[selectedSession].steps;

  let arrivalIndex = 0;
  return sessions.long.steps.map((step) => {
    if (step.type !== "break") return step;
    return { ...step, arrival: longRouteStops[arrivalIndex++] };
  });
}

function getCurrentStep() {
  return getSchedule()[currentStep];
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;

  return String(minutes).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
}

function calculateTotalDuration() {
  return getSchedule().reduce((total, step) => {
    return total + step.minutes * 60;
  }, 0);
}

// ========================================
// DESTINATION THEME
// ========================================

function applyDestinationTheme(locationKey, markerLabel = null) {
  const place = destinations[locationKey] || destinations.home;
  worldScene.classList.remove("theme-redleaf", "theme-amethyst");
  document.body.classList.remove("theme-redleaf", "theme-amethyst");

  if (place.theme) {
    worldScene.classList.add(place.theme);
    document.body.classList.add(place.theme);
  }

  destinationLabel.textContent = markerLabel || place.name.toUpperCase();
  sceneCaption.textContent = place.caption;
}

function renderDestinationChoices() {
  const choiceButtons = choicePanel.querySelector(".choice-buttons");
  choiceButtons.innerHTML = "";

  Object.entries(destinations).forEach(([key, place]) => {
    if (key === currentLocation) return;

    const button = document.createElement("button");
    button.className = "choice-button";
    button.dataset.choice = key;
    button.innerHTML = `
            <span class="choice-icon">${place.icon}</span>
            <strong>${place.name}</strong>
            <span>${place.description}</span>
          `;
    button.addEventListener("click", () => makeChoice(key));
    choiceButtons.appendChild(button);
  });
}

// ========================================
// INITIALIZE / RESET SESSION
// ========================================

function initializeSession(sessionName) {
  clearInterval(timerInterval);

  selectedSession = sessionName;

  if (sessionName === "long") {
    const villageOrder = ["home", "redleaf", "amethyst"];
    longRouteOrigin = currentLocation;
    const currentIndex = villageOrder.indexOf(longRouteOrigin);
    longRouteStops = [
      villageOrder[(currentIndex + 1) % villageOrder.length],
      villageOrder[(currentIndex + 2) % villageOrder.length],
    ];
  }

  currentStep = 0;
  elapsedSeconds = 0;

  timerRunning = false;
  awaitingChoice = false;

  destination = null;

  const schedule = getSchedule();

  remainingSeconds = schedule[0].minutes * 60;
  totalDuration = calculateTotalDuration();

  startButton.textContent = "Start Adventure";
  startButton.disabled = false;

  choicePanel.hidden = true;
  syncChoicePlaceholder();
  breakNotice.hidden = true;
  completionOverlay.hidden = true;

  mapTrack.classList.remove("walking");

  document.querySelectorAll(".session-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.session === sessionName);
  });

  adventureTitle.textContent = sessions[sessionName].title;
  questName.textContent = sessions[sessionName].title;

  applyDestinationTheme(
    currentLocation,
    sessionName === "medium" ? "FINAL DESTINATION" : null,
  );
  if (sessionName === "medium") renderDestinationChoices();

  updateDisplay();
  updateSteps();
  buildMap();
  updateMap();
  updateXPDisplay();
}

// ========================================
// TIMER DISPLAY
// ========================================

function updateDisplay() {
  const step = getCurrentStep();

  if (!step) return;

  timeDisplay.textContent = formatTime(remainingSeconds);

  const stepDuration = step.minutes * 60;
  const progress = 1 - remainingSeconds / stepDuration;

  timerCircle.style.strokeDashoffset = circumference * progress;

  if (step.type === "break") {
    phaseLabel.textContent = "REST BREAK";
    timerStatus.textContent = "Take a moment to recharge";

    timerCircle.classList.add("break-mode");
  } else {
    phaseLabel.textContent = "FOCUS SESSION";

    timerStatus.textContent = timerRunning
      ? "Keep going, adventurer!"
      : "Ready when you are";

    timerCircle.classList.remove("break-mode");
  }
}

// ========================================
// STEP INDICATORS
// ========================================

function updateSteps() {
  stepIndicators.innerHTML = "";

  getSchedule().forEach((step, index) => {
    const indicator = document.createElement("span");

    indicator.className = "step-dot";

    if (index < currentStep) {
      indicator.classList.add("completed");
    } else if (index === currentStep) {
      indicator.classList.add("current");
    }

    indicator.title = step.type === "study" ? "Focus session" : "Break";

    stepIndicators.appendChild(indicator);
  });
}

// ========================================
// ADVENTURE MAP
// ========================================

function buildMap() {
  checkpointMarkers.innerHTML = "";

  let accumulatedTime = 0;

  getSchedule().forEach((step, index) => {
    accumulatedTime += step.minutes * 60;

    if (step.type === "break") {
      const marker = document.createElement("div");

      marker.className = "map-marker checkpoint-marker";

      const markerPosition = (accumulatedTime / totalDuration) * 100;
      if (document.body.classList.contains("layout-atlas")) {
        marker.style.top = markerPosition + "%";
        marker.style.left = "50%";
      } else {
        marker.style.left = markerPosition + "%";
        marker.style.top = "25px";
      }

      marker.innerHTML = `
            <span class="marker-icon">✦</span>
            <span class="marker-label">REST</span>
          `;

      marker.dataset.step = index;

      checkpointMarkers.appendChild(marker);
    }
  });
}

function updateMap() {
  const percentage = Math.min(100, (elapsedSeconds / totalDuration) * 100);

  if (document.body.classList.contains("layout-atlas")) {
    mapProgress.style.width = "10px";
    mapProgress.style.height = percentage + "%";
    character.style.left = "50%";
    character.style.top = percentage + "%";
  } else {
    mapProgress.style.removeProperty("height");
    character.style.removeProperty("top");
    mapProgress.style.width = percentage + "%";
    character.style.left = percentage + "%";
  }

  mapPercentage.textContent = Math.floor(percentage) + "%";

  document.querySelectorAll(".checkpoint-marker").forEach((marker) => {
    const checkpointStep = Number(marker.dataset.step);

    marker.classList.toggle("completed", currentStep > checkpointStep);
  });
}

// ========================================
// START / PAUSE TIMER
// ========================================

function startTimer() {
  if (timerRunning) {
    pauseTimer();
    return;
  }

  if (awaitingChoice) return;

  if (currentStep >= getSchedule().length) return;

  timerRunning = true;

  startButton.textContent = "Pause";

  mapTrack.classList.add("walking");

  timerStatus.textContent = "Keep going, adventurer!";

  timerInterval = setInterval(() => {
    if (awaitingChoice) return;

    remainingSeconds--;
    elapsedSeconds++;

    // Award XP only during study periods.

    if (getCurrentStep().type === "study") {
      totalStudySeconds++;

      updateXPDisplay();
    }

    updateDisplay();
    updateMap();

    if (remainingSeconds <= 0) {
      completeCurrentStep();
    }
  }, 1000);
}

function pauseTimer() {
  timerRunning = false;

  clearInterval(timerInterval);

  mapTrack.classList.remove("walking");

  startButton.textContent = "Resume";
  timerStatus.textContent = "Adventure paused";
}

// ========================================
// COMPLETE A TIMER STEP
// ========================================

function completeCurrentStep() {
  currentStep++;

  if (currentStep >= getSchedule().length) {
    finishSession();
    return;
  }

  const nextStep = getCurrentStep();

  remainingSeconds = nextStep.minutes * 60;

  if (nextStep.type === "break") {
    beginBreak(nextStep);
  } else {
    choicePanel.hidden = true;
    syncChoicePlaceholder();
    breakNotice.hidden = true;

    timerStatus.textContent = "Back to your adventure!";
  }

  updateDisplay();
  updateSteps();
  updateMap();
}

// ========================================
// BREAKS AND CHOICES
// ========================================

function beginBreak(step) {
  breakNotice.hidden = false;

  if (step.choice) {
    awaitingChoice = true;
    choicePanel.hidden = false;
    syncChoicePlaceholder();
    timerStatus.textContent = "Choose the next delivery town";
    startButton.textContent = "Waiting for destination";
    breakNotice.querySelector("strong").textContent =
      "A crossroads lies ahead!";
    breakNotice.querySelector("p").textContent =
      "Take a short rest, then choose which town the courier will visit.";
    return;
  }

  choicePanel.hidden = true;
  syncChoicePlaceholder();

  if (selectedSession === "long" && step.arrival) {
    const arrivalPlace = destinations[step.arrival];
    const legNumber = longRouteStops.indexOf(step.arrival) + 1;
    saveCurrentLocation(step.arrival);
    applyDestinationTheme(step.arrival);

    const travelDialogues = {
      1: [
        "Thirty-five minutes of focused study have carried the courier to " +
          arrivalPlace.name +
          ". The town gates swing open; take a seven-and-a-half-minute rest before the next leg.",
        "The first stretch is complete! After 35 focused minutes, the courier reaches " +
          arrivalPlace.name +
          " with the parcel safe and sound. Rest your feet before setting out again.",
        "Word travels quickly along the trade road: the courier has arrived in " +
          arrivalPlace.name +
          ". One 35-minute leg behind you. Enjoy a 7:30 pause before continuing.",
      ],
      2: [
        "The second 35-minute leg is complete, and " +
          arrivalPlace.name +
          " welcomes the courier. One final 35-minute stretch remains: the road back home.",
        "After another 35 minutes of steady focus, the courier arrives in " +
          arrivalPlace.name +
          ". The return road is next. Take your 7:30 rest before the final leg.",
        "Another milestone reached! The courier has crossed into " +
          arrivalPlace.name +
          ". Rest for seven and a half minutes; the guild lanterns are waiting back home.",
      ],
    };

    const options = travelDialogues[legNumber] || travelDialogues[1];
    breakNotice.querySelector("strong").textContent =
      legNumber === 1
        ? "First stop: " + arrivalPlace.name
        : "Second stop: " + arrivalPlace.name;
    breakNotice.querySelector("p").textContent =
      options[Math.floor(Math.random() * options.length)];
  } else {
    breakNotice.querySelector("strong").textContent = "Time for a rest!";
    breakNotice.querySelector("p").textContent =
      "Take your " +
      (step.minutes % 1
        ? "seven-and-a-half-minute"
        : step.minutes + "-minute") +
      " rest before continuing your delivery route.";
  }
}

function makeChoice(choice) {
  destination = choice;
  awaitingChoice = false;
  choicePanel.hidden = true;
  syncChoicePlaceholder();

  const place = destinations[choice];

  if (place) {
    applyDestinationTheme(choice, place.name.toUpperCase());
    breakNotice.querySelector("strong").textContent =
      place.heading + " awaits!";
    breakNotice.querySelector("p").textContent =
      "The route is set for " +
      place.name +
      ". Rest up before the courier continues the journey.";
  }

  timerStatus.textContent = "Your delivery route continues!";

  if (timerRunning) {
    startButton.textContent = "Pause";
  } else {
    startButton.textContent = "Resume";
  }
}

// ========================================
// COMPLETE ADVENTURE
// ========================================

function finishSession() {
  clearInterval(timerInterval);

  timerRunning = false;
  awaitingChoice = false;

  mapTrack.classList.remove("walking");

  sessionCount++;

  // Award bonus XP for finishing the whole quest.

  const questBonusXP = sessions[selectedSession].bonusXP;
  completedQuestBonus += questBonusXP;

  updateXPDisplay();

  remainingSeconds = 0;
  elapsedSeconds = totalDuration;

  timeDisplay.textContent = "00:00";

  timerCircle.style.strokeDashoffset = circumference;

  updateSteps();
  updateMap();

  phaseLabel.textContent = "QUEST COMPLETE";
  timerStatus.textContent = "Well done, adventurer!";

  startButton.textContent = "Adventure Complete";
  startButton.disabled = true;

  choicePanel.hidden = true;
  syncChoicePlaceholder();
  breakNotice.hidden = true;

  let message = "You've successfully completed your adventure.";

  if (selectedSession === "short") {
    message =
      "The supplies have been delivered safely to the neighboring village. Another successful courier run!";
  }

  if (selectedSession === "medium" && destinations[destination]) {
    saveCurrentLocation(destination);
    applyDestinationTheme(currentLocation);
    message = destinations[destination].message;
  }

  if (selectedSession === "long") {
    const homewardTown = longRouteOrigin;
    saveCurrentLocation(homewardTown);
    applyDestinationTheme(homewardTown);
    message =
      "The Grand Courier Route is complete! After visiting " +
      destinations[longRouteStops[0]].name +
      " and " +
      destinations[longRouteStops[1]].name +
      ", the courier has made it all the way back to " +
      destinations[homewardTown].name +
      ". Across 105 minutes of focused study and two 7-minute-30-second rests, every parcel is accounted for, every road is traveled, and the full round trip is complete in exactly two hours!";
  }

  message +=
    " You earned " + questBonusXP + " bonus XP for completing the quest!";

  completionMessage.textContent = message;

  completionOverlay.hidden = false;
}

// ========================================
// EVENT LISTENERS
// ========================================

startButton.addEventListener("click", startTimer);

function toggleProfileDropdown() {
  const isExpanded = profileDropdown.classList.toggle("expanded");
  profileToggle.setAttribute("aria-expanded", String(isExpanded));
  profileDetails.inert = !isExpanded;
}

profileToggle.addEventListener("click", toggleProfileDropdown);

profileToggle.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    toggleProfileDropdown();
  }
});

resetButton.addEventListener("click", () => {
  initializeSession(selectedSession);
});

document.querySelectorAll(".session-button").forEach((button) => {
  button.addEventListener("click", () => {
    initializeSession(button.dataset.session);
  });
});

document.getElementById("closeCompletion").addEventListener("click", () => {
  completionOverlay.hidden = true;

  initializeSession(selectedSession);
});

// ========================================
// LAYOUT SELECTION
// ========================================

const layoutPicker = document.getElementById("layoutPicker");
const LAYOUT_STORAGE_KEY = "studyspace-layout";

function setLayout(layout, save = true) {
  const selectedLayout = layout === "atlas" ? "atlas" : "classic";
  document.body.classList.toggle("layout-atlas", selectedLayout === "atlas");
  syncChoicePlaceholder();
  layoutPicker.value = selectedLayout;
  if (save) {
    try {
      localStorage.setItem(LAYOUT_STORAGE_KEY, selectedLayout);
    } catch (error) {
      /* Layout remains active for this visit. */
    }
  }
  // Rebuild map coordinates for the selected orientation without resetting the timer.
  buildMap();
  updateMap();
}

layoutPicker.addEventListener("change", () => setLayout(layoutPicker.value));

let savedLayout = "classic";
try {
  const storedLayout = localStorage.getItem(LAYOUT_STORAGE_KEY);
  if (storedLayout === "atlas" || storedLayout === "classic")
    savedLayout = storedLayout;
} catch (error) {
  /* Use the default layout. */
}
setLayout(savedLayout, false);

// ========================================
// INITIAL LOAD
// ========================================

initializeSession("short");
