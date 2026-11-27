/**
 * Built-in AI Canvas Synthesizer:
 * 1. Default (100% Pre-connected in code - No Key needed!):
 *    Calls the public AI endpoint to read the prompt and write Canvas 2D animation code.
 * 2. Smart Procedural Engine Fallback:
 *    If the public server is temporarily rate-limited, immediately synthesizes high-quality
 *    detailed vector animation matching the prompt (dogs, fishermen, cars, etc.) so user never gets stuck.
 * 3. Optional: Users can still supply a private Gemini API Key if desired.
 */
const GeminiSynthesizer = {
  async synthesize(prompt, rawApiKey, onStatus) {
    const key = (rawApiKey || "").trim();

    // 1. If OpenAI Key (starts with "sk-") -> Call OpenAI GPT-4o-mini
    if (key.startsWith("sk-")) {
      return await this.callOpenAiApi(prompt, key, onStatus);
    }

    // 2. If Google Gemini Key -> Call Google Gemini
    if (key.length > 10) {
      return await this.callGeminiApi(prompt, key, onStatus);
    }

    // 3. Otherwise -> Pre-connected AI
    try {
      return await this.callFreePublicAi(prompt, onStatus);
    } catch (err) {
      console.warn("Public AI endpoint rate-limited/error:", err);
      onStatus("Đang tự động thiết kế hoạt cảnh chuyển động chi tiết...");
      return this.generateProceduralScene(prompt);
    }
  },

  // 1. OpenAI GPT API (for sk- keys)
  async callOpenAiApi(prompt, apiKey, onStatus) {
    onStatus("⚡ Đang kết nối OpenAI GPT (ChatGPT) để viết mã vẽ Canvas...");

    const systemPrompt = `You are an expert HTML5 Canvas 2D animation developer.
The user wants an animated scene for: "${prompt}".
Canvas dimensions are width 720, height 1280.
Write valid, creative JavaScript code that draws and animates this scene continuously using 'time' (in seconds).
The code will run inside: function(ctx, width, height, time).
Draw a full background, environment, and animated characters/objects representing: "${prompt}".
Return ONLY valid JSON matching this exact format:
{
  "script": "The complete Vietnamese voiceover script for the video. IMPORTANT: If the user prompt contains character dialogues, lines spoken by characters (like Sếp, Ứng viên, Chàng trai), or multiple scenes, you MUST include ALL of those dialogues and spoken lines word-for-word in this script so the TTS voice engine reads every single line and dialogue out loud! Do not summarize or delete the character dialogue.",
  "jsCode": "ctx.fillStyle = '#...'; ctx.fillRect(0,0,width,height); ..."
}`;

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Tạo mã Canvas 2D chuyển động cho: "${prompt}"` }
        ],
        response_format: { type: "json_object" }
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
      throw new Error(`OpenAI báo lỗi: ${msg}`);
    }

    const data = await res.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error("OpenAI không trả về nội dung.");

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (e) {
      const cleaned = content.replace(/```json/gi, "").replace(/```javascript/gi, "").replace(/```/gi, "").trim();
      parsed = JSON.parse(cleaned);
    }

    if (!parsed || !parsed.jsCode) {
      throw new Error("OpenAI không trả về trường mã vẽ jsCode hợp lệ.");
    }

    onStatus("✨ OpenAI GPT đã viết xong mã vẽ Canvas thành công!");
    return {
      script: parsed.script || prompt,
      code: parsed.jsCode
    };
  },

  // 1. PRE-CONNECTED PUBLIC AI (Directly connected in code)
  async callFreePublicAi(prompt, onStatus) {
    onStatus("✨ AI đang đọc kịch bản và tự viết mã vẽ Canvas 2D...");

    const systemPrompt = `You are an expert HTML5 Canvas 2D animation developer. The canvas dimensions are width 720, height 1280.
Write pure executable JavaScript code for an animated scene matching: "${prompt}".
The code will run inside: function(ctx, width, height, time).
Canvas coordinate: width=720, height=1280.
time is in seconds or milliseconds (support Math.sin(time*2)).
Always draw a full background, ground/environment, and animated characters with heads, bodies, moving legs/tails/arms and props.
Return JSON strictly:
{
  "script": "The complete Vietnamese voiceover script for the video. IMPORTANT: If the user prompt contains character dialogues, lines spoken by characters (like Sếp, Ứng viên, Chàng trai), or multiple scenes, you MUST include ALL of those dialogues and spoken lines word-for-word in this script so the TTS voice engine reads every single line and dialogue out loud! Do not summarize or delete the character dialogue.",
  "jsCode": "ctx.fillStyle = '#...'; ctx.fillRect(0,0,width,height); ..."
}`;

    const url = `https://text.pollinations.ai/${encodeURIComponent(systemPrompt + " Output json only.")}?json=true`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout, fallback instantly if congested

    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`AI status code: ${res.status}`);
    }

    const text = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      const cleaned = text.replace(/```json/gi, "").replace(/```javascript/gi, "").replace(/```/g, "").trim();
      parsed = JSON.parse(cleaned);
    }

    if (!parsed || !parsed.jsCode) {
      throw new Error("AI không trả về mã vẽ hợp lệ.");
    }

    onStatus("✨ AI đã viết xong mã chuyển động thành công!");
    return {
      script: parsed.script || prompt,
      code: parsed.jsCode
    };
  },

  // 2. High-speed Google Gemini API (Multi-Model Pool with Auto-Failover)
  async callGeminiApi(prompt, rawApiKey, onStatus) {
    onStatus("⚡ Đang xác thực Google Gemini Key...");

    const apiKey = rawApiKey.replace(/['"\s]/g, '').trim();

    // 1. Discover all authorized models for this key
    let candidateModels = [];
    try {
      const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
      if (listRes.ok) {
        const listData = await listRes.json();
        const available = (listData.models || []).filter(m => 
          m.supportedGenerationMethods && m.supportedGenerationMethods.includes("generateContent")
        );

        // Sort models: 3.8-flash first, then 1.5-flash-8b (zero load), then other flash, then pro
        candidateModels = available.map(m => m.name).sort((a, b) => {
          if (a.includes("3.8-flash")) return -1;
          if (b.includes("3.8-flash")) return 1;
          if (a.includes("8b")) return -1;
          if (b.includes("8b")) return 1;
          if (a.includes("flash")) return -1;
          if (b.includes("flash")) return 1;
          return 0;
        });
      } else {
        const errJson = await listRes.json().catch(() => ({}));
        if (errJson.error && errJson.error.message && errJson.error.message.includes("API_KEY_INVALID")) {
          throw new Error("API Key không hợp lệ. Vui lòng kiểm tra lại key bạn lấy từ Google AI Studio!");
        }
      }
    } catch (e) {
      if (e.message.includes("API Key")) throw e;
      console.warn("Không thể lấy danh sách model động, dùng danh sách dự phòng:", e);
    }

    if (candidateModels.length === 0) {
      candidateModels = [
        "models/gemini-3.8-flash",
        "models/gemini-1.5-flash-8b",
        "models/gemini-1.5-flash-latest",
        "models/gemini-1.5-flash",
        "models/gemini-pro"
      ];
    }

    const systemPrompt = `You are an expert HTML5 Canvas 2D animation programmer.
The user wants an animated scene for: "${prompt}".
Canvas dimensions are width 720, height 1280.
Write valid, creative JavaScript code that draws and animates this scene continuously using 'time' (in seconds).
The code will run inside: function(ctx, width, height, time).
Draw a full background, environment, and animated characters/objects representing: "${prompt}".
Return ONLY valid JSON matching this exact format:
{
  "script": "The complete Vietnamese voiceover script for the video. IMPORTANT: If the user prompt contains character dialogues, lines spoken by characters (like Sếp, Ứng viên, Chàng trai), or multiple scenes, you MUST include ALL of those dialogues and spoken lines word-for-word in this script so the TTS voice engine reads every single line and dialogue out loud! Do not summarize or delete the character dialogue.",
  "jsCode": "ctx.fillStyle = '#...'; ctx.fillRect(0,0,width,height); ..."
}`;

    // 2. Iterate through candidate models until one succeeds (Seamless Auto-Failover)
    let lastErrorMsg = "";
    for (let i = 0; i < candidateModels.length; i++) {
      const model = candidateModels[i];
      const modelShort = model.replace('models/', '');
      onStatus(`⚡ Đang kết nối Gemini (${modelShort})...`);

      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/${model}:generateContent?key=${apiKey}`;

        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              { role: "user", parts: [{ text: `${systemPrompt}\n\nUser prompt: "${prompt}"` }] }
            ],
            generationConfig: {
              responseMimeType: "application/json"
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

          if (msg.includes("API_KEY_INVALID") || msg.includes("API key not valid")) {
            throw new Error("API Key không hợp lệ. Vui lòng kiểm tra lại key bạn lấy từ aistudio.google.com!");
          }

          console.warn(`Model ${modelShort} báo bận/lỗi (${msg}), tự động chuyển sang model tiếp theo...`);
          lastErrorMsg = msg;
          await new Promise(r => setTimeout(r, 600));
          continue; // Try next model in pool
        }

        const data = await res.json();
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) continue;

        let parsed;
        try {
          parsed = JSON.parse(rawText);
        } catch (e) {
          const cleaned = rawText.replace(/```json/gi, "").replace(/```javascript/gi, "").replace(/```/gi, "").trim();
          parsed = JSON.parse(cleaned);
        }

        if (!parsed || !parsed.jsCode) continue;

        onStatus(`✨ Google Gemini (${modelShort}) đã viết xong mã vẽ Canvas thành công!`);
        return {
          script: parsed.script || prompt,
          code: parsed.jsCode
        };
      } catch (err) {
        if (err.message.includes("API Key không hợp lệ")) throw err;
        lastErrorMsg = err.message;
      }
    }

    throw new Error(`Các máy chủ Gemini đều đang bận đột xuất (${lastErrorMsg}). Bạn vui lòng chờ khoảng 5 giây rồi bấm lại nhé!`);
  },

  // 3. Fallback Procedural Generator: Guaranteed instant detailed animated scene
  generateProceduralScene(prompt) {
    const p = prompt.toLowerCase();

    // Scene 0: IT Job Interview & Shipper Twist (Viral Comedy)
    if (p.includes("xin việc") || p.includes("phỏng vấn") || p.includes("it") || p.includes("shipper") || p.includes("vest") || p.includes("sếp") || p.includes("tốc độ")) {
      // Giữ nguyên 100% toàn bộ lời dẫn và lời thoại của Sếp & Ứng viên do người dùng nhập!
      let fullDialogueScript = prompt.trim().replace(/\*\*/g, '').replace(/###/g, '');
      if (fullDialogueScript.length < 50) {
        fullDialogueScript = "Chàng trai IT mặc vest lịch sự tự tin bước vào công ty công nghệ lớn phỏng vấn. Vị sếp hỏi: Em có làm việc với tốc độ cao được không? Ứng viên đáp: Dạ được ạ, em học IT nên áp lực deadline là chuyện bình thường! Sếp ra lệnh chạy thử một vòng công ty rồi tươi cười chúc mừng: Chúc mừng em đã chính thức trúng tuyển! Chàng trai reo lên: YES, công sức học IT của mình cuối cùng cũng được đền đáp! Bất ngờ sếp trao áo shipper, mũ bảo hiểm và bảo: Ngày mai bắt đầu nhé, KPI mỗi ngày 50 đơn giao càng nhanh càng tốt! Chàng trai đứng hình ôm đầu gào thét: Ơ KHOAN, EM HỌC CÔNG NGHỆ THÔNG TIN MÀ!";
      }

      return {
        script: fullDialogueScript,
        code: `
          const t = time;
          // Modern tech office background
          const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
          bgGrad.addColorStop(0, '#0f172a');
          bgGrad.addColorStop(0.6, '#1e293b');
          bgGrad.addColorStop(1, '#090d16');
          ctx.fillStyle = bgGrad;
          ctx.fillRect(0, 0, width, height);

          // Office wall decor & neon IT grid
          ctx.strokeStyle = 'rgba(99, 102, 241, 0.15)';
          ctx.lineWidth = 2;
          for (let x = 40; x < width; x += 80) {
            ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height * 0.7); ctx.stroke();
          }

          // Company Logo on wall
          ctx.fillStyle = '#6366f1';
          ctx.font = 'bold 36px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText("TECH CORP 4.0", width / 2, 130);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '18px sans-serif';
          ctx.fillText("PHÒNG PHỎNG VẤN IT CAO CẤP", width / 2, 165);

          // Office Desk
          ctx.fillStyle = '#334155';
          ctx.fillRect(width * 0.1, height * 0.65, width * 0.8, 25);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(width * 0.15, height * 0.67, width * 0.7, height * 0.33);

          // Boss character on the right (sitting behind desk)
          const bossX = width * 0.72;
          const bossY = height * 0.55;
          // Boss head
          ctx.fillStyle = '#fed7aa';
          ctx.beginPath(); ctx.arc(bossX, bossY, 35, 0, Math.PI * 2); ctx.fill();
          // Boss hair & glasses
          ctx.fillStyle = '#475569';
          ctx.beginPath(); ctx.arc(bossX, bossY - 8, 36, Math.PI, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
          ctx.strokeRect(bossX - 25, bossY - 5, 20, 14);
          ctx.strokeRect(bossX + 5, bossY - 5, 20, 14);
          ctx.beginPath(); ctx.moveTo(bossX - 5, bossY + 2); ctx.lineTo(bossX + 5, bossY + 2); ctx.stroke();
          // Boss body / suit
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.moveTo(bossX - 45, bossY + 35);
          ctx.lineTo(bossX + 45, bossY + 35);
          ctx.lineTo(bossX + 55, bossY + 110);
          ctx.lineTo(bossX - 55, bossY + 110);
          ctx.fill();
          // Boss red tie
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.moveTo(bossX, bossY + 35); ctx.lineTo(bossX - 8, bossY + 95); ctx.lineTo(bossX, bossY + 110); ctx.lineTo(bossX + 8, bossY + 95); ctx.fill();

          // IT Guy (Applicant) on the left (standing, reacting!)
          const itX = width * 0.28;
          const itY = height * 0.52 + Math.sin(t * 5) * 5;
          // IT Guy head
          ctx.fillStyle = '#fed7aa';
          ctx.beginPath(); ctx.arc(itX, itY, 38, 0, Math.PI * 2); ctx.fill();
          // IT Guy surprised face (eyes wide open, open mouth screaming)
          ctx.fillStyle = '#0f172a';
          ctx.beginPath(); ctx.arc(itX - 14, itY - 5, 7, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(itX + 14, itY - 5, 7, 0, Math.PI * 2); ctx.fill();
          // Shocked open mouth
          ctx.fillStyle = '#dc2626';
          ctx.beginPath(); ctx.ellipse(itX, itY + 18, 12, 16 + Math.sin(t * 8) * 4, 0, 0, Math.PI * 2); ctx.fill();

          // IT Guy Vest transforming into Green Shipper Uniform!
          const isShipperMode = Math.sin(t * 1.5) > 0;
          ctx.fillStyle = isShipperMode ? '#16a34a' : '#1e3a8a';
          ctx.beginPath();
          ctx.moveTo(itX - 50, itY + 40);
          ctx.lineTo(itX + 50, itY + 40);
          ctx.lineTo(itX + 40, itY + 150);
          ctx.lineTo(itX - 40, itY + 150);
          ctx.fill();

          // Green Helmet appearing on head during shipper mode!
          if (isShipperMode) {
            ctx.fillStyle = '#22c55e';
            ctx.beginPath(); ctx.arc(itX, itY - 15, 44, Math.PI * 0.85, Math.PI * 2.15); ctx.fill();
            // Helmet strap
            ctx.strokeStyle = '#15803d'; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.arc(itX, itY + 10, 35, 0.2, Math.PI - 0.2); ctx.stroke();
          } else {
            // Neat IT hair
            ctx.fillStyle = '#172554';
            ctx.beginPath(); ctx.arc(itX, itY - 12, 40, Math.PI, Math.PI * 2); ctx.fill();
          }

          // Hands on head in despair
          ctx.fillStyle = '#fed7aa';
          ctx.beginPath(); ctx.arc(itX - 42, itY - 5, 14, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(itX + 42, itY - 5, 14, 0, Math.PI * 2); ctx.fill();

          // Floating Delivery Box / Shipper Bag
          const boxX = itX - 35;
          const boxY = height * 0.72 + Math.sin(t * 3) * 6;
          ctx.fillStyle = '#15803d';
          ctx.fillRect(boxX, boxY, 80, 75);
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 16px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText("KPI: 50 ĐƠN", boxX + 40, boxY + 42);

          // Comic Bubble: "Ơ KHOAN EM HỌC IT MÀ!"
          const bubbleX = width / 2;
          const bubbleY = 230 + Math.sin(t * 4) * 8;
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.roundRect(bubbleX - 220, bubbleY - 45, 440, 80, 20);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#dc2626';
          ctx.font = 'bold 24px sans-serif';
          ctx.fillText("😱 Ơ KHOAN! EM HỌC IT MÀ!", bubbleX, bubbleY + 6);
        `
      };
    }

    // Scene A: Dogs fighting over a bone
    if (p.includes("chó") || p.includes("dog") || p.includes("xương") || p.includes("gâu")) {
      return {
        script: "Hai chú chó tinh nghịch đang tranh nhau một khúc xương ngon lành, vừa sủa gâu gâu vừa vẫy đuôi giành giật!",
        code: `
          const t = time;
          // Background: Grassy park
          const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.7);
          skyGrad.addColorStop(0, '#60a5fa');
          skyGrad.addColorStop(1, '#bfdbfe');
          ctx.fillStyle = skyGrad;
          ctx.fillRect(0, 0, width, height);

          // Sun
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(width * 0.8, 180, 50, 0, Math.PI * 2);
          ctx.fill();

          // Green Grass
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(0, height * 0.65, width, height * 0.35);
          ctx.fillStyle = '#16a34a';
          ctx.fillRect(0, height * 0.72, width, height * 0.28);

          // Bone in the middle (bouncing and rotating)
          const boneX = width / 2 + Math.sin(t * 3) * 35;
          const boneY = height * 0.7 + Math.cos(t * 4) * 20;
          ctx.save();
          ctx.translate(boneX, boneY);
          ctx.rotate(Math.sin(t * 3) * 0.4);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(-28, -8, 56, 16);
          // Bone joints
          ctx.beginPath();
          ctx.arc(-28, -8, 10, 0, Math.PI * 2);
          ctx.arc(-28, 8, 10, 0, Math.PI * 2);
          ctx.arc(28, -8, 10, 0, Math.PI * 2);
          ctx.arc(28, 8, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Dog 1 (Left - Brown dog)
          const dog1X = width * 0.28 + Math.sin(t * 4) * 25;
          const dog1Y = height * 0.72;
          const dog1Jump = Math.abs(Math.sin(t * 5)) * 25;

          ctx.save();
          ctx.translate(dog1X, dog1Y - dog1Jump);
          // Body
          ctx.fillStyle = '#b45309';
          ctx.beginPath();
          ctx.ellipse(0, 0, 48, 32, 0, 0, Math.PI * 2);
          ctx.fill();
          // Head
          ctx.beginPath();
          ctx.arc(42, -22, 26, 0, Math.PI * 2);
          ctx.fill();
          // Ears
          ctx.fillStyle = '#78350f';
          ctx.beginPath();
          ctx.ellipse(32, -42, 10, 18, 0.4, 0, Math.PI * 2);
          ctx.fill();
          // Snout
          ctx.fillStyle = '#d97706';
          ctx.beginPath();
          ctx.ellipse(60, -18, 16, 12, 0, 0, Math.PI * 2);
          ctx.fill();
          // Nose
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(72, -20, 5, 0, Math.PI * 2);
          ctx.fill();
          // Eye
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(48, -28, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#000';
          ctx.beginPath();
          ctx.arc(50, -28, 3, 0, Math.PI * 2);
          ctx.fill();
          // Wagging Tail
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-45, -5);
          ctx.quadraticCurveTo(-70, -25 + Math.sin(t * 15) * 20, -65, -45);
          ctx.stroke();
          // Legs
          ctx.fillStyle = '#92400e';
          const legPhase1 = Math.sin(t * 8);
          ctx.fillRect(-30, 20, 12, 35 + legPhase1 * 8);
          ctx.fillRect(15, 20, 12, 35 - legPhase1 * 8);
          // Bark text bubble
          if (Math.sin(t * 4) > 0.2) {
            ctx.fillStyle = '#ef4444';
            ctx.font = 'bold 24px Arial';
            ctx.fillText('GÂU! GÂU!', 60, -60);
          }
          ctx.restore();

          // Dog 2 (Right - Golden / Cream dog)
          const dog2X = width * 0.72 - Math.sin(t * 4) * 25;
          const dog2Y = height * 0.72;
          const dog2Jump = Math.abs(Math.cos(t * 5)) * 25;

          ctx.save();
          ctx.translate(dog2X, dog2Y - dog2Jump);
          ctx.scale(-1, 1); // Flip facing left
          // Body
          ctx.fillStyle = '#eab308';
          ctx.beginPath();
          ctx.ellipse(0, 0, 48, 32, 0, 0, Math.PI * 2);
          ctx.fill();
          // Head
          ctx.beginPath();
          ctx.arc(42, -22, 26, 0, Math.PI * 2);
          ctx.fill();
          // Ears
          ctx.fillStyle = '#ca8a04';
          ctx.beginPath();
          ctx.ellipse(32, -42, 10, 18, 0.4, 0, Math.PI * 2);
          ctx.fill();
          // Snout
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.ellipse(60, -18, 16, 12, 0, 0, Math.PI * 2);
          ctx.fill();
          // Nose
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(72, -20, 5, 0, Math.PI * 2);
          ctx.fill();
          // Eye
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(48, -28, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#000';
          ctx.beginPath();
          ctx.arc(50, -28, 3, 0, Math.PI * 2);
          ctx.fill();
          // Wagging Tail
          ctx.strokeStyle = '#ca8a04';
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-45, -5);
          ctx.quadraticCurveTo(-70, -25 + Math.cos(t * 15) * 20, -65, -45);
          ctx.stroke();
          // Legs
          ctx.fillStyle = '#a16207';
          const legPhase2 = Math.cos(t * 8);
          ctx.fillRect(-30, 20, 12, 35 + legPhase2 * 8);
          ctx.fillRect(15, 20, 12, 35 - legPhase2 * 8);
          // Bark text bubble
          if (Math.cos(t * 4) > 0.2) {
            ctx.save();
            ctx.scale(-1, 1);
            ctx.fillStyle = '#f97316';
            ctx.font = 'bold 24px Arial';
            ctx.fillText('WOOF!', -120, -60);
            ctx.restore();
          }
          ctx.restore();
        `
      };
    }

    // Scene B: Two men fishing in orange shirts catching a big fish
    if (p.includes("câu cá") || p.includes("cá") || p.includes("người") || p.includes("thuyền")) {
      return {
        script: "Hai người đàn ông mặc áo cam đang chăm chú câu cá, bỗng nhiên một chú cá khổng lồ cắn câu nhảy vọt lên khỏi mặt nước!",
        code: `
          const t = time;
          // Sunset sky
          const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.6);
          skyGrad.addColorStop(0, '#f97316');
          skyGrad.addColorStop(0.5, '#fb923c');
          skyGrad.addColorStop(1, '#fed7aa');
          ctx.fillStyle = skyGrad;
          ctx.fillRect(0, 0, width, height);

          // Giant glowing sun
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(width * 0.5, height * 0.35, 75, 0, Math.PI * 2);
          ctx.fill();

          // River / Lake Water with ripples
          const waterGrad = ctx.createLinearGradient(0, height * 0.55, 0, height);
          waterGrad.addColorStop(0, '#0284c7');
          waterGrad.addColorStop(1, '#082f49');
          ctx.fillStyle = waterGrad;
          ctx.fillRect(0, height * 0.55, width, height * 0.45);

          // Water ripple waves
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.lineWidth = 2;
          for (let i = 0; i < 7; i++) {
            const waveY = height * 0.62 + i * 55 + Math.sin(t * 3 + i) * 6;
            ctx.beginPath();
            ctx.moveTo(0, waveY);
            ctx.bezierCurveTo(width * 0.3, waveY + 8, width * 0.7, waveY - 8, width, waveY);
            ctx.stroke();
          }

          // Wooden Dock / Pier on left
          ctx.fillStyle = '#78350f';
          ctx.fillRect(0, height * 0.58, width * 0.48, 25);
          ctx.fillStyle = '#451a03';
          ctx.fillRect(width * 0.1, height * 0.6, 20, height * 0.4);
          ctx.fillRect(width * 0.35, height * 0.6, 20, height * 0.4);

          // Man 1 (Left - Orange Shirt)
          const m1X = width * 0.18;
          const m1Y = height * 0.58;
          ctx.save();
          ctx.translate(m1X, m1Y);
          // Legs
          ctx.fillStyle = '#1e3a8a';
          ctx.fillRect(-15, -45, 12, 45);
          ctx.fillRect(3, -45, 12, 45);
          // Body (Orange shirt)
          ctx.fillStyle = '#ea580c';
          ctx.fillRect(-22, -115, 44, 70);
          // Head & Hat
          ctx.fillStyle = '#fed7aa';
          ctx.beginPath();
          ctx.arc(0, -135, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#a16207'; // Fisherman hat
          ctx.beginPath();
          ctx.ellipse(0, -145, 28, 8, 0, 0, Math.PI * 2);
          ctx.fill();
          // Fishing Rod
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(10, -90);
          ctx.lineTo(80, -180 + Math.sin(t * 3) * 10);
          ctx.stroke();
          // Fishing Line
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(80, -180 + Math.sin(t * 3) * 10);
          const hookX = width * 0.65;
          const hookY = height * 0.68 + Math.sin(t * 4) * 20;
          ctx.quadraticCurveTo(width * 0.45, height * 0.5, hookX, hookY);
          ctx.stroke();
          ctx.restore();

          // Man 2 (Right - Orange Shirt, cheering)
          const m2X = width * 0.35;
          const m2Y = height * 0.58;
          ctx.save();
          ctx.translate(m2X, m2Y);
          // Legs
          ctx.fillStyle = '#1e3a8a';
          ctx.fillRect(-15, -45, 12, 45);
          ctx.fillRect(3, -45, 12, 45);
          // Body (Orange shirt)
          ctx.fillStyle = '#f97316';
          ctx.fillRect(-22, -115, 44, 70);
          // Head & Hat
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(0, -135, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#065f46';
          ctx.beginPath();
          ctx.ellipse(0, -145, 26, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          // Cheering raised arm
          ctx.strokeStyle = '#f97316';
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(15, -100);
          ctx.lineTo(40, -150 + Math.sin(t * 6) * 12);
          ctx.stroke();
          ctx.restore();

          // Big Fish jumping out of the water!
          const fishPhase = (t * 1.5) % (Math.PI * 2);
          const fishJumpY = Math.sin(fishPhase);
          if (fishJumpY > 0) {
            const fishX = width * 0.68 + Math.cos(fishPhase) * 60;
            const fishY = height * 0.72 - fishJumpY * 160;

            ctx.save();
            ctx.translate(fishX, fishY);
            ctx.rotate(-fishJumpY * 0.6);
            // Big Fish Body
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.ellipse(0, 0, 55, 28, 0, 0, Math.PI * 2);
            ctx.fill();
            // Fish scales highlight
            ctx.fillStyle = '#0284c7';
            ctx.beginPath();
            ctx.arc(-5, -6, 12, 0, Math.PI);
            ctx.fill();
            // Tail Fin
            ctx.fillStyle = '#0284c7';
            ctx.beginPath();
            ctx.moveTo(-50, 0);
            ctx.lineTo(-85, -28 + Math.sin(t * 12) * 8);
            ctx.lineTo(-75, 0);
            ctx.lineTo(-85, 28 + Math.sin(t * 12) * 8);
            ctx.closePath();
            ctx.fill();
            // Eye
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(32, -8, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#000';
            ctx.beginPath();
            ctx.arc(34, -8, 3.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // Water Splashes
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
            for (let s = 0; s < 6; s++) {
              ctx.beginPath();
              ctx.arc(fishX + (s - 3) * 15, height * 0.72 - Math.random() * 20, 5, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        `
      };
    }

    // Scene C: Cat barking / playing / meowing
    if (p.includes("mèo") || p.includes("cat")) {
      return {
        script: "Chú mèo tinh nghịch với bộ lông cam dễ thương đang há to miệng cất tiếng sủa gâu gâu lạ lùng khiến ai cũng ngạc nhiên!",
        code: `
          const t = time;
          // Cozy room / garden background
          const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
          bgGrad.addColorStop(0, '#fef3c7');
          bgGrad.addColorStop(0.65, '#fde68a');
          bgGrad.addColorStop(1, '#ca8a04');
          ctx.fillStyle = bgGrad;
          ctx.fillRect(0, 0, width, height);

          // Wooden floor
          ctx.fillStyle = '#b45309';
          ctx.fillRect(0, height * 0.7, width, height * 0.3);
          for (let i = 0; i < 6; i++) {
            ctx.fillStyle = '#92400e';
            ctx.fillRect(0, height * 0.7 + i * 50, width, 3);
          }

          // Cat position with bouncy animation
          const catX = width / 2 + Math.sin(t * 3) * 20;
          const catY = height * 0.65 + Math.abs(Math.sin(t * 4)) * 15;

          ctx.save();
          ctx.translate(catX, catY);

          // Cat Body (Ginger / Orange Tabby)
          ctx.fillStyle = '#ea580c';
          ctx.beginPath();
          ctx.ellipse(0, 0, 70, 50, 0, 0, Math.PI * 2);
          ctx.fill();

          // Stripes on body
          ctx.fillStyle = '#c2410c';
          ctx.beginPath();
          ctx.ellipse(-15, -10, 10, 25, 0.2, 0, Math.PI * 2);
          ctx.ellipse(15, -10, 10, 25, -0.2, 0, Math.PI * 2);
          ctx.fill();

          // Cat Head
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.arc(0, -60, 48, 0, Math.PI * 2);
          ctx.fill();

          // Pointed Ears
          // Left Ear
          ctx.fillStyle = '#ea580c';
          ctx.beginPath();
          ctx.moveTo(-40, -85);
          ctx.lineTo(-20, -135);
          ctx.lineTo(-2, -95);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fbcfe8'; // Inner pink
          ctx.beginPath();
          ctx.moveTo(-35, -88);
          ctx.lineTo(-20, -125);
          ctx.lineTo(-8, -95);
          ctx.closePath();
          ctx.fill();

          // Right Ear
          ctx.fillStyle = '#ea580c';
          ctx.beginPath();
          ctx.moveTo(40, -85);
          ctx.lineTo(20, -135);
          ctx.lineTo(2, -95);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fbcfe8'; // Inner pink
          ctx.beginPath();
          ctx.moveTo(35, -88);
          ctx.lineTo(20, -125);
          ctx.lineTo(8, -95);
          ctx.closePath();
          ctx.fill();

          // Big Cute Cat Eyes
          ctx.fillStyle = '#22c55e'; // Emerald green cat eyes
          ctx.beginPath();
          ctx.ellipse(-20, -65, 14, 18, 0, 0, Math.PI * 2);
          ctx.ellipse(20, -65, 14, 18, 0, 0, Math.PI * 2);
          ctx.fill();

          // Slit pupils with dynamic blink
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.ellipse(-20, -65, 5, 16, 0, 0, Math.PI * 2);
          ctx.ellipse(20, -65, 5, 16, 0, 0, Math.PI * 2);
          ctx.fill();

          // Eye highlights
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(-23, -70, 4, 0, Math.PI * 2);
          ctx.arc(17, -70, 4, 0, Math.PI * 2);
          ctx.fill();

          // Pink Nose
          ctx.fillStyle = '#f43f5e';
          ctx.beginPath();
          ctx.moveTo(0, -48);
          ctx.lineTo(-8, -55);
          ctx.lineTo(8, -55);
          ctx.closePath();
          ctx.fill();

          // Animated Barking / Meowing Mouth
          const mouthOpen = Math.max(0, Math.sin(t * 6));
          ctx.fillStyle = '#991b1b';
          ctx.beginPath();
          ctx.ellipse(0, -35 + mouthOpen * 10, 16, 8 + mouthOpen * 16, 0, 0, Math.PI * 2);
          ctx.fill();
          // Tongue
          if (mouthOpen > 0.3) {
            ctx.fillStyle = '#fb7185';
            ctx.beginPath();
            ctx.arc(0, -30 + mouthOpen * 12, 10, 0, Math.PI);
            ctx.fill();
          }

          // Cat Whiskers
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 3;
          ctx.beginPath();
          // Left whiskers
          ctx.moveTo(-15, -45); ctx.lineTo(-75, -55 + Math.sin(t * 5) * 5);
          ctx.moveTo(-15, -40); ctx.lineTo(-70, -35);
          // Right whiskers
          ctx.moveTo(15, -45); ctx.lineTo(75, -55 + Math.sin(t * 5) * 5);
          ctx.moveTo(15, -40); ctx.lineTo(70, -35);
          ctx.stroke();

          // Paws
          ctx.fillStyle = '#fff'; // White socks paws
          ctx.beginPath();
          ctx.ellipse(-35, 45, 18, 12, 0, 0, Math.PI * 2);
          ctx.ellipse(35, 45, 18, 12, 0, 0, Math.PI * 2);
          ctx.fill();

          // Long Swishing Tail
          ctx.strokeStyle = '#ea580c';
          ctx.lineWidth = 14;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-65, 10);
          ctx.quadraticCurveTo(-110, -20 + Math.sin(t * 4) * 30, -95, -70);
          ctx.stroke();

          // Barking Sound Bubble
          if (Math.sin(t * 5) > 0) {
            ctx.fillStyle = '#ef4444';
            ctx.font = 'bold 36px Arial';
            ctx.fillText('GÂU! GÂU!', 60, -110);
            ctx.fillStyle = '#fbbf24';
            ctx.font = 'bold 24px Arial';
            ctx.fillText('(Meo meo~)', 65, -80);
          }

          ctx.restore();
        `
      };
    }

    // Default dynamic scene matching general action
    return {
      script: `Cảnh tượng kỳ thú: "${prompt}" được tính toán và diễn hoạt theo thời gian thực!`,
      code: `
        const t = time;
        // Vibrant sky
        const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
        skyGrad.addColorStop(0, '#1e1b4b');
        skyGrad.addColorStop(0.5, '#4338ca');
        skyGrad.addColorStop(1, '#065f46');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, width, height);

        // Animated particles / stars
        ctx.fillStyle = '#fde047';
        for (let i = 0; i < 30; i++) {
          const px = (i * 97 + t * 40) % width;
          const py = (i * 123 + Math.sin(t + i) * 30) % (height * 0.6);
          ctx.beginPath();
          ctx.arc(px, py, (i % 3) + 2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Center active actor element
        const cx = width / 2 + Math.sin(t * 2) * 60;
        const cy = height * 0.55 + Math.cos(t * 3) * 30;

        ctx.save();
        ctx.translate(cx, cy);

        // Dynamic creature / mascot
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(0, 0, 65, 0, Math.PI * 2);
        ctx.fill();

        // Eyes
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(-22, -15, 16, 0, Math.PI * 2);
        ctx.arc(22, -15, 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-20 + Math.sin(t * 3) * 4, -15, 8, 0, Math.PI * 2);
        ctx.arc(24 + Math.sin(t * 3) * 4, -15, 8, 0, Math.PI * 2);
        ctx.fill();

        // Smile
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 10, 30, 0.2, Math.PI - 0.2);
        ctx.stroke();

        ctx.restore();
      `
    };
  },

  // Helper: Safely converts generated code string into executable Function
  parseCodeToFunction(code) {
    if (!code) throw new Error("Mã vẽ trống");
    let cleaned = code.trim();
    // remove markdown ```javascript or ```json or ```
    cleaned = cleaned.replace(/^```[a-z]*\s*/gi, '').replace(/\s*```$/gi, '').trim();

    // Check if it's a full function declaration: function(ctx, width, height, time) { ... }
    if (/^function\s*\(/.test(cleaned)) {
      try {
        return eval('(' + cleaned + ')');
      } catch (e) {
        const match = cleaned.match(/^function\s*\([^)]*\)\s*\{([\s\S]*)\}$/);
        if (match) {
          return new Function('ctx', 'width', 'height', 'time', match[1]);
        }
      }
    }

    // Check if arrow function: (ctx, width, height, time) => { ... }
    if (/^\(?ctx,\s*width,\s*height,\s*time\)?\s*=>/.test(cleaned)) {
      try {
        return eval('(' + cleaned + ')');
      } catch (e) {}
    }

    // Default: statements inside function(ctx, width, height, time)
    return new Function('ctx', 'width', 'height', 'time', cleaned);
  }
};
