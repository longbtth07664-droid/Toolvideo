/**
 * Procedural Dynamic Animation Engine
 * Automatically draws and animates Vehicles, Boats, Spaceships, Quadruped Pets,
 * and Humanoid characters on procedural ocean, space, highway, and nature terrains.
 */
class AnimationEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    this.width = 720;
    this.height = 1280;
    this.canvas.width = this.width;
    this.canvas.height = this.height;

    this.isRunning = false;
    this.time = 0;
    this.deltaTime = 0;
    this.lastTimestamp = 0;

    // Active Entity / Actor: 'human', 'car', 'boat', 'spaceship', 'pet'
    this.actorType = 'human';
    this.action = 'walk'; // 'walk', 'run', 'idle', 'bounce', 'fast'
    this.moveSpeed = 1.0;
    this.actorColor = '#ef4444'; // main color of car / boat / ship / shirt

    // Environment: 'highway', 'ocean', 'space', 'nature', 'snow'
    this.environmentType = 'highway';
    this.weather = 'none'; // 'none', 'rain', 'snow', 'leaves', 'meteors'

    // Humanoid Config (if actor is human)
    this.characterConfig = { ...PRESETS.characters.chibi_boy };
    this.customAvatarImage = null;

    // Custom Dynamic Code Synthesizer
    this.customDrawFunction = null;
    // Chế độ vẽ Stickman theo lược đồ JSON (không dùng eval/new Function)
    this.stickmanScene = null;
    this.prevStickmanScene = null;
    this.sceneElapsed = 0;
    this.prevSceneElapsed = 0;

    // Subtitles
    this.subtitleConfig = { ...PRESETS.subtitleStyles.tiktok };
    this.currentText = "";
    this.activeWordIndex = -1;
    this.subtitleWords = [];

    // Audio & Lip-sync
    this.speechVolume = 0;
    this.mouthOpen = 0;

    // Wheel rotation & wave state
    this.wheelRotation = 0;
    this.walkCycle = 0;
    this.bgOffsetFar = 0;
    this.bgOffsetMid = 0;
    this.bgOffsetNear = 0;

    // Particles (exhaust, water splash, weather)
    this.particles = [];
    this.weatherParticles = [];
    this.initWeatherParticles();

    // Scene transition flash
    this.transitionAlpha = 0;
    this.blinkTimer = 0;
    this.isBlinking = false;
  }

  initWeatherParticles() {
    this.weatherParticles = [];
    for (let i = 0; i < 50; i++) {
      this.weatherParticles.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        size: Math.random() * 4 + 2,
        speedY: Math.random() * 120 + 80,
        speedX: (Math.random() - 0.5) * 40,
        swayOffset: Math.random() * Math.PI * 2
      });
    }
  }

  setActor(type, color = '#ef4444') {
    this.actorType = type;
    if (color) this.actorColor = color;
  }

  setEnvironment(env, weather = 'none') {
    this.environmentType = env;
    this.weather = weather;
  }

  setCharacter(charPresetKey) {
    if (PRESETS.characters[charPresetKey]) {
      this.characterConfig = { ...PRESETS.characters[charPresetKey] };
    }
  }

  setCustomAvatar(img) {
    this.customAvatarImage = img;
  }

  setCustomDrawFunction(fn) {
    this.customDrawFunction = fn;
    if (fn) this.stickmanScene = null;
  }

  /** Gán cảnh Stickman chuẩn JSON để Engine vẽ bằng thư viện StickmanLib */
  setStickmanScene(scene) {
    if (this.stickmanScene && scene && this.stickmanScene !== scene) {
      this.prevStickmanScene = this.stickmanScene;
      this.prevSceneElapsed = this.sceneElapsed;
      this.transitionAlpha = 0.85;
    }
    this.stickmanScene = scene || null;
    this.sceneElapsed = 0;
    if (scene) {
      this.customDrawFunction = null;
      this.setSubtitleText(scene.narration || scene.text || "", -1);
    }
  }

  setSubtitleText(text, activeWordIdx = -1) {
    this.currentText = text;
    this.activeWordIndex = activeWordIdx;
    this.subtitleWords = text ? text.split(/\s+/) : [];
  }

  setSubtitleStyle(styleKey) {
    if (PRESETS && PRESETS.subtitleStyles && PRESETS.subtitleStyles[styleKey]) {
      this.subtitleConfig = { ...this.subtitleConfig, ...PRESETS.subtitleStyles[styleKey] };
    }
  }

  setSubtitleFontSize(size) {
    if (this.subtitleConfig) {
      this.subtitleConfig.fontSize = parseInt(size, 10);
    }
  }

  setSubtitlePosition(yPos) {
    if (this.subtitleConfig) {
      this.subtitleConfig.yPos = parseFloat(yPos);
    }
  }

  transitionToScene(scene) {
    if (!scene) return;
    this.transitionAlpha = 0.75;
    if (scene.layout || scene.narration !== undefined) {
      this.setStickmanScene(scene);
      return;
    }
    this.stickmanScene = null;
    if (scene.actor) this.actorType = scene.actor;
    if (scene.actorColor) this.actorColor = scene.actorColor;
    if (scene.env) this.environmentType = scene.env;
    if (scene.weather) this.weather = scene.weather;
    this.action = scene.action || 'walk';
    this.moveSpeed = scene.speed || 1.0;
    this.setSubtitleText(scene.text || "", -1);
  }

  setSpeechVolume(vol) {
    this.speechVolume = Math.min(Math.max(vol, 0), 1.0);
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastTimestamp = performance.now();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  stop() {
    this.isRunning = false;
  }

  loop(timestamp) {
    if (!this.isRunning) return;
    this.deltaTime = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    this.time += this.deltaTime;
    this.sceneElapsed += this.deltaTime;

    this.update();
    this.render();

    requestAnimationFrame(this.loop);
  }

  update() {
    const speed = this.moveSpeed;

    // Spin wheels and walk cycles
    this.wheelRotation += this.deltaTime * 18 * speed;
    this.walkCycle += this.deltaTime * 4 * speed;

    // Parallax scrolling offsets
    const scrollAmount = (this.action === 'run' || this.actorType === 'car' ? 8 : 3.5) * speed;
    this.bgOffsetFar = (this.bgOffsetFar + scrollAmount * 0.3) % this.width;
    this.bgOffsetMid = (this.bgOffsetMid + scrollAmount * 1.0) % this.width;
    this.bgOffsetNear = (this.bgOffsetNear + scrollAmount * 3.0) % this.width;

    // Eye blinking
    this.blinkTimer += this.deltaTime;
    if (this.blinkTimer > 3.5) {
      this.isBlinking = true;
      if (this.blinkTimer > 3.65) {
        this.isBlinking = false;
        this.blinkTimer = 0;
      }
    }

    // Mouth animation for speaker
    const targetMouth = (this.speechVolume > 0.05)
      ? Math.min(1.0, this.speechVolume * 2.2 + Math.sin(this.time * 18) * 0.3)
      : 0;
    this.mouthOpen += (targetMouth - this.mouthOpen) * 0.35;

    // Fade transition
    if (this.transitionAlpha > 0) {
      this.transitionAlpha = Math.max(0, this.transitionAlpha - this.deltaTime * 2.8);
    }

    // Weather particles
    for (let wp of this.weatherParticles) {
      wp.y += wp.speedY * this.deltaTime * (this.weather === 'rain' ? 3.5 : 1.0);
      wp.x += Math.sin(this.time * 2 + wp.swayOffset) * 1.5 + wp.speedX * this.deltaTime;
      if (wp.y > this.height) {
        wp.y = -10;
        wp.x = Math.random() * this.width;
      }
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (this.stickmanScene && window.StickmanLib) {
      window.StickmanLib.renderScene(ctx, this.width, this.height, this.stickmanScene, this.time, {
        sceneTime: this.sceneElapsed,
        mouthOpen: this.mouthOpen
      });
      // Chuyển cảnh cross-fade mượt giữa cảnh cũ và cảnh mới
      if (this.prevStickmanScene && this.transitionAlpha > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.transitionAlpha);
        window.StickmanLib.renderScene(ctx, this.width, this.height, this.prevStickmanScene, this.time, {
          sceneTime: this.prevSceneElapsed,
          mouthOpen: 0
        });
        ctx.restore();
      }
    } else if (this.customDrawFunction) {
      try {
        this.customDrawFunction(ctx, this.width, this.height, this.time);
      } catch (err) {
        console.warn("Lỗi render custom canvas:", err);
      }
    } else {
      // 1. Draw Environment Terrain (Ocean, Space, Highway, Nature, Snow)
      this.drawEnvironment(ctx);

      // 2. Draw Weather (Rain, Snow, Meteors)
      this.drawWeather(ctx);

      // 3. Draw Active Actor (Car, Boat, Spaceship, Pet, or Human)
      this.drawActor(ctx);
    }

    // 4. Draw TikTok Karaoke Subtitles
    this.drawSubtitles(ctx);

    // 5. Scene Transition Flash (chỉ dùng cho chế độ cũ, chế độ Stickman dùng cross-fade)
    if (this.transitionAlpha > 0 && !this.stickmanScene) {
      ctx.fillStyle = `rgba(15, 23, 42, ${this.transitionAlpha})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }

  /* ================= 1. PROCEDURAL ENVIRONMENTS ================= */
  drawEnvironment(ctx) {
    const env = this.environmentType;

    if (env === 'ocean') {
      this.drawOceanEnvironment(ctx);
    } else if (env === 'space') {
      this.drawSpaceEnvironment(ctx);
    } else if (env === 'nature') {
      this.drawNatureEnvironment(ctx);
    } else if (env === 'snow') {
      this.drawSnowEnvironment(ctx);
    } else {
      this.drawHighwayEnvironment(ctx); // default
    }
  }

  // Ocean Environment with procedural animated wave meshes
  drawOceanEnvironment(ctx) {
    // Sunset / Sea sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, this.height * 0.65);
    skyGrad.addColorStop(0, "#7c2d12");
    skyGrad.addColorStop(0.5, "#ea580c");
    skyGrad.addColorStop(1, "#fde047");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, this.width, this.height * 0.65);

    // Giant Golden Sun on horizon
    ctx.save();
    ctx.fillStyle = "#fffbeb";
    ctx.shadowColor = "#fde047";
    ctx.shadowBlur = 45;
    ctx.beginPath();
    ctx.arc(this.width * 0.5, this.height * 0.5, 80, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Ocean water base
    const waterBaseY = this.height * 0.62;
    const waterGrad = ctx.createLinearGradient(0, waterBaseY, 0, this.height);
    waterGrad.addColorStop(0, "#0369a1");
    waterGrad.addColorStop(0.5, "#075985");
    waterGrad.addColorStop(1, "#0c4a6e");
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, waterBaseY, this.width, this.height - waterBaseY);

    // Animated Ocean Sine Waves (Back Layer)
    ctx.fillStyle = "rgba(2, 132, 199, 0.7)";
    this.drawSineWaveMesh(ctx, waterBaseY - 15, 14, 0.015, this.time * 2.5);

    // Animated Ocean Sine Waves (Front Layer with white foam)
    ctx.fillStyle = "#0284c7";
    this.drawSineWaveMesh(ctx, waterBaseY + 20, 18, 0.012, this.time * 3.5);

    // Wave foam highlights
    ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= this.width; x += 10) {
      const y = (waterBaseY + 20) + Math.sin(x * 0.012 + this.time * 3.5) * 18;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  drawSineWaveMesh(ctx, baseY, amplitude, freq, timeOffset) {
    ctx.beginPath();
    ctx.moveTo(0, this.height);
    for (let x = 0; x <= this.width; x += 10) {
      const y = baseY + Math.sin(x * freq + timeOffset) * amplitude;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(this.width, this.height);
    ctx.closePath();
    ctx.fill();
  }

  // Deep Space Environment
  drawSpaceEnvironment(ctx) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, this.height);
    skyGrad.addColorStop(0, "#020617");
    skyGrad.addColorStop(0.5, "#1e1035");
    skyGrad.addColorStop(1, "#0f172a");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Nebula glow
    ctx.save();
    const nebula = ctx.createRadialGradient(this.width * 0.3, this.height * 0.4, 20, this.width * 0.3, this.height * 0.4, 260);
    nebula.addColorStop(0, "rgba(168, 85, 247, 0.35)");
    nebula.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.restore();

    // Orbiting Ringed Planet
    ctx.save();
    ctx.fillStyle = "#818cf8";
    ctx.shadowColor = "#6366f1";
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.arc(this.width * 0.7, this.height * 0.28, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(224, 231, 255, 0.6)";
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.ellipse(this.width * 0.7, this.height * 0.28, 120, 24, -0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Moving high-speed stars
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 60; i++) {
      const sx = (i * 97 - this.bgOffsetMid * 1.5) % this.width;
      const actualX = sx < 0 ? sx + this.width : sx;
      const sy = (i * 47) % this.height;
      const size = (i % 3 === 0) ? 3 : 1.5;
      ctx.fillRect(actualX, sy, size, size);
    }
  }

  // Highway / City Road Environment
  drawHighwayEnvironment(ctx) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, this.height * 0.7);
    skyGrad.addColorStop(0, "#090d16");
    skyGrad.addColorStop(1, "#1e1b4b");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, this.width, this.height * 0.7);

    // City silhouette with lit windows
    ctx.fillStyle = "#0f172a";
    this.drawCitySilhouette(ctx, this.bgOffsetFar, this.height * 0.45, 80, 160);
    ctx.fillStyle = "#1e293b";
    this.drawCitySilhouette(ctx, this.bgOffsetMid, this.height * 0.58, 100, 240, true);

    // Asphalt Highway
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, this.height * 0.7, this.width, this.height * 0.3);

    // Moving highway dashed lines
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 10;
    ctx.setLineDash([50, 40]);
    ctx.lineDashOffset = this.bgOffsetNear * 1.8;
    ctx.beginPath();
    ctx.moveTo(0, this.height * 0.84);
    ctx.lineTo(this.width, this.height * 0.84);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawCitySilhouette(ctx, offset, baseY, minW, maxH, hasWindows = false) {
    const widths = [85, 110, 70, 130, 95, 80, 120];
    const heights = [190, 260, 150, 310, 220, 180, 290];
    let curX = -offset;
    while (curX < this.width + 150) {
      for (let i = 0; i < widths.length; i++) {
        const w = widths[i];
        const h = heights[i];
        ctx.fillRect(curX, baseY - h, w - 4, h + 300);
        if (hasWindows) {
          ctx.fillStyle = "#38bdf8";
          for (let wy = baseY - h + 20; wy < baseY; wy += 32) {
            for (let wx = curX + 12; wx < curX + w - 16; wx += 24) {
              if ((wx + wy) % 5 === 0) ctx.fillRect(wx, wy, 8, 12);
            }
          }
          ctx.fillStyle = "#1e293b";
        }
        curX += w;
        if (curX > this.width + 150) break;
      }
    }
  }

  // Nature / Rolling Hills
  drawNatureEnvironment(ctx) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, this.height * 0.65);
    skyGrad.addColorStop(0, "#38bdf8");
    skyGrad.addColorStop(1, "#bae6fd");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, this.width, this.height * 0.65);

    // Green rolling hills
    ctx.fillStyle = "#16a34a";
    this.drawSineWaveMesh(ctx, this.height * 0.55, 30, 0.008, this.bgOffsetFar * 0.01);
    ctx.fillStyle = "#15803d";
    this.drawSineWaveMesh(ctx, this.height * 0.68, 25, 0.012, this.bgOffsetMid * 0.02);

    // Ground Grass
    ctx.fillStyle = "#166534";
    ctx.fillRect(0, this.height * 0.72, this.width, this.height * 0.28);
  }

  // Snow Environment
  drawSnowEnvironment(ctx) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, this.height * 0.7);
    skyGrad.addColorStop(0, "#0f172a");
    skyGrad.addColorStop(1, "#334155");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, this.width, this.height * 0.7);

    // Snowy Mountains
    ctx.fillStyle = "#475569";
    this.drawCitySilhouette(ctx, this.bgOffsetFar, this.height * 0.5, 120, 220);

    // White snow ground
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(0, this.height * 0.72, this.width, this.height * 0.28);
  }

  /* ================= 2. WEATHER PARTICLES ================= */
  drawWeather(ctx) {
    if (this.weather === 'rain') {
      ctx.strokeStyle = "rgba(147, 197, 253, 0.75)";
      ctx.lineWidth = 2.5;
      for (let p of this.weatherParticles) {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - 12, p.y + 24);
        ctx.stroke();
      }
    } else if (this.weather === 'snow' || this.environmentType === 'snow') {
      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      for (let p of this.weatherParticles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /* ================= 3. PROCEDURAL ACTOR RENDERING ================= */
  drawActor(ctx) {
    const actor = this.actorType;

    if (actor === 'car') {
      this.drawSportsCar(ctx);
    } else if (actor === 'boat') {
      this.drawSailboat(ctx);
    } else if (actor === 'spaceship') {
      this.drawSpaceship(ctx);
    } else if (actor === 'pet') {
      this.drawQuadrupedPet(ctx);
    } else {
      this.drawHumanoid(ctx); // default
    }
  }

  /* --- ENTITY 1: SPORTS CAR (Procedural Automobile) --- */
  drawSportsCar(ctx) {
    const cx = this.width * 0.5;
    const cy = this.height * 0.76;
    const bounce = Math.sin(this.wheelRotation * 1.5) * 3; // suspension vibration

    ctx.save();
    ctx.translate(cx, cy + bounce);

    // Ground Shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.beginPath();
    ctx.ellipse(0, 48, 170, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Exhaust Nitro Flame Particles
    ctx.fillStyle = (Math.random() > 0.5) ? "#f97316" : "#06b6d4";
    ctx.beginPath();
    ctx.moveTo(-140, 24);
    ctx.lineTo(-140 - (Math.random() * 40 + 30), 24 + (Math.random() * 8 - 4));
    ctx.lineTo(-140, 32);
    ctx.closePath();
    ctx.fill();

    // Car Aerodynamic Body (Chassis)
    ctx.fillStyle = this.actorColor;
    ctx.beginPath();
    ctx.moveTo(-130, 36);
    ctx.lineTo(130, 36);
    ctx.quadraticCurveTo(145, 36, 145, 20);
    ctx.lineTo(110, 0); // Hood
    ctx.lineTo(50, -32); // Windshield
    ctx.lineTo(-60, -32); // Roof
    ctx.lineTo(-120, 8); // Rear spoiler slope
    ctx.lineTo(-135, 12);
    ctx.closePath();
    ctx.fill();

    // Tinted Glass Cockpit
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.moveTo(42, -26);
    ctx.lineTo(95, 0);
    ctx.lineTo(-50, 0);
    ctx.lineTo(-50, -26);
    ctx.closePath();
    ctx.fill();

    // Rear Spoiler Wing
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-135, -4, 25, 6);
    ctx.fillRect(-125, 2, 8, 14);

    // Glowing Headlight
    ctx.fillStyle = "#fef08a";
    ctx.shadowColor = "#facc15";
    ctx.shadowBlur = 20;
    ctx.fillRect(134, 12, 10, 12);
    ctx.shadowBlur = 0;

    // Headlight Light Beam Cone
    const lightBeam = ctx.createLinearGradient(145, 18, 145 + 160, 24);
    lightBeam.addColorStop(0, "rgba(250, 204, 21, 0.5)");
    lightBeam.addColorStop(1, "rgba(250, 204, 21, 0)");
    ctx.fillStyle = lightBeam;
    ctx.beginPath();
    ctx.moveTo(144, 12);
    ctx.lineTo(144 + 180, -10);
    ctx.lineTo(144 + 180, 50);
    ctx.lineTo(144, 24);
    ctx.fill();

    // Front & Rear Wheels (Spinning Rims)
    this.drawCarWheel(ctx, -80, 40, this.wheelRotation);
    this.drawCarWheel(ctx, 80, 40, this.wheelRotation);

    ctx.restore();
  }

  drawCarWheel(ctx, x, y, rot) {
    ctx.save();
    ctx.translate(x, y);

    // Outer Rubber Tire
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();

    // Silver Alloy Rim
    ctx.fillStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();

    // Rotating Spokes
    ctx.rotate(rot);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();
      ctx.rotate(Math.PI / 4);
    }

    ctx.restore();
  }

  /* --- ENTITY 2: SAILBOAT (Procedural Ship on Waves) --- */
  drawSailboat(ctx) {
    const cx = this.width * 0.5;
    const waveY = (this.height * 0.62 + 20) + Math.sin(cx * 0.012 + this.time * 3.5) * 18;
    const waveSlope = Math.cos(cx * 0.012 + this.time * 3.5) * 0.22; // wave tangent tilt

    ctx.save();
    ctx.translate(cx, waveY - 8);
    ctx.rotate(waveSlope);

    // Water Splash Spray at Bow
    ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(75 + Math.random() * 15, 12 + Math.random() * 8, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wooden Boat Hull
    ctx.fillStyle = this.actorColor;
    ctx.beginPath();
    ctx.moveTo(-80, -10);
    ctx.lineTo(85, -10);
    ctx.quadraticCurveTo(80, 25, 30, 32);
    ctx.lineTo(-65, 30);
    ctx.closePath();
    ctx.fill();

    // Mast
    ctx.fillStyle = "#451a03";
    ctx.fillRect(-5, -140, 8, 135);

    // Main Billowing Sail (Canvas White)
    ctx.fillStyle = "#f8fafc";
    ctx.shadowColor = "rgba(0,0,0,0.2)";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(3, -135);
    ctx.quadraticCurveTo(45, -70, 5, -15);
    ctx.lineTo(65, -15);
    ctx.closePath();
    ctx.fill();

    // Front Triangular Jib Sail
    ctx.fillStyle = "#f1f5f9";
    ctx.beginPath();
    ctx.moveTo(3, -125);
    ctx.lineTo(75, -15);
    ctx.quadraticCurveTo(35, -45, 3, -15);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.restore();
  }

  /* --- ENTITY 3: SPACESHIP (Sci-Fi Rocket) --- */
  drawSpaceship(ctx) {
    const cx = this.width * 0.5;
    const floatY = this.height * 0.55 + Math.sin(this.time * 3) * 15;
    const bankTilt = Math.sin(this.time * 2) * 0.08;

    ctx.save();
    ctx.translate(cx, floatY);
    ctx.rotate(bankTilt);

    // Plasma Exhaust Thruster Fire
    const flameLen = Math.random() * 35 + 50;
    const flameGrad = ctx.createLinearGradient(-75, 0, -75 - flameLen, 0);
    flameGrad.addColorStop(0, "#38bdf8");
    flameGrad.addColorStop(0.5, "#818cf8");
    flameGrad.addColorStop(1, "rgba(168, 85, 247, 0)");
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-75, -14);
    ctx.lineTo(-75 - flameLen, 0);
    ctx.lineTo(-75, 14);
    ctx.closePath();
    ctx.fill();

    // Wings (Top & Bottom Delta Wings)
    ctx.fillStyle = "#334155";
    ctx.beginPath();
    ctx.moveTo(-45, -55);
    ctx.lineTo(10, 0);
    ctx.lineTo(-45, 55);
    ctx.lineTo(-70, 40);
    ctx.lineTo(-45, 0);
    ctx.lineTo(-70, -40);
    ctx.closePath();
    ctx.fill();

    // Spaceship Hull
    ctx.fillStyle = this.actorColor;
    ctx.beginPath();
    ctx.moveTo(85, 0); // Nose tip
    ctx.quadraticCurveTo(20, -28, -75, -24);
    ctx.lineTo(-75, 24);
    ctx.quadraticCurveTo(20, 28, 85, 0);
    ctx.closePath();
    ctx.fill();

    // Glowing Cyan Glass Cockpit Canopy
    ctx.fillStyle = "#38bdf8";
    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 15;
    ctx.beginPath();
    ctx.ellipse(25, 0, 28, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.restore();
  }

  /* --- ENTITY 4: QUADRUPED PET (Running Cat / Dog) --- */
  drawQuadrupedPet(ctx) {
    const cx = this.width * 0.5;
    const cy = this.height * 0.74;
    const cycle = this.walkCycle * 2;
    const bounce = Math.abs(Math.sin(cycle)) * 14;

    ctx.save();
    ctx.translate(cx, cy - bounce);

    // Pet Torso
    ctx.fillStyle = this.actorColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, 48, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4 Running Legs (Front & Back swing)
    const frontLegAngle = Math.sin(cycle) * 0.7;
    const backLegAngle = -Math.sin(cycle) * 0.7;

    // Back legs
    this.drawPetLeg(ctx, -26, 12, backLegAngle);
    this.drawPetLeg(ctx, -18, 12, -backLegAngle);

    // Front legs
    this.drawPetLeg(ctx, 24, 12, frontLegAngle);
    this.drawPetLeg(ctx, 32, 12, -frontLegAngle);

    // Wagging Tail
    const tailWag = Math.sin(this.time * 12) * 20;
    ctx.strokeStyle = this.actorColor;
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-45, -5);
    ctx.quadraticCurveTo(-65, -30 + tailWag, -75, -15);
    ctx.stroke();

    // Head
    ctx.fillStyle = this.actorColor;
    ctx.beginPath();
    ctx.arc(42, -26, 26, 0, Math.PI * 2);
    ctx.fill();

    // Ears
    ctx.beginPath();
    ctx.moveTo(35, -48);
    ctx.lineTo(44, -68);
    ctx.lineTo(54, -46);
    ctx.closePath();
    ctx.fill();

    // Eye & Snout
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.arc(52, -28, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(66, -20, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawPetLeg(ctx, hipX, hipY, angle) {
    ctx.save();
    ctx.translate(hipX, hipY);
    ctx.rotate(angle);
    ctx.strokeStyle = this.actorColor;
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 32);
    ctx.stroke();
    ctx.restore();
  }

  /* --- ENTITY 5: HUMANOID BIPED (Rigged Walking/Running Human) --- */
  drawHumanoid(ctx) {
    const char = this.characterConfig;
    const cx = this.width * 0.5;
    const cy = this.height * 0.72;

    ctx.save();
    ctx.translate(cx, cy);

    let legCycle = this.walkCycle;
    let bounce = (this.action === 'run') ? Math.abs(Math.sin(legCycle * 1.5)) * 22 : Math.abs(Math.sin(legCycle)) * 12;
    let tilt = (this.action === 'run') ? 0.22 : Math.sin(legCycle) * 0.05;
    let leftLegAngle = (this.action === 'run') ? Math.sin(legCycle * 1.5) * 1.1 : Math.sin(legCycle) * 0.65;
    let rightLegAngle = -leftLegAngle;
    let leftArmAngle = -leftLegAngle;
    let rightArmAngle = leftLegAngle;

    ctx.translate(0, -bounce);
    ctx.rotate(tilt);

    // Arms, Legs, Torso, Head
    this.drawLimb(ctx, -20, -50, leftArmAngle, 50, 45, char.shirtColor, char.headColor, 14);
    this.drawLeg(ctx, -14, 0, leftLegAngle, 65, 55, char.pantsColor, char.shoeColor);

    // Torso
    ctx.fillStyle = char.shirtColor;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-30, -75, 60, 75, [14, 14, 8, 8]) : ctx.rect(-30, -75, 60, 75);
    ctx.fill();

    this.drawLeg(ctx, 14, 0, rightLegAngle, 65, 55, char.pantsColor, char.shoeColor);
    this.drawLimb(ctx, 20, -50, rightArmAngle, 50, 45, char.shirtColor, char.headColor, 14);

    // Head
    ctx.save();
    ctx.translate(0, -120);
    if (this.customAvatarImage) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(this.customAvatarImage, -52, -52, 104, 104);
      ctx.restore();
    } else {
      ctx.fillStyle = char.headColor;
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.fill();

      // Eyes
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.arc(-16, -6, 6, 0, Math.PI * 2);
      ctx.arc(16, -6, 6, 0, Math.PI * 2);
      ctx.fill();

      // Mouth
      ctx.fillStyle = "#b91c1c";
      const mouthH = 3 + this.mouthOpen * 20;
      ctx.beginPath();
      ctx.ellipse(0, 18, 12, mouthH / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }

  drawLeg(ctx, hipX, hipY, angle, thighLen, shinLen, pantsColor, shoeColor) {
    ctx.save();
    ctx.translate(hipX, hipY);
    ctx.rotate(angle);
    ctx.strokeStyle = pantsColor;
    ctx.lineWidth = 18;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, thighLen + shinLen);
    ctx.stroke();

    ctx.fillStyle = shoeColor;
    ctx.beginPath();
    ctx.ellipse(8, thighLen + shinLen + 4, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawLimb(ctx, shoulderX, shoulderY, angle, upperLen, lowerLen, sleeveColor, skinColor, width) {
    ctx.save();
    ctx.translate(shoulderX, shoulderY);
    ctx.rotate(angle);
    ctx.strokeStyle = sleeveColor;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, upperLen + lowerLen);
    ctx.stroke();
    ctx.restore();
  }

  /* ================= 4. TIKTOK SUBTITLES ================= */
  drawSubtitles(ctx) {
    if (!this.currentText || this.subtitleWords.length === 0) return;

    const style = this.subtitleConfig;
    const posY = this.height * style.yPos;

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `900 ${style.fontSize}px ${style.fontFamily}`;

    const words = this.subtitleWords;
    const maxLineWidth = this.width * 0.85;

    let lines = [];
    let curLine = [];
    let curWidth = 0;

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const metrics = ctx.measureText(w + " ");
      if (curWidth + metrics.width > maxLineWidth && curLine.length > 0) {
        lines.push(curLine);
        curLine = [{ text: w, index: i, width: metrics.width }];
        curWidth = metrics.width;
      } else {
        curLine.push({ text: w, index: i, width: metrics.width });
        curWidth += metrics.width;
      }
    }
    if (curLine.length > 0) lines.push(curLine);

    // Dynamic Subtitle Windowing: Scroll smoothly with active word (never jump to end!)
    if (lines.length > 2) {
      let activeLineIdx = lines.findIndex(l => l.some(item => item.index === this.activeWordIndex));
      if (activeLineIdx === -1) {
        activeLineIdx = this.activeWordIndex <= 0 ? 0 : lines.length - 1;
      }
      let startLine = activeLineIdx;
      if (startLine + 2 > lines.length) {
        startLine = Math.max(0, lines.length - 2);
      }
      lines = lines.slice(startLine, startLine + 2);
    }

    const lineHeight = style.fontSize * 1.35;
    const startY = posY - ((lines.length - 1) * lineHeight) / 2;

    lines.forEach((line, lIdx) => {
      const lineY = startY + lIdx * lineHeight;
      let totalLineWidth = line.reduce((acc, item) => acc + item.width, 0);
      let curX = (this.width - totalLineWidth) / 2;

      line.forEach((item) => {
        const isCurrent = (item.index === this.activeWordIndex);

        ctx.save();
        const wordCenterX = curX + item.width / 2;
        ctx.translate(wordCenterX, lineY);

        if (isCurrent) ctx.scale(1.22, 1.22);

        ctx.lineWidth = style.strokeWidth;
        ctx.strokeStyle = style.strokeColor;
        ctx.lineJoin = "round";
        ctx.strokeText(item.text, 0, 0);

        ctx.fillStyle = isCurrent ? style.highlightColor : style.textColor;
        ctx.fillText(item.text, 0, 0);

        ctx.restore();
        curX += item.width;
      });
    });

    ctx.restore();
  }
}
