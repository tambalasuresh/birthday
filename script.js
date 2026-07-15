const sparkleDelay = 1200;
const slideDelay = 3800;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const slides = [...document.querySelectorAll(".slide")];
const songToggle = document.querySelector(".song-toggle");
const songText = document.querySelector(".song-text");
const birthdayAudioElement = document.querySelector("#birthday-audio");
const BrowserAudioContext = window.AudioContext || window.webkitAudioContext;
const sparkleShapes = ["star", "dot", "ribbon", "diamond"];
const sparkleColors = ["#f5b454", "#ff6b5a", "#52c6b8", "#fff3c4", "#f48fb1"];
const birthdayTune = [
  ["G4", 0.3], ["G4", 0.3], ["A4", 0.6], ["G4", 0.6], ["C5", 0.6], ["B4", 1],
  ["G4", 0.3], ["G4", 0.3], ["A4", 0.6], ["G4", 0.6], ["D5", 0.6], ["C5", 1],
  ["G4", 0.3], ["G4", 0.3], ["G5", 0.6], ["E5", 0.6], ["C5", 0.6], ["B4", 0.6], ["A4", 1],
  ["F5", 0.3], ["F5", 0.3], ["E5", 0.6], ["C5", 0.6], ["D5", 0.6], ["C5", 1.15],
];
const harmonyNotes = ["C4", "G3", "F3", "G3"];

let activeIndex = 0;
let slideTimer = 0;
let previousIndex = 0;
let audioContext = null;
let birthdayAudio = null;
let birthdaySongUrl = "";
let songTimers = [];
let activeOscillators = [];
let autoStartTimer = 0;
let autoStartTries = 0;
let songPlaying = false;
let songStarting = false;
let songUnlocked = false;
let userStoppedSong = false;

function throwSparkles() {
  for (let index = 0; index < 84; index += 1) {
    const sparkle = document.createElement("span");
    const shape = sparkleShapes[index % sparkleShapes.length];
    const size = 5 + Math.random() * 15;
    const startFromCenter = Math.random() > 0.28;
    const blastFromBottom = index < 56;
    sparkle.className = `sparkle ${blastFromBottom ? "blast" : "fall"} ${shape}`;
    sparkle.style.left = startFromCenter
      ? `${38 + Math.random() * 24}vw`
      : `${Math.random() * 100}vw`;
    sparkle.style.color = sparkleColors[index % sparkleColors.length];
    sparkle.style.background = "currentColor";
    sparkle.style.width = `${size}px`;
    sparkle.style.height = shape === "ribbon" ? `${size * 2.2}px` : `${size}px`;
    sparkle.style.setProperty("--rise", `${86 + Math.random() * 30}vh`);
    sparkle.style.setProperty("--fall", `${106 + Math.random() * 16}vh`);
    sparkle.style.setProperty("--drift", `${Math.random() * 320 - 160}px`);
    sparkle.style.setProperty("--spin", `${Math.random() * 880 + 260}deg`);
    sparkle.style.setProperty("--pop", `${1.35 + Math.random() * 0.55}`);
    sparkle.style.animationDelay = `${Math.random() * 220}ms`;
    sparkle.style.animationDuration = `${1300 + Math.random() * 880}ms`;
    document.body.appendChild(sparkle);
    window.setTimeout(() => sparkle.remove(), 2600);
  }
}

if (!reduceMotion) {
  throwSparkles();
  window.setInterval(throwSparkles, sparkleDelay);
}

function showSlide(index) {
  previousIndex = activeIndex;
  activeIndex = (index + slides.length) % slides.length;

  slides.forEach((slide, slideIndex) => {
    slide.classList.toggle("active", slideIndex === activeIndex);
    slide.classList.toggle("previous", slideIndex === previousIndex && slideIndex !== activeIndex);
  });
}

function showNextSlide() {
  showSlide(activeIndex + 1);
}

function restartSlider() {
  window.clearInterval(slideTimer);
  slideTimer = window.setInterval(showNextSlide, slideDelay);
}

function noteToFrequency(note) {
  const noteNames = {
    C: -9,
    "C#": -8,
    D: -7,
    "D#": -6,
    E: -5,
    F: -4,
    "F#": -3,
    G: -2,
    "G#": -1,
    A: 0,
    "A#": 1,
    B: 2,
  };
  const [, pitch, octave] = note.match(/^([A-G]#?)(\d)$/);
  const semitones = noteNames[pitch] + (Number(octave) - 4) * 12;
  return 440 * 2 ** (semitones / 12);
}

function createBirthdaySongUrl() {
  const sampleRate = 22050;
  const beat = 0.46;
  const songLength = birthdayTune.reduce((total, [, length]) => total + length * beat, 0) + 0.9;
  const samples = new Float32Array(Math.ceil(songLength * sampleRate));

  function addTone(note, start, duration, volume) {
    const frequency = noteToFrequency(note);
    const startSample = Math.floor(start * sampleRate);
    const endSample = Math.min(samples.length, Math.floor((start + duration) * sampleRate));

    for (let sample = startSample; sample < endSample; sample += 1) {
      const t = (sample - startSample) / sampleRate;
      const fadeIn = Math.min(1, t / 0.025);
      const fadeOut = Math.min(1, (duration - t) / 0.12);
      const envelope = Math.max(0, Math.min(fadeIn, fadeOut));
      const tone =
        Math.sin(2 * Math.PI * frequency * t) * 0.78 +
        Math.sin(2 * Math.PI * frequency * 2 * t) * 0.14;
      samples[sample] += tone * volume * envelope;
    }
  }

  let time = 0.08;
  let beatPosition = 0;
  birthdayTune.forEach(([note, length], index) => {
    const duration = length * beat;
    addTone(note, time, duration, 0.34);
    addTone(note, time + 0.015, duration * 0.85, 0.12);

    if (index % 6 === 0) {
      addTone(harmonyNotes[(index / 6) % harmonyNotes.length], time, beat * 1.7, 0.16);
    }

    if (beatPosition % 2 < 0.02) {
      addTone("C6", time, 0.06, 0.08);
    }

    time += duration;
    beatPosition += length;
  });

  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  function writeText(offset, text) {
    for (let index = 0; index < text.length; index += 1) {
      view.setUint8(offset + index, text.charCodeAt(index));
    }
  }

  writeText(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, samples.length * 2, true);

  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index]));
    view.setInt16(44 + index * 2, sample * 0x7fff, true);
  }

  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

function getBirthdayAudio() {
  if (birthdayAudio) {
    return birthdayAudio;
  }

  birthdayAudio = birthdayAudioElement || new Audio();
  if (!birthdayAudioElement) {
    birthdaySongUrl = birthdaySongUrl || createBirthdaySongUrl();
    birthdayAudio.src = birthdaySongUrl;
  }

  birthdayAudio.autoplay = true;
  birthdayAudio.loop = true;
  birthdayAudio.preload = "auto";
  birthdayAudio.volume = 0.82;
  birthdayAudio.setAttribute("playsinline", "");
  birthdayAudio.addEventListener("playing", () => {
    songPlaying = true;
    songStarting = false;
    songUnlocked = true;
    window.clearInterval(autoStartTimer);
    setSongStatus("Birthday Song Playing", true);
  });
  birthdayAudio.addEventListener("pause", () => {
    if (!songPlaying) {
      setSongStatus("Birthday Song Ready");
    }
  });
  if (!birthdayAudioElement) {
    document.body.appendChild(birthdayAudio);
  }
  return birthdayAudio;
}

function setSongStatus(text, isPlaying = false) {
  if (!songToggle || !songText) {
    return;
  }

  songToggle.dataset.playing = String(isPlaying);
  songToggle.setAttribute("aria-label", isPlaying ? "Stop birthday song" : "Start birthday song");
  songToggle.title = isPlaying ? "Stop birthday song" : "Start birthday song";
  songText.textContent = text;
}

function playNote(note, startTime, duration, volume = 0.16, type = "triangle") {
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(noteToFrequency(note), startTime);
  gain.gain.setValueAtTime(0, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  activeOscillators.push(oscillator);
  oscillator.addEventListener("ended", () => {
    activeOscillators = activeOscillators.filter((active) => active !== oscillator);
  });
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.03);
}

function stopBirthdaySong() {
  userStoppedSong = true;
  window.clearInterval(autoStartTimer);
  songTimers.forEach((timer) => window.clearTimeout(timer));
  songTimers = [];
  activeOscillators.forEach((oscillator) => {
    try {
      oscillator.stop();
    } catch (error) {
      // Already stopped.
    }
  });
  activeOscillators = [];

  if (birthdayAudio) {
    birthdayAudio.pause();
    birthdayAudio.currentTime = 0;
  }
  songPlaying = false;
  songStarting = false;
  setSongStatus("Birthday Song Stopped");
}

function scheduleBirthdaySong() {
  songPlaying = true;
  songUnlocked = true;
  setSongStatus("Birthday Song Playing", true);

  const beat = 0.46;
  let time = audioContext.currentTime + 0.06;
  let beatPosition = 0;

  birthdayTune.forEach(([note, length], index) => {
    const duration = beat * length;
    playNote(note, time, duration, 0.26, "triangle");
    playNote(note, time + 0.012, duration * 0.86, 0.09, "sine");

    if (index % 6 === 0) {
      playNote(harmonyNotes[(index / 6) % harmonyNotes.length], time, beat * 1.7, 0.12, "sine");
    }

    if (beatPosition % 2 < 0.02) {
      playNote("C6", time, 0.06, 0.055, "square");
    }

    time += duration;
    beatPosition += length;
  });

  const restartDelay = Math.max(0, (time - audioContext.currentTime) * 1000);
  songTimers.push(window.setTimeout(() => {
    if (userStoppedSong) {
      songPlaying = false;
      setSongStatus("Birthday Song Stopped");
      return;
    }

    songPlaying = false;
    startBirthdaySong();
  }, restartDelay + 900));
}

function startBirthdaySong() {
  userStoppedSong = false;

  if (songPlaying || songStarting || !songToggle) {
    return;
  }

  if (BrowserAudioContext) {
    startWebAudioSong();
    return;
  }

  songStarting = true;
  setSongStatus("Birthday Song Starting");

  const audio = getBirthdayAudio();
  audio.play().then(() => {
    songPlaying = true;
    songStarting = false;
    songUnlocked = true;
    window.clearInterval(autoStartTimer);
    setSongStatus("Birthday Song Playing", true);
  }).catch(() => {
    songStarting = false;

    if (!BrowserAudioContext) {
      setSongStatus("Birthday Song Ready");
      return;
    }

    audioContext = audioContext || new BrowserAudioContext();
    audioContext.resume().then(() => {
      if (audioContext.state === "running" && !songPlaying) {
        window.clearInterval(autoStartTimer);
        scheduleBirthdaySong();
        return;
      }

      if (!songPlaying) {
        setSongStatus("Birthday Song Ready");
      }
    }).catch(() => {
      if (!songPlaying) {
        setSongStatus("Birthday Song Ready");
      }
    });
  });
}

function startWebAudioSong() {
  userStoppedSong = false;

  if (songPlaying || songStarting) {
    return;
  }

  if (!BrowserAudioContext) {
    setSongStatus("Song not supported");
    return;
  }

  songStarting = true;
  audioContext = audioContext || new BrowserAudioContext();
  setSongStatus("Birthday Song Starting");
  audioContext.resume().then(() => {
    if (audioContext.state === "running" && !songPlaying) {
      songStarting = false;
      window.clearInterval(autoStartTimer);
      scheduleBirthdaySong();
      return;
    }

    songStarting = false;
    if (!songPlaying) {
      setSongStatus("Birthday Song Ready");
    }
  }).catch(() => {
    songStarting = false;
    if (!songPlaying) {
      setSongStatus("Birthday Song Ready");
    }
  });
}

function autoStartBirthdaySong() {
  if (userStoppedSong) {
    return;
  }

  startBirthdaySong();

  window.clearInterval(autoStartTimer);
  autoStartTries = 0;
  autoStartTimer = window.setInterval(() => {
    autoStartTries += 1;

    if (songPlaying || autoStartTries > 10) {
      window.clearInterval(autoStartTimer);
      return;
    }

    startBirthdaySong();
  }, 650);
}

showSlide(0);
restartSlider();
autoStartBirthdaySong();
window.addEventListener("DOMContentLoaded", autoStartBirthdaySong, { once: true });
window.addEventListener("load", autoStartBirthdaySong, { once: true });
window.addEventListener("pageshow", autoStartBirthdaySong, { once: true });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !songPlaying && !userStoppedSong) {
    autoStartBirthdaySong();
  }
});

document.addEventListener("pointerdown", () => {
  if (!songUnlocked && !userStoppedSong) {
    startBirthdaySong();
  }
}, { once: true });

if (songToggle) {
  songToggle.addEventListener("pointerdown", (event) => {
    event.stopPropagation();
  });

  songToggle.addEventListener("click", () => {
    if (songPlaying || songStarting) {
      stopBirthdaySong();
      return;
    }

    startBirthdaySong();
  });
}
