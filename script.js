const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

const generateBtn = document.getElementById("generateBtn");
const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");

const sizeSlider = document.getElementById("sizeSlider");
const speedSlider = document.getElementById("speedSlider");
const sizeValue = document.getElementById("sizeValue");
const speedValue = document.getElementById("speedValue");
const waveShapeSelect = document.getElementById("waveShape");

let array = [];
let steps = [];
let isSorting = false;
let isPaused = false;
let audioCtx = null;

const highlights = {
  active: [],
  sorted: new Set(),
};

sizeValue.textContent = sizeSlider.value;
speedValue.textContent = speedSlider.value;

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
}

function generateArray(size) {
  const arr = [];
  for (let i = 0; i < size; i++) {
    arr.push(randomInt(5, 100));
  }
  return arr;
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function drawArray() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const n = array.length;
  const barWidth = canvas.width / n;
  const maxValue = Math.max(...array, 1);

  for (let i = 0; i < n; i++) {
    const value = array[i];
    const height = (value / maxValue) * (canvas.height - 20);
    const x = i * barWidth;
    const y = canvas.height - height;

    if (highlights.sorted.has(i)) {
      ctx.fillStyle = "#10b981";
    } else if (highlights.active.includes(i)) {
      ctx.fillStyle = "#f59e0b";
    } else {
      ctx.fillStyle = "#60a5fa";
    }

    ctx.fillRect(x, y, Math.max(barWidth - 1, 1), height);
  }
}

function bubbleSortSteps(input) {
  const arr = [...input];
  const localSteps = [];
  const n = arr.length;

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n - i - 1; j++) {
      localSteps.push({
        type: "compare",
        indices: [j, j + 1],
      });

      if (arr[j] > arr[j + 1]) {
        localSteps.push({
          type: "swap",
          indices: [j, j + 1],
        });

        [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
      }
    }

    const sortedIndex = n - i - 1;

    localSteps.push({
      type: "markSorted",
      indices: [sortedIndex],
    });

    // po każdym przebiegu przejdź przez wszystkie już posortowane elementy
    const sortedIndices = [];
    for (let k = sortedIndex; k < n; k++) {
      sortedIndices.push(k);
    }

    localSteps.push({
      type: "scanSorted",
      indices: sortedIndices,
    });
  }

  return localSteps;
}

function applyStep(step) {
  if (step.type === "compare") {
    highlights.active = [...step.indices];
  }

  if (step.type === "swap") {
    const [i, j] = step.indices;
    [array[i], array[j]] = [array[j], array[i]];
    highlights.active = [i, j];
  }

  if (step.type === "markSorted") {
    const [i] = step.indices;
    highlights.sorted.add(i);
    highlights.active = [];
  }
}

function getDelay() {
  const value = Number(speedSlider.value);
  return Math.max(1, 201 - value);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function valueToFrequency(value, minValue, maxValue) {
  const minFreq = 180;
  const maxFreq = 1100;

  if (maxValue === minValue) return minFreq;

  const normalized = (value - minValue) / (maxValue - minValue);
  return minFreq + normalized * (maxFreq - minFreq);
}

function playTone(value) {
  if (!audioCtx) return;

  const minValue = Math.min(...array);
  const maxValue = Math.max(...array);
  const frequency = valueToFrequency(value, minValue, maxValue);

  const oscillator = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();

  oscillator.type = waveShapeSelect.value;
  oscillator.frequency.setValueAtTime(frequency, audioCtx.currentTime);

  gainNode.gain.setValueAtTime(0.0001, audioCtx.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.06, audioCtx.currentTime + 0.01);
  gainNode.gain.exponentialRampToValueAtTime(
    0.0001,
    audioCtx.currentTime + 0.08,
  );

  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  oscillator.start();
  oscillator.stop(audioCtx.currentTime + 0.09);
}

function playStepSound(step) {
  if (step.type !== "compare" && step.type !== "swap") return;

  const [i] = step.indices;
  playTone(array[i]);
}

async function runSortingAnimation() {
  if (isSorting) return;

  initAudio();

  if (audioCtx.state === "suspended") {
    await audioCtx.resume();
  }

  isSorting = true;
  isPaused = false;
  highlights.sorted.clear();
  startBtn.disabled = true;
  sizeSlider.disabled = true;

  steps = bubbleSortSteps(array);

  for (const step of steps) {
    while (isPaused) {
      await sleep(30);
    }

    if (step.type === "scanSorted") {
      for (const i of step.indices) {
        while (isPaused) {
          await sleep(30);
        }

        highlights.active = [i];
        drawArray();
        playTone(array[i]);

        await sleep(getDelay());
      }

      highlights.active = [];
      drawArray();
      continue;
    }

    applyStep(step);
    drawArray();
    playStepSound(step);

    await sleep(getDelay());
  }

  highlights.active = [];
  for (let i = 0; i < array.length; i++) {
    highlights.sorted.add(i);
  }
  drawArray();

  // 5 dodatkowych końcowych przebiegów
  for (let pass = 0; pass < 5; pass++) {
    for (let i = 0; i < array.length; i++) {
      while (isPaused) {
        await sleep(30);
      }

      highlights.active = [i];
      drawArray();
      playTone(array[i]);

      await sleep(getDelay());
    }
  }

  highlights.active = [];
  drawArray();

  isSorting = false;
  startBtn.disabled = false;
  sizeSlider.disabled = false;
}

function resetVisualization() {
  if (isSorting) return;

  array = generateArray(Number(sizeSlider.value));
  highlights.active = [];
  highlights.sorted.clear();
  drawArray();
}

generateBtn.addEventListener("click", resetVisualization);

startBtn.addEventListener("click", () => {
  runSortingAnimation();
});

pauseBtn.addEventListener("click", () => {
  if (!isSorting) return;
  isPaused = !isPaused;
});

sizeSlider.addEventListener("input", () => {
  sizeValue.textContent = sizeSlider.value;
  resetVisualization();
});

speedSlider.addEventListener("input", () => {
  speedValue.textContent = speedSlider.value;
});

resetVisualization();
