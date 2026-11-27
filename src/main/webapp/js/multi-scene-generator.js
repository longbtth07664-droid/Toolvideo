/**
 * Bộ sinh kịch bản Phim Nhiều Cảnh (3 lượt gọi Gemini API):
 * - Lượt 1: Lập dàn ý 6-10 phần (mục tiêu cảm xúc, mốc số liệu, cao trào).
 * - Lượt 2: Viết lời kể chi tiết từng phần (150-250 từ/phần), truyền kèm dàn ý & phần trước.
 * - Lượt 3: Tách từng phần thành danh sách cảnh JSON chuẩn lược đồ Stickman.
 * Lưu trạng thái từng lượt vào localStorage để khôi phục và thử lại đúng lượt/phần bị lỗi.
 */
(function (global) {
  const STORAGE_KEY = 'shorts_studio_multiscene_state_v1';

  const VALID_ACTIONS = ['idle', 'walk', 'talk', 'point', 'surprised', 'sad', 'think', 'run'];
  const VALID_LAYOUTS = ['character_center', 'character_left_text_right', 'big_number', 'compare_two', 'text_only'];
  const VALID_BACKGROUNDS = [
    'plain_color', 'room', 'street', 'office', 'outdoor', 'night',
    'school', 'kitchen', 'hospital', 'market'
  ];
  const VALID_ROLES = ['main', 'mom', 'child', 'two_people'];
  const VALID_PROPS = ['none', 'money', 'receipt', 'rice_bowl', 'book', 'phone', 'clock', 'heart', 'gift'];

  const DEFAULT_BG_BY_TYPE = {
    plain_color: '#f1f5f9',
    room: '#fef3c7',
    street: '#e2e8f0',
    office: '#e0f2fe',
    outdoor: '#dcfce7',
    night: '#0f172a',
    school: '#ecfdf5',
    kitchen: '#fff7ed',
    hospital: '#f0f9ff',
    market: '#fef2f2'
  };

  /** Ước tính thời lượng (giây) theo số từ lời kể (~2.5 từ/giây) */
  function estimateDurationSec(narration) {
    const words = String(narration || '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return 4;
    return Math.max(3, Math.round(words.length / 2.5));
  }

  /** Làm sạch chuỗi JSON do LLM trả về */
  function parseJsonSafe(rawText) {
    if (!rawText) throw new Error('AI trả về nội dung rỗng.');
    try {
      return JSON.parse(rawText);
    } catch (e) {
      const cleaned = rawText
        .replace(/```json/gi, '')
        .replace(/```/gi, '')
        .trim();
      return JSON.parse(cleaned);
    }
  }

  /** Chuẩn hóa 1 cảnh theo đúng lược đồ cho phép */
  function sanitizeScene(raw, index, fallbackSection) {
    const action = VALID_ACTIONS.includes(raw.action) ? raw.action : 'talk';
    const layout = VALID_LAYOUTS.includes(raw.layout) ? raw.layout : 'character_center';
    const background = VALID_BACKGROUNDS.includes(raw.background) ? raw.background : 'plain_color';
    const role = VALID_ROLES.includes(raw.role) ? raw.role : 'main';
    const prop = VALID_PROPS.includes(raw.prop) ? raw.prop : 'none';
    const bgColor = /^#[0-9a-fA-F]{6}$/.test(raw.bgColor || '')
      ? raw.bgColor
      : (DEFAULT_BG_BY_TYPE[background] || '#f1f5f9');

    const narration = String(raw.narration || raw.text || '').trim();
    const numbers = Array.isArray(raw.numbers)
      ? raw.numbers
          .filter(item => item && (item.label !== undefined || item.value !== undefined))
          .slice(0, 3)
          .map(item => ({
            label: String(item.label || '').trim(),
            value: String(item.value || '').trim()
          }))
      : [];

    return {
      id: index + 1,
      section: String(raw.section || fallbackSection || `Phần ${index + 1}`).trim(),
      narration,
      text: narration, // Giữ tương thích với AudioEngine / subtitle
      action,
      layout,
      role,
      prop,
      onScreenText: String(raw.onScreenText || '').trim(),
      numbers,
      background,
      bgColor,
      durationSec: estimateDurationSec(narration)
    };
  }

  /** Khám phá danh sách model Gemini khả dụng cho API key hiện tại */
  async function resolveGeminiModels(apiKey) {
    const cleanKey = (apiKey || '').replace(/['"\s]/g, '').trim();
    if (!cleanKey || cleanKey.length < 10) {
      throw new Error('Vui lòng nhập Google Gemini API Key hợp lệ trước khi tạo phim nhiều cảnh.');
    }

    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${cleanKey}`);
      if (res.ok) {
        const data = await res.json();
        const available = (data.models || []).filter(m =>
          m.supportedGenerationMethods && m.supportedGenerationMethods.includes('generateContent')
        );
        const sorted = available.map(m => m.name).sort((a, b) => {
          if (a.includes('2.5-flash')) return -1;
          if (b.includes('2.5-flash')) return 1;
          if (a.includes('2.0-flash')) return -1;
          if (b.includes('2.0-flash')) return 1;
          if (a.includes('flash')) return -1;
          if (b.includes('flash')) return 1;
          return 0;
        });
        if (sorted.length > 0) return sorted;
      } else {
        const errJson = await res.json().catch(() => ({}));
        if (errJson.error && errJson.error.message && errJson.error.message.includes('API_KEY_INVALID')) {
          throw new Error('Gemini API Key không hợp lệ. Vui lòng kiểm tra lại!');
        }
      }
    } catch (err) {
      if (err.message.includes('API Key')) throw err;
    }

    return [
      'models/gemini-2.5-flash',
      'models/gemini-2.0-flash',
      'models/gemini-1.5-flash',
      'models/gemini-1.5-flash-8b'
    ];
  }

  /** Gọi Gemini API trả về JSON với auto-failover giữa các model */
  async function callGeminiJson(apiKey, promptText, candidateModels) {
    const cleanKey = (apiKey || '').replace(/['"\s]/g, '').trim();
    const models = candidateModels && candidateModels.length > 0
      ? candidateModels
      : await resolveGeminiModels(cleanKey);

    let lastError = '';
    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      const url = `https://generativelanguage.googleapis.com/v1beta/${model}:generateContent?key=${cleanKey}`;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: promptText }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.7
            }
          })
        });

        if (!res.ok) {
          const errText = await res.text();
          let msg = `HTTP ${res.status}`;
          try {
            const errObj = JSON.parse(errText);
            if (errObj.error && errObj.error.message) msg = errObj.error.message;
          } catch (e) {
            msg = errText;
          }
          if (msg.includes('API_KEY_INVALID') || msg.includes('API key not valid')) {
            throw new Error('Gemini API Key không hợp lệ.');
          }
          lastError = msg;
          await new Promise(r => setTimeout(r, 500));
          continue;
        }

        const data = await res.json();
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) {
          lastError = 'Phản hồi rỗng từ Gemini';
          continue;
        }
        return parseJsonSafe(rawText);
      } catch (err) {
        if (err.message.includes('API Key')) throw err;
        lastError = err.message;
      }
    }

    throw new Error(`Không thể gọi Gemini (${lastError || 'lỗi mạng/quá tải'}). Bạn có thể bấm thử lại lượt này.`);
  }

  /** Lưu trạng thái 3 lượt vào localStorage */
  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Không thể lưu state vào localStorage:', e);
    }
  }

  /** Đọc trạng thái đã lưu từ localStorage */
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  /** Tạo state rỗng mới cho 1 chủ đề */
  function createEmptyState(topic) {
    return {
      topic: (topic || '').trim(),
      outline: [],        // Lượt 1: mảng 6-10 phần
      narratives: [],     // Lượt 2: mảng bài viết 150-250 từ tương ứng từng phần
      scenesBySection: [],// Lượt 3: mảng cảnh đã tách theo từng phần
      scenes: [],         // Danh sách cảnh phẳng cuối cùng
      failedStep: null,   // 1 | 2 | 3 nếu có lỗi
      lastError: ''
    };
  }

  /**
   * Lượt 1: Tạo dàn ý 6-10 phần cho chủ đề.
   */
  async function runStep1Outline(state, apiKey, models, onProgress) {
    onProgress(1, 10, 'Lượt 1/3: Đang lập dàn ý 6-10 phần...');

    const prompt = `Bạn là biên kịch video hoạt hình stickman kể chuyện có số liệu bằng tiếng Việt (thời lượng mục tiêu 8-10 phút).
Chủ đề: "${state.topic}"

Hãy lập dàn ý gồm ĐÚNG 7 hoặc 8 phần mạch lạc (tối thiểu 6, tối đa 10 phần).
Mỗi phần cần có:
- id: số thứ tự từ 1
- title: tên phần ngắn gọn, gợi tò mò
- emotionGoal: mục tiêu cảm xúc của phần này (ví dụ: tò mò, đồng cảm, bất ngờ, xúc động, thức tỉnh)
- keyNumbers: các mốc số liệu hoặc con số ước tính cụ thể sẽ xuất hiện trong phần (mảng chuỗi ngắn)
- climax: điểm cao trào hoặc câu chốt đắt giá của phần

Trả về JSON đúng định dạng:
{
  "sections": [
    {
      "id": 1,
      "title": "...",
      "emotionGoal": "...",
      "keyNumbers": ["...", "..."],
      "climax": "..."
    }
  ]
}`;

    const data = await callGeminiJson(apiKey, prompt, models);
    const sections = Array.isArray(data.sections) ? data.sections : [];
    if (sections.length < 4) {
      throw new Error('Dàn ý trả về quá ngắn. Vui lòng thử lại Lượt 1.');
    }

    state.outline = sections.slice(0, 10).map((s, idx) => ({
      id: idx + 1,
      title: String(s.title || `Phần ${idx + 1}`).trim(),
      emotionGoal: String(s.emotionGoal || '').trim(),
      keyNumbers: Array.isArray(s.keyNumbers) ? s.keyNumbers.map(String) : [],
      climax: String(s.climax || '').trim()
    }));
    state.narratives = new Array(state.outline.length).fill('');
    state.scenesBySection = new Array(state.outline.length).fill(null);
    state.scenes = [];
    state.failedStep = null;
    state.lastError = '';
    saveState(state);

    onProgress(1, 100, `Lượt 1/3 hoàn tất: ${state.outline.length} phần.`);
    return state;
  }

  /**
   * Lượt 2: Viết lời kể chi tiết từng phần (150-250 từ/phần), giữ mạch với phần trước.
   */
  async function runStep2Narratives(state, apiKey, models, onProgress) {
    if (!state.outline || state.outline.length === 0) {
      throw new Error('Chưa có dàn ý từ Lượt 1.');
    }

    const total = state.outline.length;
    const outlineSummary = state.outline
      .map(s => `${s.id}. ${s.title} (Cảm xúc: ${s.emotionGoal}; Số liệu: ${s.keyNumbers.join(', ')}; Cao trào: ${s.climax})`)
      .join('\n');

    for (let i = 0; i < total; i++) {
      // Bỏ qua phần đã viết thành công trước đó nếu đang retry
      if (state.narratives[i] && state.narratives[i].trim().length > 60) {
        const pct = Math.round(((i + 1) / total) * 100);
        onProgress(2, pct, `Lượt 2/3: Đã có sẵn phần ${i + 1}/${total}, tiếp tục...`);
        continue;
      }

      const sec = state.outline[i];
      const prevText = i > 0 ? state.narratives[i - 1] : '(Đây là phần mở đầu)';
      const pctStart = Math.round((i / total) * 100);
      onProgress(2, pctStart, `Lượt 2/3: Đang viết phần ${i + 1}/${total} — "${sec.title}"...`);

      const prompt = `Bạn là người kể chuyện cho video hoạt hình stickman tiếng Việt.
Chủ đề chính: "${state.topic}"

Dàn ý toàn bộ câu chuyện:
${outlineSummary}

Phần ngay trước đó (để giữ mạch tự nhiên và KHÔNG lặp lại ý):
"""
${prevText}
"""

Nhiệm vụ hiện tại: Viết lời kể cho PHẦN ${sec.id}: "${sec.title}".
- Mục tiêu cảm xúc: ${sec.emotionGoal}
- Mốc số liệu cần lồng ghép tự nhiên: ${sec.keyNumbers.join(', ')}
- Cao trào/điểm nhấn: ${sec.climax}
- Độ dài BẮT BUỘC: khoảng 150 đến 250 từ tiếng Việt, văn phong tự nhiên, dễ nghe, chia câu ngắn gọn để đọc TTS hay.
- Không viết tiêu đề phần hay ghi chú đạo diễn, chỉ trả về lời kể thuần túy.

Trả về JSON:
{
  "narration": "toàn bộ lời kể của phần này..."
}`;

      const data = await callGeminiJson(apiKey, prompt, models);
      const text = String(data.narration || '').trim();
      if (!text) {
        throw new Error(`Phần ${i + 1} trả về lời kể rỗng.`);
      }

      state.narratives[i] = text;
      saveState(state);

      const pctDone = Math.round(((i + 1) / total) * 100);
      onProgress(2, pctDone, `Lượt 2/3: Đã viết xong phần ${i + 1}/${total}.`);
    }

    state.failedStep = null;
    state.lastError = '';
    saveState(state);
    return state;
  }

  /**
   * Lượt 3: Tách lời kể từng phần thành danh sách cảnh JSON chuẩn lược đồ.
   */
  async function runStep3SplitScenes(state, apiKey, models, onProgress) {
    if (!state.outline || state.outline.length === 0 || !state.narratives.some(Boolean)) {
      throw new Error('Chưa có đủ lời kể từ Lượt 2.');
    }

    const total = state.outline.length;
    if (!Array.isArray(state.scenesBySection) || state.scenesBySection.length !== total) {
      state.scenesBySection = new Array(total).fill(null);
    }

    for (let i = 0; i < total; i++) {
      if (Array.isArray(state.scenesBySection[i]) && state.scenesBySection[i].length > 0) {
        const pct = Math.round(((i + 1) / total) * 100);
        onProgress(3, pct, `Lượt 3/3: Đã có cảnh phần ${i + 1}/${total}, tiếp tục...`);
        continue;
      }

      const sec = state.outline[i];
      const narrative = state.narratives[i];
      const pctStart = Math.round((i / total) * 100);
      onProgress(3, pctStart, `Lượt 3/3: Đang tách cảnh phần ${i + 1}/${total} — "${sec.title}"...`);

      const prompt = `Hãy tách lời kể tiếng Việt dưới đây thành 6 đến 8 cảnh cho video hoạt hình stickman (mục tiêu mỗi cảnh 20-35 từ để cả phim dài khoảng 45-65 cảnh).

Tên phần: "${sec.title}"
Lời kể của phần:
"""
${narrative}
"""

QUY TẮC BẮT BUỘC:
- Giữ nguyên mạch và đầy đủ ý/số liệu của lời kể, KHÔNG viết mã JavaScript.
- Mỗi trường chỉ được chọn ĐÚNG giá trị trong danh sách cho phép:
  + action: "idle" | "walk" | "talk" | "point" | "surprised" | "sad" | "think" | "run"
  + layout: "character_center" | "character_left_text_right" | "big_number" | "compare_two" | "text_only"
  + background: "plain_color" | "room" | "street" | "office" | "outdoor" | "night" | "school" | "kitchen" | "hospital" | "market"
  + role: "main" | "mom" | "child" | "two_people"
  + prop: "none" | "money" | "receipt" | "rice_bowl" | "book" | "phone" | "clock" | "heart" | "gift"
  + bgColor: mã màu hex "#RRGGBB" dịu mắt, nền phẳng (nếu night dùng tông tối như "#0f172a")
  + onScreenText: chữ hoặc số lớn nổi bật trên màn hình (có thể rỗng "")
  + numbers: mảng [{"label": "...", "value": "..."}] (có thể rỗng [])

Trả về JSON:
{
  "scenes": [
    {
      "narration": "lời kể tiếng Việt khoảng 20-35 từ",
      "action": "talk",
      "layout": "character_left_text_right",
      "onScreenText": "...",
      "numbers": [{"label": "...", "value": "..."}],
      "background": "room",
      "bgColor": "#fef3c7"
    }
  ]
}`;

      const data = await callGeminiJson(apiKey, prompt, models);
      const rawScenes = Array.isArray(data.scenes) ? data.scenes : [];
      if (rawScenes.length === 0) {
        throw new Error(`Tách cảnh phần ${i + 1} không trả về cảnh nào.`);
      }

      state.scenesBySection[i] = rawScenes.map((sc, sIdx) => sanitizeScene(sc, sIdx, sec.title));
      saveState(state);

      const pctDone = Math.round(((i + 1) / total) * 100);
      onProgress(3, pctDone, `Lượt 3/3: Đã tách ${rawScenes.length} cảnh cho phần ${i + 1}/${total}.`);
    }

    // Gộp tất cả các phần thành danh sách cảnh liên tục và đánh lại id 1..N
    const merged = [];
    state.scenesBySection.forEach((arr, secIdx) => {
      const secTitle = state.outline[secIdx]?.title || `Phần ${secIdx + 1}`;
      (arr || []).forEach(sc => {
        merged.push(sanitizeScene(sc, merged.length, secTitle));
      });
    });

    state.scenes = merged;
    state.failedStep = null;
    state.lastError = '';
    saveState(state);
    onProgress(3, 100, `Hoàn tất Lượt 3/3: Tổng cộng ${merged.length} cảnh!`);
    return state;
  }

  /**
   * Chạy tuần tự từ lượt startStep (1, 2 hoặc 3) cho tới hết.
   */
  async function generateFromStep(startStep, topic, apiKey, onProgress) {
    const models = await resolveGeminiModels(apiKey);
    let state = loadState();
    const cleanTopic = (topic || '').trim();

    if (!state || startStep === 1 || (cleanTopic && state.topic !== cleanTopic)) {
      state = createEmptyState(cleanTopic);
      startStep = 1;
    }

    try {
      if (startStep <= 1) {
        await runStep1Outline(state, apiKey, models, onProgress);
      }
      if (startStep <= 2) {
        await runStep2Narratives(state, apiKey, models, onProgress);
      }
      if (startStep <= 3) {
        await runStep3SplitScenes(state, apiKey, models, onProgress);
      }
      return state;
    } catch (err) {
      // Xác định lượt bị lỗi để người dùng bấm thử lại đúng lượt đó
      let failed = 1;
      if (state.outline && state.outline.length > 0) {
        const allNarrativesDone = state.narratives.length === state.outline.length && state.narratives.every(n => n && n.trim().length > 60);
        failed = allNarrativesDone ? 3 : 2;
      }
      state.failedStep = failed;
      state.lastError = err.message || 'Lỗi không xác định';
      saveState(state);
      err.failedStep = failed;
      throw err;
    }
  }

  global.MultiSceneGenerator = {
    VALID_ACTIONS,
    VALID_LAYOUTS,
    VALID_BACKGROUNDS,
    estimateDurationSec,
    sanitizeScene,
    loadState,
    saveState,
    generateFromStep
  };
})(window);
