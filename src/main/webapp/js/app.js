/**
 * Application Main Controller
 * Binds UI components with Procedural AnimationEngine, AudioEngine, VideoRecorder, and Storyteller.
 */
document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('renderCanvas');
  const engine = new AnimationEngine(canvas);

  let currentActiveScene = null;

  // Audio Engine with callbacks for mouth sync & karaoke
  const audio = new AudioEngine(
    (volume) => engine.setSpeechVolume(volume),
    (wordIdx) => {
      const activeText = currentActiveScene ? currentActiveScene.text : "";
      engine.setSubtitleText(activeText, wordIdx);
    }
  );

  // Video Recorder
  const recorder = new VideoRecorder(canvas, audio);

  // State: Scenes Playlist
  let initialAnalysis = Storyteller.analyzePrompt("Một chiếc siêu xe thể thao màu đỏ chạy trên cao tốc");
  let scenes = initialAnalysis.scenes;
  let currentSceneIndex = 0;
  let isPlayingSequence = false;
  let isMultiSceneMode = false;

  // Elements
  const promptInput = document.getElementById('promptInput');
  const btnGeneratePrompt = document.getElementById('btnGeneratePrompt');
  const promptChips = document.getElementById('promptChips');
  const aiSummaryBadge = document.getElementById('aiSummaryBadge');
  const geminiApiKeyInput = document.getElementById('geminiApiKeyInput');
  const btnToggleCustomKey = document.getElementById('btnToggleCustomKey');
  const customKeyContainer = document.getElementById('customKeyContainer');

  if (btnToggleCustomKey && customKeyContainer) {
    btnToggleCustomKey.addEventListener('click', () => {
      const isHidden = customKeyContainer.style.display === 'none';
      customKeyContainer.style.display = isHidden ? 'block' : 'none';
      btnToggleCustomKey.textContent = isHidden ? 'Thu gọn key riêng ▴' : 'Tùy chọn key riêng ▾';
    });
  }

  // Load saved Gemini Key from localStorage (if user provided one previously)
  if (geminiApiKeyInput) {
    const savedKey = localStorage.getItem('gemini_api_key');
    if (savedKey) {
      geminiApiKeyInput.value = savedKey;
      if (customKeyContainer) customKeyContainer.style.display = 'block';
      if (btnToggleCustomKey) btnToggleCustomKey.textContent = 'Thu gọn key riêng ▴';
    }
    geminiApiKeyInput.addEventListener('input', (e) => {
      localStorage.setItem('gemini_api_key', e.target.value.trim());
    });
  }

  const scenesTimeline = document.getElementById('scenesTimeline');
  const sceneCount = document.getElementById('sceneCount');
  const totalDurationBadge = document.getElementById('totalDurationBadge');
  const btnAddScene = document.getElementById('btnAddScene');

  // Elements cho Chế độ 3: Phim Nhiều Cảnh Stickman
  const tabMultiSceneMode = document.getElementById('tabMultiSceneMode');
  const promptCard2d = document.getElementById('promptCard2d');
  const multiSceneGeneratorCard = document.getElementById('multiSceneGeneratorCard');
  const multiTopicInput = document.getElementById('multiTopicInput');
  const btnSampleTopicMom = document.getElementById('btnSampleTopicMom');
  const multiGeminiKeyInput = document.getElementById('multiGeminiKeyInput');
  const btnGenerateMultiScene = document.getElementById('btnGenerateMultiScene');
  const multiStepProgressBox = document.getElementById('multiStepProgressBox');
  const multiProgressBar = document.getElementById('multiProgressBar');
  const multiStatusMsg = document.getElementById('multiStatusMsg');
  const multiErrorBox = document.getElementById('multiErrorBox');
  const multiErrorText = document.getElementById('multiErrorText');
  const btnRetryMultiStep = document.getElementById('btnRetryMultiStep');
  const btnErrorBoxPlaceholder = null;
  const btnMultiExportVideo = document.getElementById('btnMultiExportVideo');
  const btnMultiDownloadVideo = document.getElementById('btnMultiDownloadVideo');
  const btnDownloadRecordedVideo = document.getElementById('btnDownloadRecordedVideo');
  const multiStepBadges = [
    document.getElementById('multiStepBadge1'),
    document.getElementById('multiStepBadge2'),
    document.getElementById('multiStepBadge3')
  ];

  // Đồng bộ Gemini API Key giữa ô chế độ 1 và chế độ 3
  if (multiGeminiKeyInput) {
    const savedKey = localStorage.getItem('gemini_api_key');
    if (savedKey) multiGeminiKeyInput.value = savedKey;
    multiGeminiKeyInput.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      localStorage.setItem('gemini_api_key', val);
      if (geminiApiKeyInput) geminiApiKeyInput.value = val;
    });
  }
  if (geminiApiKeyInput && multiGeminiKeyInput) {
    geminiApiKeyInput.addEventListener('input', (e) => {
      multiGeminiKeyInput.value = e.target.value.trim();
    });
  }

  const subtitleStyleSelect = document.getElementById('subtitleStyleSelect');
  const subtitleFontSizeRange = document.getElementById('subtitleFontSizeRange');
  const subtitleFontSizeVal = document.getElementById('subtitleFontSizeVal');
  const subtitlePositionSelect = document.getElementById('subtitlePositionSelect');

  const voiceSelect = document.getElementById('voiceSelect');
  const speedRange = document.getElementById('speedRange');
  const speedVal = document.getElementById('speedVal');
  const bgmVolumeRange = document.getElementById('bgmVolumeRange');
  const bgmVolumeVal = document.getElementById('bgmVolumeVal');
  const bgmFileInput = document.getElementById('bgmFileInput');

  // Optional legacy inputs (if present)
  const charPresetSelect = document.getElementById('charPresetSelect');
  const bgPresetSelect = document.getElementById('bgPresetSelect');
  const avatarFileInput = document.getElementById('avatarFileInput');
  const bgImageFileInput = document.getElementById('bgImageFileInput');
  const shirtColorPicker = document.getElementById('shirtColorPicker');
  const hairColorPicker = document.getElementById('hairColorPicker');
  const headColorPicker = document.getElementById('headColorPicker');

  // Buttons
  const btnPlayPreview = document.getElementById('btnPlayPreview');
  const btnStop = document.getElementById('btnStop');
  const btnExport = document.getElementById('btnExport');
  const statusDot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  const recordOverlay = document.getElementById('recordOverlay');
  const recordTime = document.getElementById('recordTime');

  // Canvas 2D Generation Loading Overlay & Progress Bar Elements
  const canvasLoadingOverlay = document.getElementById('canvasLoadingOverlay');
  const canvasLoadingTitle = document.getElementById('canvasLoadingTitle');
  const canvasPromptSnippet = document.getElementById('canvasPromptSnippet');
  const canvasLoadingStatus = document.getElementById('canvasLoadingStatus');
  const canvasProgressBar = document.getElementById('canvasProgressBar');
  const canvasProgressPercent = document.getElementById('canvasProgressPercent');
  const canvasProgressTimer = document.getElementById('canvasProgressTimer');

  // Sidebar Inline Progress Elements
  const sidebarProgressContainer = document.getElementById('sidebarProgressContainer');
  const sidebarStatusText = document.getElementById('sidebarStatusText');
  const sidebarPercentText = document.getElementById('sidebarPercentText');
  const sidebarProgressBar = document.getElementById('sidebarProgressBar');

  // Initialize
  initPromptSuggestions();
  populateVoices();
  engine.start();

  // Apply initial analysis
  applyAnalysisResult(initialAnalysis);

  // 1. Prompt Suggestions & Generator
  function initPromptSuggestions() {
    if (promptChips) {
      promptChips.innerHTML = '';
      const suggestions = [
        { label: "🐕 2 con chó tranh khúc xương", prompt: "Hai con chó tranh nhau mẫu xương sủa gâu gâu" },
        { label: "🎣 2 người áo cam câu cá to", prompt: "2 người đàn ông mặc áo cam câu cá họ câu được con cá to" },
        { label: "🚗 Siêu xe cao tốc", prompt: "Một chiếc siêu xe thể thao màu đỏ gầm rú chạy trên cao tốc trong đêm" },
        { label: "⛵ Thuyền buồm lướt sóng", prompt: "Một con thuyền buồm giương buồm trắng lướt trên sóng biển hoàng hôn" },
        { label: "🚀 Phi thuyền không gian", prompt: "Một phi thuyền không gian bay qua các vì sao dải ngân hà" },
        { label: "🏃 Chạy trốn deadline", prompt: "Chạy trốn deadline vào sáng chủ nhật" }
      ];

      suggestions.forEach(item => {
        const chip = document.createElement('button');
        chip.className = 'chip-btn';
        chip.textContent = item.label;
        chip.addEventListener('click', () => {
          if (promptInput) promptInput.value = item.prompt;
          generateScenesFromInput();
        });
        promptChips.appendChild(chip);
      });
    }

    if (btnGeneratePrompt) {
      btnGeneratePrompt.addEventListener('click', generateScenesFromInput);
    }
    if (promptInput) {
      promptInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') generateScenesFromInput();
      });
    }
  }

  async function generateScenesFromInput() {
    let text = promptInput ? promptInput.value.trim() : "";
    if (!text) {
      text = "Hai con chó tranh nhau mẫu xương sủa gâu gâu";
      if (promptInput) promptInput.value = text;
    }

    const geminiKey = geminiApiKeyInput ? geminiApiKeyInput.value.trim() : "";

    // Show loading overlay on canvas
    if (canvasLoadingOverlay) {
      canvasLoadingOverlay.classList.add('visible');
      if (canvasLoadingTitle) canvasLoadingTitle.textContent = "AI Đang Thiết Kế & Tạo Video...";
      if (canvasPromptSnippet) {
        canvasPromptSnippet.style.display = 'block';
        const cleanSnippet = text.length > 100 ? text.substring(0, 100) + '...' : text;
        canvasPromptSnippet.textContent = `📝 Kịch bản: "${cleanSnippet}"`;
      }
      if (canvasProgressBar) canvasProgressBar.style.width = '5%';
      if (canvasProgressPercent) canvasProgressPercent.textContent = '5%';
      if (canvasLoadingStatus) canvasLoadingStatus.textContent = 'Đang phân tích kịch bản & hình dung bối cảnh...';
      if (canvasProgressTimer) canvasProgressTimer.textContent = '0s trôi qua';
    }

    // Show sidebar progress under button
    if (sidebarProgressContainer) {
      sidebarProgressContainer.style.display = 'block';
      if (sidebarStatusText) sidebarStatusText.textContent = '⚡ Đang phân tích kịch bản...';
      if (sidebarPercentText) sidebarPercentText.textContent = '5%';
      if (sidebarProgressBar) sidebarProgressBar.style.width = '5%';
    }

    if (btnGeneratePrompt) {
      btnGeneratePrompt.textContent = "⏳ AI đang vẽ và tạo chuyển động...";
      btnGeneratePrompt.disabled = true;
    }

    // Smooth Progress Simulation: 5% -> 98% while AI is working
    let currentPercent = 5;
    let startTime = Date.now();
    const progressInterval = setInterval(() => {
      const elapsedSec = Math.floor((Date.now() - startTime) / 1000);
      if (canvasProgressTimer) canvasProgressTimer.textContent = `${elapsedSec}s trôi qua`;

      if (currentPercent < 88) {
        currentPercent += (currentPercent < 35 ? 4 : currentPercent < 70 ? 2 : 1);
      } else if (currentPercent < 98) {
        // Tăng chậm dần từ 88% -> 98% để người dùng luôn thấy thanh load nhúc nhích không bao giờ bị đơ
        currentPercent += 0.4;
      }
      const roundedPercent = Math.min(98, Math.round(currentPercent));

      if (canvasProgressBar) canvasProgressBar.style.width = `${roundedPercent}%`;
      if (canvasProgressPercent) canvasProgressPercent.textContent = `${roundedPercent}%`;
      if (sidebarProgressBar) sidebarProgressBar.style.width = `${roundedPercent}%`;
      if (sidebarPercentText) sidebarPercentText.textContent = `${roundedPercent}%`;

      let statusMsg = '';
      if (roundedPercent < 25) {
        statusMsg = '🧠 Đang phân tích kịch bản & tạo hình nhân vật...';
      } else if (roundedPercent < 60) {
        statusMsg = '🎨 Đang viết mã vẽ chi tiết Canvas 2D & phối màu...';
      } else if (roundedPercent < 85) {
        statusMsg = '⚡ Đang lập trình diễn hoạt chuyển động vật lý...';
      } else {
        statusMsg = '🎬 AI đang hoàn thiện những khung hình cuối cùng...';
      }

      if (canvasLoadingStatus) canvasLoadingStatus.textContent = statusMsg;
      if (sidebarStatusText) sidebarStatusText.textContent = statusMsg;
    }, 400);

    try {
      const customSynthesis = await GeminiSynthesizer.synthesize(text, geminiKey, (msg) => {
        if (canvasLoadingStatus) canvasLoadingStatus.textContent = msg;
        if (sidebarStatusText) sidebarStatusText.textContent = msg;
        if (aiSummaryBadge) {
          aiSummaryBadge.style.display = 'block';
          aiSummaryBadge.textContent = msg;
        }
      });

      clearInterval(progressInterval);

      // Hit 100%
      if (canvasProgressBar) canvasProgressBar.style.width = '100%';
      if (canvasProgressPercent) canvasProgressPercent.textContent = '100%';
      if (sidebarProgressBar) sidebarProgressBar.style.width = '100%';
      if (sidebarPercentText) sidebarPercentText.textContent = '100%';
      if (canvasLoadingStatus) canvasLoadingStatus.textContent = '✨ Hoàn tất! Đang mở video cho bạn xem...';
      if (sidebarStatusText) sidebarStatusText.textContent = '✨ Hoàn tất 100%!';

      // Brief delay so user sees 100% complete
      await new Promise(r => setTimeout(r, 600));

      if (customSynthesis && customSynthesis.code) {
        try {
          const fn = GeminiSynthesizer.parseCodeToFunction(customSynthesis.code);
          engine.setCustomDrawFunction(fn);
        } catch (e) {
          console.error("Function compilation error:", e);
          throw new Error("Lỗi thực thi mã vẽ từ AI: " + e.message);
        }

        scenes = [
          { text: customSynthesis.script, action: "walk", speed: 1.0 }
        ];

        renderTimeline();
        loadSceneToPreview(0);

        if (aiSummaryBadge) {
          aiSummaryBadge.style.display = 'block';
          aiSummaryBadge.textContent = `✨ AI đã tạo xong video cho kịch bản của bạn!`;
        }

        // Hide overlay so user can watch the video!
        if (canvasLoadingOverlay) {
          canvasLoadingOverlay.classList.remove('visible');
        }

        // Auto-play the video immediately with voiceover and BGM
        stopSequence();
        audio.ensureContext();
        audio.playBgm();
        audio.speak(customSynthesis.script, () => {
          audio.stopBgm();
        });

        if (sidebarProgressContainer) sidebarProgressContainer.style.display = 'none';
        if (btnGeneratePrompt) {
          btnGeneratePrompt.textContent = "✨ Tạo & Chạy Video Bằng AI";
          btnGeneratePrompt.disabled = false;
        }
        return;
      }
    } catch (err) {
      clearInterval(progressInterval);
      if (canvasLoadingOverlay) canvasLoadingOverlay.classList.remove('visible');
      if (sidebarProgressContainer) sidebarProgressContainer.style.display = 'none';
      console.error("Generation error:", err);
      alert("Lỗi tạo video từ AI: " + err.message);
      if (aiSummaryBadge) {
        aiSummaryBadge.style.display = 'block';
        aiSummaryBadge.textContent = "Lỗi: " + err.message;
      }
    }

    if (canvasLoadingOverlay) canvasLoadingOverlay.classList.remove('visible');
    if (sidebarProgressContainer) sidebarProgressContainer.style.display = 'none';
    if (btnGeneratePrompt) {
      btnGeneratePrompt.textContent = "✨ Tạo & Chạy Video Bằng AI";
      btnGeneratePrompt.disabled = false;
    }
  }

  function applyAnalysisResult(analysis) {
    scenes = analysis.scenes;
    engine.setActor(analysis.actor, analysis.actorColor);
    engine.setEnvironment(analysis.env, analysis.weather);

    renderTimeline();
    loadSceneToPreview(0);

    // Show summary badge
    if (aiSummaryBadge) {
      aiSummaryBadge.style.display = "block";
      aiSummaryBadge.textContent = analysis.summary;
    }
  }

  /** Lưu lại danh sách cảnh Stickman hiện tại vào localStorage nếu đang ở chế độ Phim nhiều cảnh */
  function persistMultiSceneEdits() {
    if (!isMultiSceneMode || !window.MultiSceneGenerator) return;
    const state = MultiSceneGenerator.loadState() || {
      topic: multiTopicInput ? multiTopicInput.value.trim() : '',
      outline: [],
      narratives: [],
      scenesBySection: [],
      scenes: []
    };
    state.scenes = scenes;
    MultiSceneGenerator.saveState(state);
  }

  /** Cập nhật tổng thời lượng ước tính trên tiêu đề Phân Cảnh Video */
  function updateTotalDurationBadge() {
    if (!totalDurationBadge) return;
    if (!isMultiSceneMode || scenes.length === 0) {
      totalDurationBadge.textContent = '';
      return;
    }
    const totalSec = scenes.reduce((sum, s) => sum + (parseInt(s.durationSec, 10) || 4), 0);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    totalDurationBadge.textContent = ` • ~${mins}p ${secs}s`;
  }

  // 2. Multi-Scene Timeline UI
  function renderTimeline() {
    scenesTimeline.innerHTML = '';
    sceneCount.textContent = scenes.length;
    updateTotalDurationBadge();

    const actorLabels = {
      car: "🚗 Siêu xe",
      boat: "⛵ Thuyền buồm",
      spaceship: "🚀 Phi thuyền",
      pet: "🐶 Thú cưng",
      human: "🚶 Người"
    };

    const envLabels = {
      highway: "🛣️ Cao tốc",
      ocean: "🌊 Sóng biển",
      space: "🌌 Vũ trụ",
      nature: "🌲 Rừng cỏ",
      snow: "❄️ Tuyết trắng"
    };

    const actionOptions = ['idle', 'walk', 'talk', 'point', 'surprised', 'sad', 'think', 'run'];
    const layoutOptions = ['character_center', 'character_left_text_right', 'big_number', 'compare_two', 'text_only'];
    const bgOptions = ['plain_color', 'room', 'street', 'office', 'outdoor', 'night', 'school', 'kitchen', 'hospital', 'market'];
    const roleOptions = ['main', 'mom', 'child', 'two_people'];
    const propOptions = ['none', 'money', 'receipt', 'rice_bowl', 'book', 'phone', 'clock', 'heart', 'gift'];

    scenes.forEach((scene, idx) => {
      const card = document.createElement('div');
      card.className = `scene-card ${idx === currentSceneIndex ? 'active-scene' : ''}`;
      card.dataset.index = idx;

      const isStickman = scene.layout !== undefined || scene.narration !== undefined;

      if (isStickman) {
        const narrationText = scene.narration !== undefined ? scene.narration : (scene.text || '');
        const durationVal = parseInt(scene.durationSec, 10) || 5;
        const actionOptsHtml = actionOptions.map(a => `<option value="${a}" ${scene.action === a ? 'selected' : ''}>${a}</option>`).join('');
        const layoutOptsHtml = layoutOptions.map(l => `<option value="${l}" ${scene.layout === l ? 'selected' : ''}>${l}</option>`).join('');
        const bgOptsHtml = bgOptions.map(b => `<option value="${b}" ${scene.background === b ? 'selected' : ''}>${b}</option>`).join('');
        const roleOptsHtml = roleOptions.map(r => `<option value="${r}" ${(scene.role || 'main') === r ? 'selected' : ''}>${r}</option>`).join('');
        const propOptsHtml = propOptions.map(p => `<option value="${p}" ${(scene.prop || 'none') === p ? 'selected' : ''}>${p}</option>`).join('');

        card.innerHTML = `
          <div class="scene-card-top">
            <span class="scene-tag">Cảnh ${idx + 1}${scene.section ? ` • ${scene.section}` : ''}</span>
            <div class="scene-meta">
              <span class="scene-badge">⏱ ${durationVal}s</span>
            </div>
          </div>
          <textarea class="scene-textarea" data-index="${idx}" rows="2">${narrationText}</textarea>
          <div class="stickman-scene-fields">
            <div>
              <label>Hành động (action)</label>
              <select class="scene-action-select" data-index="${idx}">${actionOptsHtml}</select>
            </div>
            <div>
              <label>Bố cục (layout)</label>
              <select class="scene-layout-select" data-index="${idx}">${layoutOptsHtml}</select>
            </div>
            <div>
              <label>Bối cảnh (background)</label>
              <select class="scene-bg-select" data-index="${idx}">${bgOptsHtml}</select>
            </div>
            <div>
              <label>Nhân vật / Đạo cụ</label>
              <div style="display:flex; gap:4px;">
                <select class="scene-role-select" data-index="${idx}" title="Vai nhân vật">${roleOptsHtml}</select>
                <select class="scene-prop-select" data-index="${idx}" title="Đạo cụ">${propOptsHtml}</select>
              </div>
            </div>
            <div>
              <label>Chữ/số trên màn hình</label>
              <input type="text" class="scene-onscreen-input" data-index="${idx}" value="${(scene.onScreenText || '').replace(/"/g, '&quot;')}" placeholder="Để trống nếu không có">
            </div>
            <div>
              <label>Thời lượng (giây)</label>
              <input type="number" min="2" max="60" class="scene-duration-input" data-index="${idx}" value="${durationVal}">
            </div>
          </div>
          <div class="scene-controls" style="margin-top:8px;">
            <button class="btn-icon-tiny btn-play-single" data-index="${idx}" title="Xem thử cảnh này">▶ Xem thử</button>
            ${idx > 0 ? `<button class="btn-icon-tiny btn-move-up" data-index="${idx}" title="Đưa lên trên">▲</button>` : ''}
            ${idx < scenes.length - 1 ? `<button class="btn-icon-tiny btn-move-down" data-index="${idx}" title="Đưa xuống dưới">▼</button>` : ''}
            ${scenes.length > 1 ? `<button class="btn-icon-tiny btn-del-scene" data-index="${idx}" title="Xóa cảnh này">🗑 Xóa</button>` : ''}
          </div>
        `;
      } else {
        card.innerHTML = `
          <div class="scene-card-top">
            <span class="scene-tag">Cảnh ${idx + 1}</span>
            <div class="scene-meta">
              <span class="scene-badge">${actorLabels[scene.actor || 'human']}</span>
              <span class="scene-badge">${envLabels[scene.env || 'highway']}</span>
            </div>
          </div>
          <textarea class="scene-textarea" data-index="${idx}">${scene.text}</textarea>
          <div class="scene-controls">
            <button class="btn-icon-tiny btn-play-single" data-index="${idx}" title="Xem thử cảnh này">▶ Xem thử</button>
            ${scenes.length > 1 ? `<button class="btn-icon-tiny btn-del-scene" data-index="${idx}" title="Xóa cảnh này">🗑 Xóa</button>` : ''}
          </div>
        `;
      }

      card.addEventListener('click', (e) => {
        if (!['TEXTAREA', 'SELECT', 'BUTTON', 'INPUT'].includes(e.target.tagName)) {
          loadSceneToPreview(idx);
        }
      });

      scenesTimeline.appendChild(card);
    });

    bindTimelineEvents();
  }

  function bindTimelineEvents() {
    document.querySelectorAll('.scene-textarea').forEach(ta => {
      ta.addEventListener('input', (e) => {
        const idx = parseInt(e.target.dataset.index);
        const val = e.target.value;
        scenes[idx].text = val;
        if (scenes[idx].narration !== undefined) {
          scenes[idx].narration = val;
          if (window.MultiSceneGenerator) {
            scenes[idx].durationSec = MultiSceneGenerator.estimateDurationSec(val);
            const durInput = document.querySelector(`.scene-duration-input[data-index="${idx}"]`);
            if (durInput) durInput.value = scenes[idx].durationSec;
            updateTotalDurationBadge();
          }
          persistMultiSceneEdits();
        }
        if (idx === currentSceneIndex) {
          engine.setSubtitleText(val, -1);
        }
      });
    });

    document.querySelectorAll('.scene-action-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const idx = parseInt(e.target.dataset.index);
        scenes[idx].action = e.target.value;
        persistMultiSceneEdits();
        if (idx === currentSceneIndex) engine.setStickmanScene(scenes[idx]);
      });
    });

    document.querySelectorAll('.scene-layout-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const idx = parseInt(e.target.dataset.index);
        scenes[idx].layout = e.target.value;
        persistMultiSceneEdits();
        if (idx === currentSceneIndex) engine.setStickmanScene(scenes[idx]);
      });
    });

    document.querySelectorAll('.scene-bg-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const idx = parseInt(e.target.dataset.index);
        scenes[idx].background = e.target.value;
        scenes[idx].bgColor = ''; // Dùng màu mặc định của bối cảnh mới chọn
        persistMultiSceneEdits();
        if (idx === currentSceneIndex) engine.setStickmanScene(scenes[idx]);
      });
    });

    document.querySelectorAll('.scene-role-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const idx = parseInt(e.target.dataset.index);
        scenes[idx].role = e.target.value;
        persistMultiSceneEdits();
        if (idx === currentSceneIndex) engine.setStickmanScene(scenes[idx]);
      });
    });

    document.querySelectorAll('.scene-prop-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const idx = parseInt(e.target.dataset.index);
        scenes[idx].prop = e.target.value;
        persistMultiSceneEdits();
        if (idx === currentSceneIndex) engine.setStickmanScene(scenes[idx]);
      });
    });

    document.querySelectorAll('.scene-onscreen-input').forEach(inp => {
      inp.addEventListener('input', (e) => {
        const idx = parseInt(e.target.dataset.index);
        scenes[idx].onScreenText = e.target.value;
        persistMultiSceneEdits();
        if (idx === currentSceneIndex) engine.setStickmanScene(scenes[idx]);
      });
    });

    document.querySelectorAll('.scene-duration-input').forEach(inp => {
      inp.addEventListener('input', (e) => {
        const idx = parseInt(e.target.dataset.index);
        scenes[idx].durationSec = Math.max(2, parseInt(e.target.value, 10) || 4);
        updateTotalDurationBadge();
        persistMultiSceneEdits();
      });
    });

    document.querySelectorAll('.btn-move-up').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(e.target.dataset.index);
        if (idx <= 0) return;
        [scenes[idx - 1], scenes[idx]] = [scenes[idx], scenes[idx - 1]];
        currentSceneIndex = idx - 1;
        persistMultiSceneEdits();
        renderTimeline();
        loadSceneToPreview(currentSceneIndex);
      });
    });

    document.querySelectorAll('.btn-move-down').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(e.target.dataset.index);
        if (idx >= scenes.length - 1) return;
        [scenes[idx + 1], scenes[idx]] = [scenes[idx], scenes[idx + 1]];
        currentSceneIndex = idx + 1;
        persistMultiSceneEdits();
        renderTimeline();
        loadSceneToPreview(currentSceneIndex);
      });
    });

    document.querySelectorAll('.btn-play-single').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(e.target.dataset.index);
        loadSceneToPreview(idx);
        audio.playBgm();
        const spokenText = scenes[idx].narration !== undefined ? scenes[idx].narration : scenes[idx].text;
        audio.speak(spokenText, () => {
          audio.stopBgm();
        });
      });
    });

    document.querySelectorAll('.btn-del-scene').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(e.target.dataset.index);
        scenes.splice(idx, 1);
        if (currentSceneIndex >= scenes.length) {
          currentSceneIndex = scenes.length - 1;
        }
        persistMultiSceneEdits();
        renderTimeline();
        loadSceneToPreview(currentSceneIndex);
      });
    });
  }

  btnAddScene.addEventListener('click', () => {
    if (isMultiSceneMode) {
      const sampleText = "Và đây là một chi tiết bất ngờ mà ít ai để ý tới.";
      scenes.push({
        id: scenes.length + 1,
        section: "Cảnh mới",
        narration: sampleText,
        text: sampleText,
        action: "talk",
        layout: "character_center",
        onScreenText: "",
        numbers: [],
        background: "plain_color",
        bgColor: "#f1f5f9",
        durationSec: window.MultiSceneGenerator ? MultiSceneGenerator.estimateDurationSec(sampleText) : 5
      });
      persistMultiSceneEdits();
    } else {
      scenes.push({
        text: "Và tiếp theo là một khoảnh khắc vô cùng kịch tính nữa...",
        actor: engine.actorType,
        actorColor: engine.actorColor,
        env: engine.environmentType,
        weather: engine.weather,
        action: "run",
        speed: 1.2
      });
    }
    renderTimeline();
    loadSceneToPreview(scenes.length - 1);
  });

  function loadSceneToPreview(idx) {
    if (idx < 0 || idx >= scenes.length) return;
    currentSceneIndex = idx;
    currentActiveScene = scenes[idx];

    document.querySelectorAll('.scene-card').forEach((c, i) => {
      c.classList.toggle('active-scene', i === idx);
    });

    engine.transitionToScene(currentActiveScene);
  }

  // 3. Multi-Scene Sequential Playback Engine
  function playSequence(onFinished) {
    isPlayingSequence = true;
    currentSceneIndex = 0;
    audio.ensureContext();
    audio.playBgm();

    statusDot.className = 'status-dot active';
    statusText.textContent = `Đang diễn hoạt: Cảnh 1/${scenes.length}`;

    function runNext() {
      if (!isPlayingSequence) return;

      if (currentSceneIndex >= scenes.length) {
        stopSequence();
        if (onFinished) onFinished();
        return;
      }

      loadSceneToPreview(currentSceneIndex);
      statusText.textContent = `Đang chiếu: Cảnh ${currentSceneIndex + 1}/${scenes.length}`;

      audio.speak(currentActiveScene.text, () => {
        if (!isPlayingSequence) return;
        currentSceneIndex++;
        setTimeout(runNext, 400);
      });
    }

    runNext();
  }

  function stopSequence() {
    isPlayingSequence = false;
    audio.stopSpeaking();
    audio.stopBgm();
    statusDot.className = 'status-dot';
    statusText.textContent = 'Sẵn sàng';
    btnPlayPreview.innerHTML = `<span>▶</span> Xem trước (Play)`;
    engine.setSpeechVolume(0);
    if (scenes.length > 0) {
      loadSceneToPreview(0);
    }
  }

  // Play Preview Button
  btnPlayPreview.addEventListener('click', () => {
    if (isPlayingSequence) {
      stopSequence();
      return;
    }

    btnPlayPreview.innerHTML = `<span>⏸</span> Tạm dừng`;
    playSequence(() => {
      btnPlayPreview.innerHTML = `<span>▶</span> Xem trước (Play)`;
    });
  });

  // Stop Button
  btnStop.addEventListener('click', () => {
    stopSequence();
    if (recorder.isRecording) {
      recorder.stopRecording();
    }
  });

  // Export Video Button
  btnExport.addEventListener('click', () => {
    if (recorder.isRecording) {
      recorder.stopRecording();
      return;
    }

    stopSequence();
    audio.ensureContext();

    // Start recorder
    recorder.startRecording();
    btnExport.innerHTML = `<span>⏹</span> Dừng & Xuất File`;
    btnExport.className = 'btn btn-record recording';
    recordOverlay.classList.add('visible');
    statusDot.className = 'status-dot rec';
    statusText.textContent = 'Đang quay video theo kịch bản...';

    // Play all scenes sequentially
    playSequence(() => {
      setTimeout(() => {
        if (recorder.isRecording) {
          recorder.stopRecording();
        }
      }, 1000);
    });
  });

  // Recorder callbacks
  recorder.onProgress = (sec) => {
    const mins = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    recordTime.textContent = `${mins}:${s}`;
  };

  recorder.onStatusChange = (status) => {
    if (status === 'idle') {
      btnExport.innerHTML = `<span>📹</span> Xuất Video Hoạt Họa`;
      btnExport.className = 'btn btn-record';
      if (btnMultiExportVideo) {
        btnMultiExportVideo.innerHTML = `📹 Quay & Xuất Video (.webm)`;
        btnMultiExportVideo.className = 'btn btn-record';
      }
      recordOverlay.classList.remove('visible');
      stopSequence();
    } else if (status === 'recording') {
      if (btnDownloadRecordedVideo) btnDownloadRecordedVideo.style.display = 'none';
      if (btnMultiDownloadVideo) btnMultiDownloadVideo.style.display = 'none';
      if (btnMultiExportVideo) {
        btnMultiExportVideo.innerHTML = `⏹ Dừng & Xuất File`;
        btnMultiExportVideo.className = 'btn btn-record recording';
      }
    } else if (status === 'processing') {
      statusText.textContent = 'Đang đóng gói file video tải về...';
    }
  };

  recorder.onVideoReady = ({ url, filename, sizeMB }) => {
    if (btnDownloadRecordedVideo) {
      btnDownloadRecordedVideo.href = url;
      btnDownloadRecordedVideo.download = filename;
      btnDownloadRecordedVideo.innerHTML = `<span>⬇️</span> Tải Video (${sizeMB} MB)`;
      btnDownloadRecordedVideo.style.display = 'inline-flex';
    }
    if (btnMultiDownloadVideo) {
      btnMultiDownloadVideo.href = url;
      btnMultiDownloadVideo.download = filename;
      btnMultiDownloadVideo.textContent = `⬇️ Tải Video (${sizeMB} MB)`;
      btnMultiDownloadVideo.style.display = 'inline-block';
    }
    if (statusText) {
      statusText.textContent = `Đã xuất xong (${sizeMB} MB) - Bấm Tải Video nếu máy chưa tự tải!`;
    }
  };

  if (btnMultiExportVideo) {
    btnMultiExportVideo.addEventListener('click', () => {
      if (btnExport) btnExport.click();
    });
  }

  // 4. Subtitle & Audio Settings
  if (subtitleStyleSelect) {
    subtitleStyleSelect.addEventListener('change', (e) => {
      engine.setSubtitleStyle(e.target.value);
    });
  }

  if (subtitleFontSizeRange) {
    subtitleFontSizeRange.addEventListener('input', (e) => {
      const size = e.target.value;
      if (subtitleFontSizeVal) subtitleFontSizeVal.textContent = size + 'px';
      engine.setSubtitleFontSize(size);
    });
  }

  if (subtitlePositionSelect) {
    subtitlePositionSelect.addEventListener('change', (e) => {
      engine.setSubtitlePosition(e.target.value);
    });
  }

  if (charPresetSelect) {
    charPresetSelect.addEventListener('change', (e) => {
      engine.setCharacter(e.target.value);
      syncColorPickers();
    });
  }

  if (bgPresetSelect) {
    bgPresetSelect.addEventListener('change', (e) => {
      engine.setBackground(e.target.value);
    });
  }

  if (voiceSelect) {
    voiceSelect.addEventListener('change', (e) => {
      audio.setVoice(e.target.value);
    });
  }

  if (speedRange) {
    speedRange.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      audio.rate = val;
      if (speedVal) speedVal.textContent = val.toFixed(1) + 'x';
    });
  }

  if (bgmVolumeRange) {
    bgmVolumeRange.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      audio.setBgmVolume(val);
      if (bgmVolumeVal) bgmVolumeVal.textContent = Math.round(val * 100) + '%';
    });
  }

  if (bgmFileInput) {
    bgmFileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        audio.loadBgmFromFile(e.target.files[0]);
      }
    });
  }

  // Upload Custom Avatar Face
  if (avatarFileInput) {
    avatarFileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        const reader = new FileReader();
        reader.onload = (evt) => {
          const img = new Image();
          img.onload = () => {
            engine.setCustomAvatar(img);
          };
          img.src = evt.target.result;
        };
        reader.readAsDataURL(e.target.files[0]);
      }
    });
  }

  // Upload Custom Background Image
  if (bgImageFileInput) {
    bgImageFileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        const reader = new FileReader();
        reader.onload = (evt) => {
          const img = new Image();
          img.onload = () => {
            engine.setCustomBackground(img);
          };
          img.src = evt.target.result;
        };
        reader.readAsDataURL(e.target.files[0]);
      }
    });
  }

  // Color Pickers
  if (shirtColorPicker) {
    shirtColorPicker.addEventListener('input', (e) => {
      if (engine.characterConfig) engine.characterConfig.shirtColor = e.target.value;
    });
  }
  if (hairColorPicker) {
    hairColorPicker.addEventListener('input', (e) => {
      if (engine.characterConfig) engine.characterConfig.hairColor = e.target.value;
    });
  }
  if (headColorPicker) {
    headColorPicker.addEventListener('input', (e) => {
      if (engine.characterConfig) engine.characterConfig.headColor = e.target.value;
    });
  }

  function syncColorPickers() {
    if (shirtColorPicker && engine.characterConfig) {
      shirtColorPicker.value = engine.characterConfig.shirtColor || '#3b82f6';
    }
    if (hairColorPicker && engine.characterConfig) {
      hairColorPicker.value = engine.characterConfig.hairColor || '#4a3525';
    }
    if (headColorPicker && engine.characterConfig) {
      headColorPicker.value = engine.characterConfig.headColor || '#ffd6ba';
    }
  }

  // Populate Voices
  function populateVoices() {
    setTimeout(() => {
      voiceSelect.innerHTML = '';
      const viVoices = audio.getVietnameseVoices();
      const allVoices = audio.voices;

      if (viVoices.length > 0) {
        const viGroup = document.createElement('optgroup');
        viGroup.label = 'Tiếng Việt';
        viVoices.forEach(v => {
          const opt = document.createElement('option');
          opt.value = v.voiceURI;
          opt.textContent = `${v.name} (${v.lang})`;
          viGroup.appendChild(opt);
        });
        voiceSelect.appendChild(viGroup);
      }

      const otherGroup = document.createElement('optgroup');
      otherGroup.label = 'Giọng đọc khác';
      allVoices.slice(0, 15).forEach(v => {
        if (!v.lang.includes('vi')) {
          const opt = document.createElement('option');
          opt.value = v.voiceURI;
          opt.textContent = `${v.name} (${v.lang})`;
          otherGroup.appendChild(opt);
        }
      });
      voiceSelect.appendChild(otherGroup);

      if (audio.selectedVoice) {
        voiceSelect.value = audio.selectedVoice.voiceURI;
      }
    }, 300);
  }

  // ================= 5. MODE SWITCHER & TRUE AI TEXT-TO-VIDEO =================
  const tab2dMode = document.getElementById('tab2dMode');
  const tabAiVideoMode = document.getElementById('tabAiVideoMode');
  const section2dControls = document.getElementById('section2dControls');
  const sectionAiVideoControls = document.getElementById('sectionAiVideoControls');
  const canvasViewportWrapper = document.getElementById('canvasViewportWrapper');
  const aiVideoPlayerWrapper = document.getElementById('aiVideoPlayerWrapper');
  const playbackBar2d = document.getElementById('playbackBar2d');
  const playbackBarAiVideo = document.getElementById('playbackBarAiVideo');

  const aiVideoPrompt = document.getElementById('aiVideoPrompt');
  const aiProviderSelect = document.getElementById('aiProviderSelect');
  const apiKeyGroup = document.getElementById('apiKeyGroup');
  const aiApiKeyInput = document.getElementById('aiApiKeyInput');
  const btnGenerateAiVideo = document.getElementById('btnGenerateAiVideo');
  const aiVoiceScript = document.getElementById('aiVoiceScript');

  const aiVideoPlayer = document.getElementById('aiVideoPlayer');
  const aiSubtitleText = document.getElementById('aiSubtitleText');
  const aiLoadingOverlay = document.getElementById('aiLoadingOverlay');
  const aiStatusMsg = document.getElementById('aiStatusMsg');
  const btnPlayAiVideo = document.getElementById('btnPlayAiVideo');
  const btnDownloadAiVideo = document.getElementById('btnDownloadAiVideo');

  let currentAiVideoUrl = "";

  tab2dMode.addEventListener('click', () => {
    isMultiSceneMode = false;
    tab2dMode.classList.add('active');
    tabAiVideoMode.classList.remove('active');
    if (tabMultiSceneMode) tabMultiSceneMode.classList.remove('active');
    section2dControls.style.display = 'block';
    if (promptCard2d) promptCard2d.style.display = 'block';
    if (multiSceneGeneratorCard) multiSceneGeneratorCard.style.display = 'none';
    sectionAiVideoControls.style.display = 'none';
    canvasViewportWrapper.style.display = 'flex';
    aiVideoPlayerWrapper.style.display = 'none';
    playbackBar2d.style.display = 'flex';
    playbackBarAiVideo.style.display = 'none';
    if (aiVideoPlayer) aiVideoPlayer.pause();
    stopSequence();
    applyAnalysisResult(initialAnalysis);
  });

  tabAiVideoMode.addEventListener('click', () => {
    isMultiSceneMode = false;
    tabAiVideoMode.classList.add('active');
    tab2dMode.classList.remove('active');
    if (tabMultiSceneMode) tabMultiSceneMode.classList.remove('active');
    section2dControls.style.display = 'none';
    sectionAiVideoControls.style.display = 'block';
    canvasViewportWrapper.style.display = 'none';
    aiVideoPlayerWrapper.style.display = 'flex';
    playbackBar2d.style.display = 'none';
    playbackBarAiVideo.style.display = 'flex';
    stopSequence();
  });

  if (tabMultiSceneMode) {
    tabMultiSceneMode.addEventListener('click', () => {
      isMultiSceneMode = true;
      tabMultiSceneMode.classList.add('active');
      tab2dMode.classList.remove('active');
      tabAiVideoMode.classList.remove('active');
      section2dControls.style.display = 'block';
      if (promptCard2d) promptCard2d.style.display = 'none';
      if (multiSceneGeneratorCard) multiSceneGeneratorCard.style.display = 'block';
      sectionAiVideoControls.style.display = 'none';
      canvasViewportWrapper.style.display = 'flex';
      aiVideoPlayerWrapper.style.display = 'none';
      playbackBar2d.style.display = 'flex';
      playbackBarAiVideo.style.display = 'none';
      if (aiVideoPlayer) aiVideoPlayer.pause();
      stopSequence();

      // Khôi phục danh sách cảnh đã lưu nếu có, hoặc hiển thị 1 cảnh mẫu Stickman
      const saved = window.MultiSceneGenerator ? MultiSceneGenerator.loadState() : null;
      if (saved && saved.topic && multiTopicInput && !multiTopicInput.value.trim()) {
        multiTopicInput.value = saved.topic;
      }
      if (saved && Array.isArray(saved.scenes) && saved.scenes.length > 0) {
        scenes = saved.scenes;
      } else {
        scenes = [
          {
            id: 1,
            section: "Mở đầu: Gian bếp của mẹ",
            narration: "Từ những bữa cơm sáng nóng hổi suốt 18 năm, bạn có bao giờ tự hỏi mẹ đã chi bao nhiêu tiền cho mình chưa?",
            text: "Từ những bữa cơm sáng nóng hổi suốt 18 năm, bạn có bao giờ tự hỏi mẹ đã chi bao nhiêu tiền cho mình chưa?",
            action: "talk",
            layout: "character_left_text_right",
            role: "two_people",
            prop: "rice_bowl",
            onScreenText: "18 năm khôn lớn",
            numbers: [{ label: "Ước tính bữa cơm mẹ nấu", value: "19.710 bữa" }],
            background: "kitchen",
            bgColor: "#ffedd5",
            durationSec: 10
          },
          {
            id: 2,
            section: "Con số giật mình",
            narration: "Nếu cộng cả tiền ăn, học phí, quần áo và thuốc men, tổng chi phí có thể lên tới hơn năm trăm triệu đồng!",
            text: "Nếu cộng cả tiền ăn, học phí, quần áo và thuốc men, tổng chi phí có thể lên tới hơn năm trăm triệu đồng!",
            action: "surprised",
            layout: "big_number",
            role: "child",
            prop: "money",
            onScreenText: "500.000.000 đ",
            numbers: [{ label: "Tổng chi phí nuôi dưỡng 18 năm", value: "500.000.000 đ" }],
            background: "room",
            bgColor: "#fef3c7",
            durationSec: 9
          }
        ];
      }
      renderTimeline();
      loadSceneToPreview(0);
    });
  }

  // Logic chạy 3 lượt Gemini cho Chế độ 3: Phim Nhiều Cảnh
  let lastFailedMultiStep = 1;

  function updateMultiStepBadges(activeStep, isDoneAll = false, failedStep = null) {
    multiStepBadges.forEach((badge, idx) => {
      if (!badge) return;
      const stepNum = idx + 1;
      badge.className = 'multi-step-pill';
      if (isDoneAll || stepNum < activeStep) {
        badge.classList.add('done');
      } else if (failedStep && stepNum === failedStep) {
        badge.classList.add('error');
      } else if (stepNum === activeStep) {
        badge.classList.add('active');
      }
    });
  }

  async function runMultiSceneGeneration(startStep) {
    const topic = multiTopicInput ? multiTopicInput.value.trim() : '';
    const apiKey = (multiGeminiKeyInput ? multiGeminiKeyInput.value.trim() : '') || (geminiApiKeyInput ? geminiApiKeyInput.value.trim() : '');

    if (!topic) {
      alert('Vui lòng nhập chủ đề câu chuyện!');
      if (multiTopicInput) multiTopicInput.focus();
      return;
    }

    if (multiStepProgressBox) multiStepProgressBox.style.display = 'block';
    if (multiErrorBox) multiErrorBox.style.display = 'none';
    if (btnGenerateMultiScene) btnGenerateMultiScene.disabled = true;
    if (btnRetryMultiStep) btnRetryMultiStep.disabled = true;

    try {
      const result = await MultiSceneGenerator.generateFromStep(startStep, topic, apiKey, (step, pct, msg) => {
        updateMultiStepBadges(step, false, null);
        if (multiProgressBar) multiProgressBar.style.width = `${pct}%`;
        if (multiStatusMsg) multiStatusMsg.textContent = msg;
      });

      updateMultiStepBadges(3, true, null);
      if (multiProgressBar) multiProgressBar.style.width = '100%';
      scenes = result.scenes;
      renderTimeline();
      loadSceneToPreview(0);
    } catch (err) {
      lastFailedMultiStep = err.failedStep || startStep || 1;
      updateMultiStepBadges(lastFailedMultiStep, false, lastFailedMultiStep);
      if (multiErrorBox) multiErrorBox.style.display = 'block';
      if (multiErrorText) multiErrorText.textContent = `Lỗi ở Lượt ${lastFailedMultiStep}/3: ${err.message}`;
    } finally {
      if (btnGenerateMultiScene) btnGenerateMultiScene.disabled = false;
      if (btnRetryMultiStep) btnRetryMultiStep.disabled = false;
    }
  }

  if (btnSampleTopicMom && multiTopicInput) {
    btnSampleTopicMom.addEventListener('click', () => {
      multiTopicInput.value = 'Nếu bạn thấy được số tiền mẹ đã tiêu cho bạn';
    });
  }
  if (btnGenerateMultiScene) {
    btnGenerateMultiScene.addEventListener('click', () => runMultiSceneGeneration(1));
  }
  if (btnRetryMultiStep) {
    btnRetryMultiStep.addEventListener('click', () => runMultiSceneGeneration(lastFailedMultiStep));
  }

  aiProviderSelect.addEventListener('change', (e) => {
    if (e.target.value === 'demo_sample') {
      apiKeyGroup.style.display = 'none';
    } else {
      apiKeyGroup.style.display = 'block';
    }
  });

  btnGenerateAiVideo.addEventListener('click', async () => {
    const prompt = aiVideoPrompt.value.trim() || "Thành phố cyberpunk xe bay tương lai";
    const provider = aiProviderSelect.value;
    const apiKey = aiApiKeyInput.value.trim();

    aiLoadingOverlay.classList.add('visible');
    btnGenerateAiVideo.disabled = true;

    try {
      const result = await AiVideoEngine.generateVideo(prompt, provider, apiKey, (msg) => {
        aiStatusMsg.textContent = msg;
      });

      currentAiVideoUrl = result.videoUrl;
      aiVideoPlayer.src = result.videoUrl;
      aiVoiceScript.value = result.script;
      aiSubtitleText.textContent = result.script;

      aiVideoPlayer.onloadeddata = () => {
        aiLoadingOverlay.classList.remove('visible');
        btnGenerateAiVideo.disabled = false;
        aiVideoPlayer.play();
      };
    } catch (err) {
      aiLoadingOverlay.classList.remove('visible');
      btnGenerateAiVideo.disabled = false;
      alert("Lỗi tạo video AI: " + err.message);
    }
  });

  btnPlayAiVideo.addEventListener('click', () => {
    if (!aiVideoPlayer.src) {
      alert("Vui lòng bấm '✨ Bắt Đầu Sinh Video Bằng AI' trước!");
      return;
    }

    aiVideoPlayer.currentTime = 0;
    aiVideoPlayer.play();
    audio.playBgm();

    const script = aiVoiceScript.value;
    audio.speak(script, () => {
      audio.stopBgm();
      aiSubtitleText.textContent = script;
    });
  });

  btnDownloadAiVideo.addEventListener('click', () => {
    if (!currentAiVideoUrl) {
      alert("Chưa có video để tải về!");
      return;
    }

    const a = document.createElement('a');
    a.href = currentAiVideoUrl;
    a.download = `ai_generated_video_${Date.now()}.mp4`;
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  });
});
