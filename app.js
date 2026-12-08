const videosList = document.querySelector("#videos-list");
const videosPage = document.querySelector("#videos-page");
const watchGate = document.querySelector("#watch-gate");
const heroActionButton = document.querySelector("#hero-action-button");
const gateLoginButton = document.querySelector("#gate-login-button");
const catalogNavLink = document.querySelector("#catalog-nav-link");
const searchInput = document.querySelector("#video-search-input");
const clearSearchButton = document.querySelector("#clear-video-search");
const videosSearchEmpty = document.querySelector("#videos-search-empty");
const previousVideosButton = document.querySelector("#previous-videos");
const nextVideosButton = document.querySelector("#next-videos");
const addVideoButton = document.querySelector("#add-video-button");
const addVideoDialog = document.querySelector("#add-video-dialog");
const addVideoForm = document.querySelector("#add-video-form");
const newVideoTitle = document.querySelector("#new-video-title");
const newVideoFile = document.querySelector("#new-video-file");
const newVideoPoster = document.querySelector("#new-video-poster");
const posterPreview = document.querySelector("#poster-preview");
const videoUploadProgress = document.querySelector("#video-upload-progress");
const videoUploadStatus = document.querySelector("#video-upload-status");
const submitAddVideoButton = document.querySelector("#submit-add-video");
const cancelAddVideoButton = document.querySelector("#cancel-add-video");
const accountSummary = document.querySelector("#account-summary");
const accountInfoBar = document.querySelector("#account-info-bar");
const accountInfoName = document.querySelector("#account-info-name");
const accountInfoEmail = document.querySelector("#account-info-email");
const accountStatus = document.querySelector("#account-status");
const accountFields = document.querySelector(".account-fields");
const signInButton = document.querySelector("#sign-in-button");
const signUpButton = document.querySelector("#sign-up-button");
const signOutButton = document.querySelector("#sign-out-button");
const newRecoveryCodeButton = document.querySelector(
  "#new-recovery-code-button",
);
const recoveryCodeResult = document.querySelector(
  "#recovery-code-result",
);
const recoveryCode = document.querySelector("#recovery-code");
const recoveryForm = document.querySelector("#password-recovery-form");
const accountPanel = document.querySelector(".account-panel");
const accountEmail = document.querySelector("#account-email");
const accountPassword = document.querySelector("#account-password");
const accountName = document.querySelector("#account-name");
const installAppButton = document.querySelector("#install-app-button");
const videoUploadAllowedEmail = "hendrikbrouns2@hotmail.com";
const maxVideoSize = 1024 * 1024 * 1024;
const maxPosterSize = 5 * 1024 * 1024;
const posterMimeTypes = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const configuredUrl = window.STREAMX_SUPABASE_CONFIG?.url?.trim();
const configuredKey = window.STREAMX_SUPABASE_CONFIG?.anonKey?.trim();
const supabaseClient =
  configuredUrl && configuredKey && window.supabase?.createClient
    ? window.supabase.createClient(configuredUrl, configuredKey)
    : null;
let currentUser = null;
const videoCards = [];
const renderedUploadedVideoIds = new Set();
let installPromptEvent = null;

function normalizeSearchText(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("nl")
    .trim();
}

function filterVideos() {
  const query = normalizeSearchText(searchInput.value);
  clearSearchButton.hidden = !query;

  const visibleVideoCount = videoCards.reduce((count, item) => {
    const matches = normalizeSearchText(
      `${item.video.title} ${item.video.year || ""}`,
    ).includes(query);
    item.card.hidden = !matches;
    return count + Number(matches);
  }, 0);
  videosSearchEmpty.hidden = query.length === 0 || visibleVideoCount > 0;
  updateVideoCarouselControls();
}

function updateVideoCarouselControls() {
  const maxScroll = videosList.scrollWidth - videosList.clientWidth;
  const canScroll = maxScroll > 2;
  previousVideosButton.hidden = !canScroll || videosList.scrollLeft <= 2;
  nextVideosButton.hidden =
    !canScroll || videosList.scrollLeft >= maxScroll - 2;
}

function scrollVideoCarousel(direction) {
  videosList.scrollBy({
    left: direction * Math.max(videosList.clientWidth * 0.8, 240),
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
  });
}

previousVideosButton.addEventListener("click", () => scrollVideoCarousel(-1));
nextVideosButton.addEventListener("click", () => scrollVideoCarousel(1));
videosList.addEventListener("scroll", updateVideoCarouselControls, {
  passive: true,
});
window.addEventListener("resize", updateVideoCarouselControls);

function createVideoPlayer(video, sourceUrl) {
  const player = document.createElement("div");
  player.className = "video-player";

  const media = document.createElement("video");
  media.className = "video-frame";
  media.playsInline = true;
  media.preload = "metadata";
  media.src = sourceUrl;
  if (typeof video.poster_url === "string" && video.poster_url) {
    media.poster = video.poster_url;
  }
  media.setAttribute("aria-label", video.title);

  const controls = document.createElement("div");
  controls.className = "video-controls";

  const playButton = document.createElement("button");
  playButton.className = "video-control-button video-play-button";
  playButton.type = "button";
  playButton.textContent = "▶";
  playButton.setAttribute("aria-label", "Afspelen");

  const rewindButton = document.createElement("button");
  rewindButton.className = "video-control-button video-skip-button";
  rewindButton.type = "button";
  rewindButton.textContent = "−10s";
  rewindButton.setAttribute("aria-label", "10 seconden terug");
  rewindButton.title = "10 seconden terug";

  const progress = document.createElement("input");
  progress.className = "video-progress";
  progress.type = "range";
  progress.min = "0";
  progress.max = "1000";
  progress.value = "0";
  progress.setAttribute("aria-label", "Voortgang video");

  const forwardButton = document.createElement("button");
  forwardButton.className = "video-control-button video-skip-button";
  forwardButton.type = "button";
  forwardButton.textContent = "+10s";
  forwardButton.setAttribute("aria-label", "10 seconden verder");
  forwardButton.title = "10 seconden verder";

  const timeLabel = document.createElement("span");
  timeLabel.className = "video-time";
  timeLabel.textContent = "0:00 / 0:00";

  const fullscreenButton = document.createElement("button");
  fullscreenButton.className =
    "video-control-button video-fullscreen-button";
  fullscreenButton.type = "button";
  fullscreenButton.textContent = "⛶";
  fullscreenButton.setAttribute("aria-label", "Volledig scherm");
  fullscreenButton.title = "Volledig scherm";

  const status = document.createElement("p");
  status.className = "video-player-status";
  status.setAttribute("role", "status");
  status.hidden = true;
  let videoFullscreen = false;
  let controlsHideTimer = 0;
  let lastPointerType = "";

  function formatTime(seconds) {
    if (!Number.isFinite(seconds)) return "0:00";
    const totalSeconds = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(totalSeconds / 60);
    const remainingSeconds = String(totalSeconds % 60).padStart(2, "0");
    if (minutes < 60) return `${minutes}:${remainingSeconds}`;
    const hours = Math.floor(minutes / 60);
    return `${hours}:${String(minutes % 60).padStart(2, "0")}:${remainingSeconds}`;
  }

  function updateControls() {
    const hasDuration =
      Number.isFinite(media.duration) && media.duration > 0;
    playButton.textContent = media.paused ? "▶" : "Ⅱ";
    playButton.setAttribute(
      "aria-label",
      media.paused ? "Afspelen" : "Pauzeren",
    );
    rewindButton.disabled = !hasDuration;
    forwardButton.disabled = !hasDuration;
    progress.disabled = !hasDuration;
    if (hasDuration) {
      progress.value = String(
        Math.round((media.currentTime / media.duration) * 1000),
      );
    }
    timeLabel.textContent = `${formatTime(media.currentTime)} / ${formatTime(media.duration)}`;
  }

  function seekBy(seconds) {
    if (!Number.isFinite(media.duration) || media.duration <= 0) return;
    media.currentTime = Math.min(
      media.duration,
      Math.max(0, media.currentTime + seconds),
    );
  }

  function isFullscreen() {
    return document.fullscreenElement === player || videoFullscreen;
  }

  function clearControlsHideTimer() {
    window.clearTimeout(controlsHideTimer);
    controlsHideTimer = 0;
  }

  function showControls(autoHide = false) {
    clearControlsHideTimer();
    player.classList.remove("is-controls-hidden");
    player.classList.add("is-controls-visible");
    if (autoHide && isFullscreen() && lastPointerType === "mouse") {
      controlsHideTimer = window.setTimeout(() => {
        player.classList.remove("is-controls-visible");
        player.classList.add("is-controls-hidden");
      }, 2400);
    }
  }

  function hideControls() {
    clearControlsHideTimer();
    player.classList.remove("is-controls-visible");
    player.classList.toggle("is-controls-hidden", isFullscreen());
  }

  function updateFullscreenButton() {
    const fullscreen = isFullscreen();
    const label = fullscreen ? "Volledig scherm verlaten" : "Volledig scherm";
    fullscreenButton.setAttribute("aria-label", label);
    fullscreenButton.title = label;
    if (fullscreen) {
      showControls(lastPointerType === "mouse");
    } else {
      clearControlsHideTimer();
      player.classList.remove("is-controls-visible", "is-controls-hidden");
    }
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === player) {
        await document.exitFullscreen();
      } else if (videoFullscreen && media.webkitExitFullscreen) {
        media.webkitExitFullscreen();
      } else if (player.requestFullscreen) {
        await player.requestFullscreen();
      } else if (media.webkitEnterFullscreen) {
        media.webkitEnterFullscreen();
      } else {
        throw new Error("Fullscreen is niet beschikbaar.");
      }
    } catch {
      status.textContent = "Volledig scherm openen is niet gelukt.";
      status.hidden = false;
    }
  }

  playButton.addEventListener("click", () => {
    if (media.paused) {
      media.play().catch(() => {
        status.textContent = "Deze video kan niet worden afgespeeld.";
        status.hidden = false;
      });
    } else {
      media.pause();
    }
  });
  rewindButton.addEventListener("click", () => seekBy(-10));
  forwardButton.addEventListener("click", () => seekBy(10));
  fullscreenButton.addEventListener("click", toggleFullscreen);
  player.addEventListener("fullscreenchange", updateFullscreenButton);
  player.addEventListener("pointerdown", (event) => {
    lastPointerType = event.pointerType;
  });
  player.addEventListener("pointerenter", (event) => {
    lastPointerType = event.pointerType;
    if (event.pointerType === "mouse") showControls();
  });
  player.addEventListener("pointermove", (event) => {
    lastPointerType = event.pointerType;
    if (event.pointerType === "mouse") showControls(true);
  });
  player.addEventListener("pointerleave", (event) => {
    lastPointerType = event.pointerType;
    if (event.pointerType === "mouse") {
      const focusedElement = document.activeElement;
      if (
        player.contains(focusedElement) &&
        typeof focusedElement.blur === "function"
      ) {
        focusedElement.blur();
      }
      hideControls();
    }
  });
  player.addEventListener("focusin", () => {
    showControls(isFullscreen());
  });
  player.addEventListener("keydown", () => {
    showControls(isFullscreen());
  });
  media.addEventListener("webkitbeginfullscreen", () => {
    videoFullscreen = true;
    updateFullscreenButton();
  });
  media.addEventListener("webkitendfullscreen", () => {
    videoFullscreen = false;
    updateFullscreenButton();
  });
  progress.addEventListener("input", () => {
    if (!Number.isFinite(media.duration) || media.duration <= 0) return;
    media.currentTime =
      (Number(progress.value) / 1000) * media.duration;
  });
  for (const eventName of [
    "durationchange",
    "loadedmetadata",
    "timeupdate",
    "play",
    "pause",
    "ended",
  ]) {
    media.addEventListener(eventName, updateControls);
  }
  media.addEventListener("error", () => {
    status.textContent = "Deze video kan niet worden geladen.";
    status.hidden = false;
  });

  controls.append(
    playButton,
    rewindButton,
    progress,
    forwardButton,
    timeLabel,
    fullscreenButton,
  );
  player.append(media, controls, status);
  updateControls();
  return player;
}

function setAccountStatus(message, isError = false) {
  accountStatus.textContent = message;
  accountStatus.dataset.error = String(isError);
}

function renderAccount(user) {
  currentUser = user;
  watchGate.hidden = Boolean(user);
  videosPage.hidden = !user;
  addVideoButton.hidden =
    !user ||
    user.email?.trim().toLowerCase() !== videoUploadAllowedEmail;
  if (user) {
    const displayName =
      user.user_metadata?.display_name ||
      user.email?.split("@")[0] ||
      "Gebruiker";
    accountSummary.textContent = `Account · ${displayName}`;
    accountInfoName.textContent = displayName;
    accountInfoEmail.textContent = user.email || "";
    accountInfoBar.hidden = false;
    accountFields.hidden = true;
    signInButton.hidden = true;
    signUpButton.hidden = true;
    newRecoveryCodeButton.hidden = false;
    signOutButton.hidden = false;
    accountPanel.open = false;
    heroActionButton.textContent = "Naar mijn aanbod";
    setAccountStatus("Je bent ingelogd. Veel kijkplezier!");
  } else {
    if (addVideoDialog.open) addVideoDialog.close();
    accountSummary.textContent = "Inloggen";
    accountInfoBar.hidden = true;
    accountFields.hidden = false;
    signInButton.hidden = false;
    signUpButton.hidden = false;
    newRecoveryCodeButton.hidden = true;
    signOutButton.hidden = true;
    accountPanel.open = false;
    heroActionButton.textContent = "Inloggen om te kijken";
    videosList.replaceChildren();
    videoCards.length = 0;
    renderedUploadedVideoIds.clear();
  }
}

function openAccountPanel() {
  accountPanel.open = true;
  accountPanel.scrollIntoView({ behavior: "smooth", block: "center" });
  accountEmail.focus({ preventScroll: true });
}

function setVideoUploadStatus(message, isError = false) {
  videoUploadStatus.textContent = message;
  videoUploadStatus.dataset.error = String(isError);
}

function getPosterContentType(file) {
  if (Object.prototype.hasOwnProperty.call(posterMimeTypes, file.type)) {
    return file.type;
  }
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  return null;
}

function clearPosterPreview() {
  if (posterPreview.src.startsWith("blob:")) {
    URL.revokeObjectURL(posterPreview.src);
  }
  posterPreview.removeAttribute("src");
  posterPreview.hidden = true;
}

function uploadPosterAsset(
  functionUrl,
  uploadSessionId,
  accessToken,
  posterFile,
  contentType,
) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const uploadUrl = new URL(functionUrl);
    uploadUrl.searchParams.set("upload_session_id", uploadSessionId);
    uploadUrl.searchParams.set("asset_type", "poster");
    request.open("POST", uploadUrl.toString());
    request.responseType = "json";
    request.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    request.setRequestHeader("apikey", configuredKey);
    request.setRequestHeader("Content-Type", contentType);
    request.upload.addEventListener("progress", (uploadEvent) => {
      if (!uploadEvent.lengthComputable) return;
      const percentage = Math.round(
        (uploadEvent.loaded / uploadEvent.total) * 100,
      );
      videoUploadProgress.value = percentage;
      setVideoUploadStatus(`Poster uploaden... ${percentage}%`);
    });
    request.addEventListener("load", () => {
      if (request.status < 200 || request.status >= 300) {
        reject(
          new Error(
            request.response?.error ||
              `Poster uploaden mislukt (HTTP ${request.status}).`,
          ),
        );
        return;
      }
      resolve(request.response);
    });
    request.addEventListener("error", () => {
      reject(new Error("Verbinding verbroken tijdens het uploaden van de poster."));
    });
    request.addEventListener("abort", () => {
      reject(new Error("Het uploaden van de poster is afgebroken."));
    });
    request.send(posterFile);
  });
}

function setVideoUploadBusy(isBusy) {
  submitAddVideoButton.disabled = isBusy;
  cancelAddVideoButton.disabled = isBusy;
  signOutButton.disabled = isBusy;
  newVideoTitle.disabled = isBusy;
  newVideoFile.disabled = isBusy;
  newVideoPoster.disabled = isBusy;
}

addVideoButton.addEventListener("click", () => {
  addVideoForm.reset();
  clearPosterPreview();
  videoUploadProgress.hidden = true;
  videoUploadProgress.value = 0;
  setVideoUploadStatus("");
  addVideoDialog.showModal();
  newVideoTitle.focus();
});

newVideoPoster.addEventListener("change", () => {
  clearPosterPreview();
  const file = newVideoPoster.files[0];
  if (!file) {
    setVideoUploadStatus("");
    return;
  }
  if (!getPosterContentType(file)) {
    setVideoUploadStatus("Kies een JPG-, PNG- of WebP-afbeelding.", true);
    return;
  }
  if (file.size === 0 || file.size > maxPosterSize) {
    setVideoUploadStatus("De poster moet groter zijn dan 0 en maximaal 5 MB.", true);
    return;
  }
  posterPreview.src = URL.createObjectURL(file);
  posterPreview.hidden = false;
  setVideoUploadStatus("");
});

addVideoDialog.addEventListener("close", clearPosterPreview);

cancelAddVideoButton.addEventListener("click", () => {
  if (!submitAddVideoButton.disabled) addVideoDialog.close();
});

addVideoDialog.addEventListener("cancel", (event) => {
  if (submitAddVideoButton.disabled) event.preventDefault();
});

addVideoForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const file = newVideoFile.files[0];
  const posterFile = newVideoPoster.files[0] || null;
  const title = newVideoTitle.value.trim();

  if (
    !currentUser ||
    currentUser.email?.trim().toLowerCase() !== videoUploadAllowedEmail
  ) {
    setVideoUploadStatus("Dit account heeft geen uploadtoegang.", true);
    return;
  }
  if (!title || title.length > 120) {
    setVideoUploadStatus("Vul een titel van maximaal 120 tekens in.", true);
    return;
  }
  if (!file) {
    setVideoUploadStatus("Kies eerst een MP4-bestand.", true);
    return;
  }
  if (!file.name.toLowerCase().endsWith(".mp4")) {
    setVideoUploadStatus("Kies een bestand met de extensie .mp4.", true);
    return;
  }
  if (file.size === 0 || file.size > maxVideoSize) {
    setVideoUploadStatus("Het bestand moet groter zijn dan 0 en maximaal 1 GB.", true);
    return;
  }
  if ((await file.slice(4, 8).text()) !== "ftyp") {
    setVideoUploadStatus("Het gekozen bestand is geen geldige MP4-video.", true);
    return;
  }
  const posterContentType = posterFile
    ? getPosterContentType(posterFile)
    : null;
  if (
    posterFile &&
    (!posterContentType ||
      posterFile.size === 0 ||
      posterFile.size > maxPosterSize)
  ) {
    setVideoUploadStatus(
      "Kies een JPG-, PNG- of WebP-poster van maximaal 5 MB.",
      true,
    );
    return;
  }
  if (!supabaseClient || !configuredUrl || !configuredKey) {
    setVideoUploadStatus("De Supabase-verbinding is niet ingesteld.", true);
    return;
  }

  const { data: sessionData, error: sessionError } =
    await supabaseClient.auth.getSession();
  if (sessionError || !sessionData.session?.access_token) {
    setVideoUploadStatus(
      `Je inlogsessie kon niet worden gecontroleerd: ${sessionError?.message || "log opnieuw in."}`,
      true,
    );
    return;
  }

  const functionUrl = `${configuredUrl.replace(/\/+$/, "")}/functions/v1/create-github-release`;
  const request = new XMLHttpRequest();
  setVideoUploadBusy(true);
  videoUploadProgress.hidden = false;
  videoUploadProgress.value = 0;
  setVideoUploadStatus("GitHub Release voorbereiden...");

  try {
    const { data: releaseData, error: releaseError } =
      await supabaseClient.functions.invoke("create-github-release", {
        body: { title },
      });
    if (releaseError || !releaseData?.upload_session_id) {
      throw new Error(
        releaseData?.error ||
          releaseError?.message ||
          "De GitHub Release-upload kon niet worden voorbereid.",
      );
    }

    if (posterFile && posterContentType) {
      setVideoUploadStatus("Poster uploaden...");
      await uploadPosterAsset(
        functionUrl,
        releaseData.upload_session_id,
        sessionData.session.access_token,
        posterFile,
        posterContentType,
      );
    }

    const uploadUrl = new URL(functionUrl);
    uploadUrl.searchParams.set(
      "upload_session_id",
      releaseData.upload_session_id,
    );
    const result = await new Promise((resolve, reject) => {
      request.open("POST", uploadUrl.toString());
      request.responseType = "json";
      request.setRequestHeader(
        "Authorization",
        `Bearer ${sessionData.session.access_token}`,
      );
      request.setRequestHeader("apikey", configuredKey);
      request.setRequestHeader("Content-Type", "video/mp4");
      request.upload.addEventListener("progress", (uploadEvent) => {
        if (!uploadEvent.lengthComputable) return;
        const percentage = Math.round(
          (uploadEvent.loaded / uploadEvent.total) * 100,
        );
        videoUploadProgress.value = percentage;
        setVideoUploadStatus(
          `Uploaden naar GitHub Releases... ${percentage}%`,
        );
      });
      request.addEventListener("load", () => {
        if (request.status < 200 || request.status >= 300) {
          reject(
            new Error(
              request.response?.error ||
                `Upload mislukt (HTTP ${request.status}).`,
            ),
          );
          return;
        }
        resolve(request.response);
      });
      request.addEventListener("error", () => {
        reject(new Error("Verbinding verbroken tijdens het uploaden."));
      });
      request.addEventListener("abort", () => {
        reject(new Error("De upload is afgebroken."));
      });
      request.send(file);
    });

    if (!result?.video) {
      throw new Error(
        "De upload is voltooid, maar de server heeft de video niet in Supabase geregistreerd.",
      );
    }
    renderUploadedVideo(result.video);
    addVideoForm.reset();
    addVideoDialog.close();
    setAccountStatus("Video toegevoegd aan je aanbod.");
  } catch (error) {
    setVideoUploadStatus(
      error.message || "De video kon niet worden toegevoegd.",
      true,
    );
  } finally {
    setVideoUploadBusy(false);
  }
});

async function createRecoveryCode() {
  if (!supabaseClient || !currentUser) {
    setAccountStatus("Log in om een herstelcode te maken.", true);
    return;
  }

  newRecoveryCodeButton.disabled = true;
  recoveryCodeResult.hidden = true;
  setAccountStatus("Herstelcode wordt gemaakt...");
  try {
    const { data, error } = await supabaseClient.functions.invoke(
      "create-recovery-code",
    );
    if (error || !data?.code) {
      setAccountStatus(
        `Herstelcode maken mislukt: ${error?.message || "onverwacht antwoord van de server."}`,
        true,
      );
      return;
    }

    recoveryCode.textContent = data.code;
    recoveryCodeResult.hidden = false;
    setAccountStatus(
      "Bewaar de herstelcode nu. Om een nieuwe te maken, wordt deze code ongeldig.",
    );
  } catch (error) {
    setAccountStatus(`Herstelcode maken mislukt: ${error.message}`, true);
  } finally {
    newRecoveryCodeButton.disabled = false;
  }
}

function renderUploadedVideo(record) {
  const item = {
    id: record.id,
    title: record.title,
    type: record.type,
    video_url: record.video_url,
    poster_url: record.poster_url,
    author_name: record.author_name,
    user_id: record.user_id,
  };
  if (
    !currentUser ||
    renderedUploadedVideoIds.has(item.id) ||
    !item.id ||
    !item.title ||
    !item.video_url ||
    item.type !== "video"
  ) {
    return;
  }
  renderedUploadedVideoIds.add(item.id);

  const card = document.createElement("article");
  card.dataset.title = item.title;
  const title = document.createElement("h2");
  title.textContent = item.title;
  card.className = "video-card uploaded-video-card";
  card.id = `video-${item.id}`;
  card.append(
    title,
    createVideoPlayer(item, getVideoPlaybackUrl(item.video_url)),
  );
  videosList.append(card);
  videoCards.push({ video: item, card });
  filterVideos();
}

function getVideoPlaybackUrl(videoUrl) {
  const match =
    /^https:\/\/github\.com\/henkje23\/(?:video-s|viddo)\/releases\/download\/([a-z0-9-]{1,70})\/\1\.mp4$/i.exec(
      videoUrl,
    );
  if (!configuredUrl || !match) return videoUrl;

  const streamUrl = new URL(
    `${configuredUrl.replace(/\/+$/, "")}/functions/v1/create-github-release`,
  );
  streamUrl.searchParams.set("stream", match[1].toLowerCase());
  return streamUrl.toString();
}

async function loadUploadedVideos() {
  if (!supabaseClient || !currentUser) return;
  const { data, error } = await supabaseClient
    .from("videos")
    .select("id, title, video_url, poster_url, type, author_name, user_id")
    .order("created_at", { ascending: true });
  if (error) {
    setAccountStatus(`Video's laden mislukt: ${error.message}`, true);
    return;
  }
  for (const record of data) renderUploadedVideo(record);
}

async function loadAuthSession() {
  if (!supabaseClient) {
    accountPanel.open = true;
    setAccountStatus(
      configuredUrl && configuredKey
        ? "De Supabase-client kon niet worden geladen. Controleer je internetverbinding en laad de pagina opnieuw."
        : "Supabase is nog niet ingesteld. Vul de project-URL en publishable/anon key in supabase-config.js in.",
      true,
    );
    return;
  }

  const { data, error } = await supabaseClient.auth.getSession();
  if (error) {
    setAccountStatus(
      `Inloggen controleren mislukt: ${error.message}`,
      true,
    );
    return;
  }
  renderAccount(data.session?.user ?? null);
  if (!currentUser) return;
  await loadUploadedVideos();
}

async function authenticate(action) {
  if (!supabaseClient) {
    setAccountStatus(
      "Supabase is nog niet ingesteld. Vul eerst supabase-config.js in.",
      true,
    );
    return;
  }

  const email = accountEmail.value.trim();
  const password = accountPassword.value;
  if (!email || !password) {
    setAccountStatus("Vul je e-mailadres en wachtwoord in.", true);
    return;
  }

  setAccountStatus("Even geduld...");
  let result;
  try {
    result =
      action === "sign-in"
        ? await supabaseClient.auth.signInWithPassword({
            email,
            password,
          })
        : await supabaseClient.auth.signUp({
            email,
            password,
            options: {
              data: {
                display_name: (
                  accountName.value.trim() || email.split("@")[0]
                )
                  .slice(0, 40)
                  .trim(),
              },
            },
          });
  } catch (error) {
    setAccountStatus(`Inloggen mislukt: ${error.message}`, true);
    return;
  }
  if (result.error) {
    setAccountStatus(`Inloggen mislukt: ${result.error.message}`, true);
    return;
  }

  if (action === "sign-up" && !result.data.session) {
    setAccountStatus(
      "Account aangemaakt. Bevestig je e-mailadres via de mail.",
    );
    return;
  }

  renderAccount(result.data.user);
  accountPanel.open = false;
  accountPassword.value = "";
  await loadUploadedVideos();
  if (action === "sign-up") {
    accountPanel.open = true;
    await createRecoveryCode();
  }
}

signInButton.addEventListener("click", () => authenticate("sign-in"));
signUpButton.addEventListener("click", () => authenticate("sign-up"));
newRecoveryCodeButton.addEventListener("click", createRecoveryCode);
document
  .querySelector("#copy-recovery-code")
  .addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(recoveryCode.textContent);
      setAccountStatus("Herstelcode gekopieerd. Bewaar hem veilig.");
    } catch {
      setAccountStatus(
        "Kopiëren lukte niet. Selecteer de code en kopieer hem handmatig.",
        true,
      );
    }
  });

recoveryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabaseClient) {
    setAccountStatus(
      "Supabase is nog niet bereikbaar. Probeer het later opnieuw.",
      true,
    );
    return;
  }

  const email = document.querySelector("#recovery-email").value.trim();
  const code = document.querySelector("#recovery-token").value.trim();
  const password = document.querySelector("#recovery-new-password").value;
  if (password.length < 8) {
    setAccountStatus(
      "Je nieuwe wachtwoord moet minimaal 8 tekens hebben.",
      true,
    );
    return;
  }

  const submitButton = document.querySelector("#reset-password-button");
  submitButton.disabled = true;
  setAccountStatus("Wachtwoord wordt hersteld...");
  try {
    const { data, error } = await supabaseClient.functions.invoke(
      "reset-password",
      { body: { email, code, newPassword: password } },
    );
    if (data?.error) {
      setAccountStatus(
        `Wachtwoord herstellen mislukt: ${data.error}`,
        true,
      );
    } else if (error) {
      setAccountStatus(
        `Wachtwoord herstellen mislukt: ${error.message}`,
        true,
      );
    } else {
      recoveryForm.reset();
      recoveryCodeResult.hidden = true;
      setAccountStatus(
        "Wachtwoord gewijzigd. Je kunt nu inloggen met je nieuwe wachtwoord.",
      );
    }
  } catch (error) {
    setAccountStatus(
      `Wachtwoord herstellen mislukt: ${error.message}`,
      true,
    );
  } finally {
    submitButton.disabled = false;
  }
});

signOutButton.addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    setAccountStatus(`Uitloggen mislukt: ${error.message}`, true);
    return;
  }
  renderAccount(null);
  setAccountStatus("Je bent uitgelogd.");
});

if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    renderAccount(session?.user ?? null);
    window.setTimeout(() => {
      if (session?.user) {
        loadUploadedVideos();
      }
    }, 0);
  });
}

loadAuthSession();

searchInput.addEventListener("input", filterVideos);
clearSearchButton.addEventListener("click", () => {
  searchInput.value = "";
  filterVideos();
  searchInput.focus();
});
document
  .querySelector("#video-search")
  .addEventListener("submit", (event) => {
    event.preventDefault();
    searchInput.focus();
  });

heroActionButton.addEventListener("click", () => {
  if (currentUser) {
    videosPage.scrollIntoView({ behavior: "smooth" });
    return;
  }
  openAccountPanel();
});
gateLoginButton.addEventListener("click", openAccountPanel);
catalogNavLink.addEventListener("click", (event) => {
  if (!currentUser) {
    event.preventDefault();
    openAccountPanel();
  }
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPromptEvent = event;
  installAppButton.hidden = false;
});
installAppButton.addEventListener("click", async () => {
  if (!installPromptEvent) return;
  await installPromptEvent.prompt();
  await installPromptEvent.userChoice;
  installPromptEvent = null;
  installAppButton.hidden = true;
});
window.addEventListener("appinstalled", () => {
  installPromptEvent = null;
  installAppButton.hidden = true;
});
if (
  "serviceWorker" in navigator &&
  (location.protocol === "https:" || location.hostname === "localhost")
) {
  navigator.serviceWorker.register("./sw.js").catch((error) => {
    console.error(
      "Webapp offline-ondersteuning registreren mislukt.",
      error,
    );
  });
}
