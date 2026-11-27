/**
 * Thư viện vẽ Hoạt hình 2D Stickman & Bối cảnh chi tiết nhiều lớp trên Canvas 2D (720x1280).
 * Nâng cấp: Nét cong mềm (bezier/quadratic), cel-shading, bối cảnh chi tiết nhiều lớp,
 * ánh sáng điện ảnh (nắng xiên, đèn tỏa sáng, hạt bụi, vignette), count-up & camera động.
 */
(function (global) {
  const VALID_ACTIONS = ['idle', 'walk', 'talk', 'point', 'surprised', 'sad', 'think', 'run'];
  const VALID_LAYOUTS = ['character_center', 'character_left_text_right', 'big_number', 'compare_two', 'text_only'];
  const VALID_BACKGROUNDS = [
    'plain_color', 'room', 'street', 'office', 'outdoor', 'night',
    'school', 'kitchen', 'hospital', 'market'
  ];
  const VALID_ROLES = ['main', 'mom', 'child', 'two_people'];
  const VALID_PROPS = ['none', 'money', 'receipt', 'rice_bowl', 'book', 'phone', 'clock', 'heart', 'gift'];

  const DEFAULT_BG_COLORS = {
    plain_color: '#f1f5f9',
    room: '#fef3c7',
    street: '#cbd5e1',
    office: '#e0f2fe',
    outdoor: '#bae6fd',
    night: '#0b1120',
    school: '#ecfdf5',
    kitchen: '#ffedd5',
    hospital: '#f0f9ff',
    market: '#fef2f2'
  };

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function easeOutCubic(t) {
    const x = clamp01(t);
    return 1 - Math.pow(1 - x, 3);
  }

  function easeOutBack(t) {
    const x = clamp01(t);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  function isDarkColor(hex) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex || '')) return false;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.45;
  }

  function resolveBgColor(background, bgColor) {
    if (/^#[0-9a-fA-F]{6}$/.test(bgColor || '')) return bgColor;
    return DEFAULT_BG_COLORS[background] || DEFAULT_BG_COLORS.plain_color;
  }

  /** Hiệu ứng số chạy tăng dần (count-up) trong 1.2 giây đầu cảnh */
  function formatCountUpText(rawText, sceneTime) {
    const text = String(rawText || '');
    if (sceneTime >= 1.2) return text;
    const progress = easeOutCubic(sceneTime / 1.2);
    const match = text.match(/(\d[\d.,]*)/);
    if (!match) return text;

    const numToken = match[1];
    const hasDots = numToken.includes('.') && !numToken.includes(',');
    const targetNum = parseInt(numToken.replace(/[.,]/g, ''), 10);
    if (isNaN(targetNum) || targetNum <= 1) return text;

    const currentNum = Math.round(targetNum * progress);
    const formatted = hasDots ? currentNum.toLocaleString('vi-VN') : String(currentNum);
    return text.replace(numToken, formatted);
  }

  function wrapText(ctx, text, maxWidth) {
    if (!text) return [];
    const words = String(text).trim().split(/\s+/);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const test = current ? current + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = words[i];
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  /** Vẽ luồng ánh sáng xiên ấm áp (tạo chất lượng phim hoạt hình) */
  function drawSunbeams(ctx, startX, startY, width, height, color = 'rgba(254, 240, 138, 0.18)') {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(startX + 160, startY);
    ctx.lineTo(startX + 390, height * 0.85);
    ctx.lineTo(startX + 80, height * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /** Vẽ các hạt bụi ánh nắng / đom đóm bay nhẹ */
  function drawFloatingParticles(ctx, width, height, time, darkBg) {
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const px = ((i * 97 + time * (10 + (i % 4) * 5)) % (width + 40)) - 20;
      const py = 120 + ((i * 73 + Math.sin(time * 1.4 + i) * 35) % (height * 0.65));
      const r = 2 + (i % 3);
      const alpha = 0.2 + 0.25 * Math.abs(Math.sin(time * 1.8 + i));
      ctx.fillStyle = darkBg ? `rgba(253, 224, 71, ${alpha})` : `rgba(255, 255, 255, ${alpha + 0.15})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Vẽ lớp phủ tối nhẹ 4 góc (cinematic vignette) */
  function drawVignette(ctx, width, height) {
    ctx.save();
    const grad = ctx.createRadialGradient(
      width / 2, height * 0.45, width * 0.3,
      width / 2, height * 0.5, width * 0.95
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(15,23,42,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  /**
   * Vẽ bối cảnh hoạt hình 2D chi tiết nhiều lớp theo loại background.
   */
  function drawBackground(ctx, width, height, background, bgColor, time) {
    const bgType = VALID_BACKGROUNDS.includes(background) ? background : 'plain_color';
    const baseColor = resolveBgColor(bgType, bgColor);
    const dark = bgType === 'night' || isDarkColor(baseColor);
    const floorY = height * 0.74;

    // Lớp nền trời/tường gradient có chiều sâu
    const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
    wallGrad.addColorStop(0, baseColor);
    wallGrad.addColorStop(1, dark ? '#1e293b' : '#ffffff');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, width, floorY);

    if (bgType === 'plain_color') {
      ctx.fillStyle = dark ? '#0f172a' : '#e2e8f0';
      ctx.fillRect(0, floorY, width, height - floorY);
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.12)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, floorY); ctx.lineTo(width, floorY); ctx.stroke();
    } else if (bgType === 'kitchen') {
      // Tường gạch bếp nhẹ
      ctx.strokeStyle = 'rgba(194, 65, 12, 0.08)';
      ctx.lineWidth = 2;
      for (let y = 140; y < floorY; y += 45) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
      }
      // Sàn gỗ ấm
      const floorGrad = ctx.createLinearGradient(0, floorY, 0, height);
      floorGrad.addColorStop(0, '#fed7aa');
      floorGrad.addColorStop(1, '#fdba74');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, floorY, width, height - floorY);

      // Cửa sổ nắng sớm
      ctx.fillStyle = '#bae6fd';
      drawRoundedRect(ctx, 48, 175, 165, 175, 12);
      ctx.fill();
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(130, 175); ctx.lineTo(130, 350);
      ctx.moveTo(48, 262); ctx.lineTo(213, 262);
      ctx.stroke();
      drawSunbeams(ctx, 48, 175, width, height, 'rgba(254, 243, 199, 0.28)');

      // Tủ bếp trên & dưới bên phải
      ctx.fillStyle = '#ea580c';
      drawRoundedRect(ctx, 390, 170, 280, 110, 10);
      ctx.fill();
      ctx.strokeStyle = '#9a3412'; ctx.lineWidth = 4; ctx.stroke();

      // Kệ bếp & mặt bàn
      ctx.fillStyle = '#f97316';
      ctx.fillRect(360, floorY - 140, 330, 140);
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(350, floorY - 148, 350, 16);

      // Nồi đang nấu có hơi nước bay lên
      ctx.fillStyle = '#64748b';
      drawRoundedRect(ctx, 450, floorY - 196, 86, 48, 8);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.fillRect(444, floorY - 204, 98, 10);

      for (let s = 0; s < 3; s++) {
        const sy = floorY - 220 - ((time * 35 + s * 22) % 55);
        const sx = 475 + s * 18 + Math.sin(time * 3 + s) * 6;
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + 8, sy - 12, sx, sy - 24);
        ctx.stroke();
      }
    } else if (bgType === 'room') {
      // Sàn gỗ + thảm tròn
      ctx.fillStyle = '#d97706';
      ctx.fillRect(0, floorY, width, height - floorY);
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.ellipse(width * 0.5, floorY + 75, 250, 42, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cửa sổ & rèm
      ctx.fillStyle = '#bae6fd';
      drawRoundedRect(ctx, 56, 170, 180, 200, 12);
      ctx.fill();
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 7; ctx.stroke();
      drawSunbeams(ctx, 56, 170, width, height, 'rgba(254, 240, 138, 0.22)');

      // Tranh treo tường + đồng hồ
      ctx.fillStyle = '#ffffff';
      drawRoundedRect(ctx, 320, 195, 150, 110, 8);
      ctx.fill();
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 5; ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(334, 209, 122, 82);
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.moveTo(334, 291); ctx.lineTo(385, 240); ctx.lineTo(456, 291); ctx.fill();

      // Đèn bàn ấm bên phải
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(width * 0.84, floorY - 120, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.fillRect(width * 0.84 - 5, floorY - 110, 10, 110);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(width * 0.84 - 30, floorY - 105);
      ctx.lineTo(width * 0.84 + 30, floorY - 105);
      ctx.lineTo(width * 0.84 + 18, floorY - 145);
      ctx.lineTo(width * 0.84 - 18, floorY - 145);
      ctx.closePath();
      ctx.fill();
    } else if (bgType === 'street') {
      // Mây trời
      const cloudX = ((time * 18) % (width + 200)) - 100;
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.arc(cloudX, 160, 26, 0, Math.PI * 2);
      ctx.arc(cloudX + 28, 152, 32, 0, Math.PI * 2);
      ctx.arc(cloudX + 58, 162, 24, 0, Math.PI * 2);
      ctx.fill();

      // Dãy nhà nhiều tầng có cửa sổ
      const buildings = [
        { x: 20, w: 120, h: 250, c: '#94a3b8' },
        { x: 155, w: 145, h: 320, c: '#64748b' },
        { x: 480, w: 130, h: 280, c: '#94a3b8' },
        { x: 620, w: 95, h: 210, c: '#64748b' }
      ];
      buildings.forEach(b => {
        ctx.fillStyle = b.c;
        ctx.fillRect(b.x, floorY - b.h, b.w, b.h - 14);
        ctx.fillStyle = '#e2e8f0';
        for (let wy = floorY - b.h + 24; wy < floorY - 50; wy += 38) {
          for (let wx = b.x + 18; wx < b.x + b.w - 22; wx += 32) {
            ctx.fillRect(wx, wy, 18, 22);
          }
        }
      });

      // Cây xanh ven đường
      ctx.fillStyle = '#78350f';
      ctx.fillRect(355, floorY - 95, 16, 85);
      ctx.fillStyle = '#22c55e';
      ctx.beginPath(); ctx.arc(363, floorY - 115, 44, 0, Math.PI * 2); ctx.fill();

      // Vỉa hè & mặt đường
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, floorY - 16, width, 16);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, floorY, width, height - floorY);

      const dashOffset = (time * 75) % 120;
      ctx.fillStyle = '#f8fafc';
      for (let x = -120 + dashOffset; x < width; x += 120) {
        ctx.fillRect(x, floorY + 72, 66, 12);
      }
    } else if (bgType === 'office') {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, floorY, width, height - floorY);

      // Bảng trắng + biểu đồ
      ctx.fillStyle = '#ffffff';
      drawRoundedRect(ctx, width * 0.50, 165, 290, 170, 12);
      ctx.fill();
      ctx.strokeStyle = '#475569'; ctx.lineWidth = 6; ctx.stroke();

      ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(width * 0.54, 300);
      ctx.lineTo(width * 0.62, 255);
      ctx.lineTo(width * 0.70, 272);
      ctx.lineTo(width * 0.84, 200);
      ctx.stroke();

      // Bàn & Laptop
      ctx.fillStyle = '#64748b';
      ctx.fillRect(width * 0.56, floorY - 90, 230, 14);
      ctx.fillRect(width * 0.59, floorY - 76, 12, 76);
      ctx.fillRect(width * 0.84, floorY - 76, 12, 76);
      ctx.fillStyle = '#1e293b';
      drawRoundedRect(ctx, width * 0.68, floorY - 140, 82, 50, 5);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(width * 0.68 + 6, floorY - 134, 70, 38);
    } else if (bgType === 'outdoor') {
      // Đồi xa + đồi gần
      ctx.fillStyle = '#86efac';
      ctx.beginPath();
      ctx.ellipse(width * 0.3, floorY + 10, 340, 110, 0, Math.PI, Math.PI * 2);
      ctx.ellipse(width * 0.8, floorY + 10, 320, 95, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#4ade80';
      ctx.fillRect(0, floorY, width, height - floorY);

      // Mặt trời tỏa nắng
      ctx.fillStyle = 'rgba(253, 224, 71, 0.3)';
      ctx.beginPath(); ctx.arc(width * 0.82, 165, 68, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(width * 0.82, 165, 42, 0, Math.PI * 2); ctx.fill();

      const cloudX = ((time * 24) % (width + 200)) - 100;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.arc(cloudX, 175, 28, 0, Math.PI * 2);
      ctx.arc(cloudX + 28, 167, 34, 0, Math.PI * 2);
      ctx.arc(cloudX + 60, 177, 26, 0, Math.PI * 2);
      ctx.fill();

      // Cây bên phải
      ctx.fillStyle = '#78350f';
      ctx.fillRect(width * 0.84, floorY - 140, 22, 140);
      ctx.fillStyle = '#16a34a';
      ctx.beginPath(); ctx.arc(width * 0.84 + 11, floorY - 165, 62, 0, Math.PI * 2); ctx.fill();
    } else if (bgType === 'night') {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, floorY, width, height - floorY);

      const stars = [[90, 140], [210, 190], [340, 120], [490, 210], [630, 150], [140, 290], [580, 310]];
      stars.forEach(([sx, sy], idx) => {
        const alpha = 0.4 + 0.55 * Math.abs(Math.sin(time * 2.2 + idx));
        ctx.fillStyle = `rgba(248, 250, 252, ${alpha.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(sx, sy, 3.5, 0, Math.PI * 2); ctx.fill();
      });

      // Trăng sáng có quầng
      ctx.fillStyle = 'rgba(253, 230, 138, 0.16)';
      ctx.beginPath(); ctx.arc(width * 0.82, 165, 62, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.arc(width * 0.82, 165, 36, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = baseColor;
      ctx.beginPath(); ctx.arc(width * 0.82 - 14, 157, 32, 0, Math.PI * 2); ctx.fill();

      // Đèn đường vàng ban đêm
      ctx.fillStyle = '#475569';
      ctx.fillRect(width * 0.12, floorY - 260, 10, 260);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
      ctx.beginPath();
      ctx.moveTo(width * 0.12 + 5, floorY - 260);
      ctx.lineTo(width * 0.12 + 120, floorY);
      ctx.lineTo(width * 0.12 - 90, floorY);
      ctx.closePath();
      ctx.fill();
    } else if (bgType === 'school') {
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(0, floorY, width, height - floorY);
      ctx.fillStyle = '#065f46';
      drawRoundedRect(ctx, 75, 160, width - 150, 195, 10);
      ctx.fill();
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 8; ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TRI THỨC LÀ TƯƠNG LAI', width / 2, 258);

      // Bàn học
      ctx.fillStyle = '#b45309';
      ctx.fillRect(width * 0.58, floorY - 82, 190, 14);
      ctx.fillRect(width * 0.61, floorY - 68, 12, 68);
      ctx.fillRect(width * 0.81, floorY - 68, 12, 68);
    } else if (bgType === 'hospital') {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, floorY, width, height - floorY);
      ctx.fillStyle = '#ffffff';
      drawRoundedRect(ctx, width * 0.72, 175, 115, 115, 18);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(width * 0.72 + 46, 198, 22, 68);
      ctx.fillRect(width * 0.72 + 23, 221, 68, 22);
    } else if (bgType === 'market') {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, floorY, width, height - floorY);
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#ffffff';
        ctx.fillRect(i * (width / 8), 115, width / 8, 46);
      }
      // Quầy hàng
      ctx.fillStyle = '#b45309';
      ctx.fillRect(width * 0.56, floorY - 95, 250, 95);
      ctx.fillStyle = '#22c55e';
      ctx.beginPath(); ctx.arc(width * 0.64, floorY - 105, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.arc(width * 0.71, floorY - 105, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#eab308';
      ctx.beginPath(); ctx.arc(width * 0.78, floorY - 105, 18, 0, Math.PI * 2); ctx.fill();
    }

    // Hạt bụi ánh nắng / đom đóm bay nhẹ trên mọi nền
    drawFloatingParticles(ctx, width, height, time, dark);
  }

  /** Vẽ đạo cụ (prop) chi tiết có viền hoạt hình */
  function drawProp(ctx, prop, x, y, scale, time) {
    if (!prop || prop === 'none') return;
    ctx.save();
    ctx.translate(x, y + Math.sin(time * 3) * 4);
    ctx.scale(scale, scale);

    if (prop === 'money') {
      ctx.fillStyle = '#22c55e';
      drawRoundedRect(ctx, -34, -22, 68, 44, 8);
      ctx.fill();
      ctx.strokeStyle = '#14532d'; ctx.lineWidth = 3.5; ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('₫', 0, 1);
    } else if (prop === 'receipt') {
      ctx.fillStyle = '#ffffff';
      drawRoundedRect(ctx, -24, -34, 48, 68, 6);
      ctx.fill();
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-14, -18, 28, 5);
      ctx.fillRect(-14, -4, 28, 5);
      ctx.fillRect(-14, 10, 20, 5);
    } else if (prop === 'rice_bowl') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, -4, 26, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2563eb';
      ctx.beginPath(); ctx.arc(0, -2, 30, 0, Math.PI); ctx.fill();
      ctx.strokeStyle = '#1e3a8a'; ctx.lineWidth = 3; ctx.stroke();
    } else if (prop === 'book') {
      ctx.fillStyle = '#2563eb';
      drawRoundedRect(ctx, -26, -32, 52, 64, 6);
      ctx.fill();
      ctx.strokeStyle = '#1e3a8a'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#dbeafe';
      ctx.fillRect(-14, -20, 28, 12);
    } else if (prop === 'phone') {
      ctx.fillStyle = '#0f172a';
      drawRoundedRect(ctx, -18, -32, 36, 64, 7);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-13, -24, 26, 44);
    } else if (prop === 'clock') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, 28, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -16);
      ctx.moveTo(0, 0); ctx.lineTo(12, 6); ctx.stroke();
    } else if (prop === 'heart') {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(0, 20);
      ctx.bezierCurveTo(-30, -4, -30, -26, 0, -10);
      ctx.bezierCurveTo(30, -26, 30, -4, 0, 20);
      ctx.fill();
    } else if (prop === 'gift') {
      ctx.fillStyle = '#ec4899';
      drawRoundedRect(ctx, -26, -24, 52, 48, 6);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-5, -24, 10, 48);
      ctx.fillRect(-26, -5, 52, 10);
    }

    ctx.restore();
  }

  /** Vẽ chi (tay/chân) bằng đường cong mềm mượt thay vì đường thẳng cứng */
  function drawCurvedLimb(ctx, x0, y0, cx, cy, x1, y1) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
  }

  /**
   * Vẽ nhân vật Stickman hoạt hình nét cong mềm mại, trang phục & biểu cảm rõ nét.
   */
  function drawStickman(ctx, x, y, scale = 1, action = 'idle', time = 0, options = {}) {
    const act = VALID_ACTIONS.includes(action) ? action : 'idle';
    const darkBg = Boolean(options.darkBg);
    const role = VALID_ROLES.includes(options.role) ? options.role : 'main';
    const mouthVol = typeof options.mouthOpen === 'number' ? options.mouthOpen : 0;
    const flipX = options.flipX ? -1 : 1;

    const strokeMain = darkBg ? '#f8fafc' : '#111827';
    const headFill = '#111827';
    const headOutline = darkBg ? '#f8fafc' : '#111827';

    // Bóng đổ dưới chân
    ctx.save();
    ctx.fillStyle = darkBg ? 'rgba(0,0,0,0.48)' : 'rgba(15,23,42,0.18)';
    ctx.beginPath();
    ctx.ellipse(x, y + 98 * scale, 44 * scale, 11 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * flipX, scale);

    let bodyTilt = 0;
    let bobY = Math.sin(time * 2.5) * 3;
    let squashX = 1;
    let squashY = 1;
    let headOffsetY = 0;
    let headTilt = 0;

    let leftLeg = { kx: -18, ky: 48, fx: -22, fy: 96 };
    let rightLeg = { kx: 18, ky: 48, fx: 22, fy: 96 };
    let leftArm = { ex: -32, ey: -36, hx: -42, hy: 4 };
    let rightArm = { ex: 32, ey: -36, hx: 42, hy: 4 };

    if (act === 'walk') {
      const swing = Math.sin(time * 6.5);
      bobY = Math.abs(Math.cos(time * 6.5)) * -7;
      bodyTilt = 0.05;
      leftLeg = { kx: swing * 24, ky: 48, fx: swing * 36, fy: 95 - Math.max(0, swing) * 10 };
      rightLeg = { kx: -swing * 24, ky: 48, fx: -swing * 36, fy: 95 - Math.max(0, -swing) * 10 };
      leftArm = { ex: -swing * 22 - 12, ey: -34, hx: -swing * 34 - 10, hy: 2 };
      rightArm = { ex: swing * 22 + 12, ey: -34, hx: swing * 34 + 10, hy: 2 };
    } else if (act === 'run') {
      const swing = Math.sin(time * 12);
      bobY = Math.abs(Math.cos(time * 12)) * -12;
      bodyTilt = 0.22;
      squashX = 0.96; squashY = 1.04;
      leftLeg = { kx: swing * 34, ky: 44, fx: swing * 48 - 10, fy: 88 - Math.max(0, swing) * 18 };
      rightLeg = { kx: -swing * 34, ky: 44, fx: -swing * 48 - 10, fy: 88 - Math.max(0, -swing) * 18 };
      leftArm = { ex: -swing * 28 - 10, ey: -36, hx: -swing * 22 + 12, hy: -18 };
      rightArm = { ex: swing * 28 + 10, ey: -36, hx: swing * 22 + 18, hy: -22 };
    } else if (act === 'talk') {
      const gesture = Math.sin(time * 7);
      bobY = Math.sin(time * 3.5) * 3;
      leftArm = { ex: -28, ey: -36, hx: -34, hy: 2 };
      rightArm = { ex: 34, ey: -44, hx: 58, hy: -62 + gesture * 16 };
    } else if (act === 'point') {
      const pulse = Math.sin(time * 5) * 4;
      bodyTilt = 0.04;
      leftArm = { ex: -30, ey: -38, hx: -18, hy: -8 };
      rightArm = { ex: 45, ey: -64, hx: 92 + pulse, hy: -72 };
    } else if (act === 'surprised') {
      const shake = Math.sin(time * 18) * 2.5;
      bobY = -8 + Math.abs(Math.sin(time * 8)) * -6;
      squashX = 0.94; squashY = 1.06;
      headOffsetY = shake * 0.4;
      leftLeg = { kx: -22, ky: 46, fx: -28, fy: 96 };
      rightLeg = { kx: 22, ky: 46, fx: 28, fy: 96 };
      leftArm = { ex: -46 + shake, ey: -68, hx: -36 + shake, hy: -112 };
      rightArm = { ex: 46 + shake, ey: -68, hx: 36 + shake, hy: -112 };
    } else if (act === 'sad') {
      bobY = 4 + Math.sin(time * 1.8) * 2;
      bodyTilt = 0.08;
      headOffsetY = 10;
      headTilt = 0.18;
      leftArm = { ex: -26, ey: -30, hx: -18, hy: 14 };
      rightArm = { ex: 26, ey: -30, hx: 18, hy: 14 };
    } else if (act === 'think') {
      bobY = Math.sin(time * 2) * 2;
      headTilt = -0.12;
      leftArm = { ex: -26, ey: -36, hx: 4, hy: -26 };
      rightArm = { ex: 32, ey: -38, hx: 16, hy: -86 };
    }

    ctx.translate(0, bobY);
    ctx.rotate(bodyTilt);
    ctx.scale(squashX, squashY);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = strokeMain;
    ctx.lineWidth = 9.5;

    // Chân cong mềm & bàn chân nhỏ
    drawCurvedLimb(ctx, 0, 0, leftLeg.kx, leftLeg.ky, leftLeg.fx, leftLeg.fy);
    drawCurvedLimb(ctx, 0, 0, rightLeg.kx, rightLeg.ky, rightLeg.fx, rightLeg.fy);

    // Thân hơi cong tự nhiên
    drawCurvedLimb(ctx, 0, 0, -2, -38, 0, -78);

    // Trang phục tối giản phân biệt vai
    if (role === 'mom') {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.moveTo(-15, -48); ctx.lineTo(15, -48);
      ctx.lineTo(20, 8); ctx.lineTo(-20, 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#be123c'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.strokeStyle = strokeMain; ctx.lineWidth = 9.5;
    } else if (role === 'child') {
      ctx.fillStyle = '#3b82f6';
      drawRoundedRect(ctx, -22, -64, 15, 36, 6);
      ctx.fill();
    }

    // Tay cong mềm & bàn tay tròn nhỏ
    drawCurvedLimb(ctx, 0, -68, leftArm.ex, leftArm.ey, leftArm.hx, leftArm.hy);
    drawCurvedLimb(ctx, 0, -68, rightArm.ex, rightArm.ey, rightArm.hx, rightArm.hy);

    ctx.fillStyle = strokeMain;
    ctx.beginPath();
    ctx.arc(leftArm.hx, leftArm.hy, 5.5, 0, Math.PI * 2);
    ctx.arc(rightArm.hx, rightArm.hy, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Đầu tròn đen đặc trưng
    ctx.save();
    ctx.translate(0, -108 + headOffsetY);
    ctx.rotate(headTilt);

    if (role === 'mom') {
      ctx.fillStyle = headFill;
      ctx.beginPath(); ctx.arc(-28, -22, 13, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = headFill;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fill();
    if (darkBg) {
      ctx.strokeStyle = headOutline;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Ánh highlight nhẹ trên đỉnh đầu tạo khối 2D cel-shading
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.ellipse(-9, -14, 12, 6, -0.5, 0, Math.PI * 2);
    ctx.fill();

    const isBlinking = (time % 4) > 3.82 && act !== 'surprised';
    ctx.fillStyle = '#ffffff';
    if (isBlinking) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-14, -4); ctx.lineTo(-6, -4);
      ctx.moveTo(6, -4); ctx.lineTo(14, -4);
      ctx.stroke();
    } else if (act === 'surprised') {
      ctx.beginPath();
      ctx.arc(-10, -5, 5.5, 0, Math.PI * 2);
      ctx.arc(10, -5, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 12, 6, 8, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (act === 'sad') {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-15, -6); ctx.lineTo(-6, -2);
      ctx.moveTo(15, -6); ctx.lineTo(6, -2);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(-12, 6 + (time * 12) % 8, 3, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(-10, -4, 3.8, 0, Math.PI * 2);
      ctx.arc(10, -4, 3.8, 0, Math.PI * 2);
      ctx.fill();

      if (act === 'talk' || mouthVol > 0.08) {
        const dynamicOpen = mouthVol > 0.08
          ? 2 + mouthVol * 8
          : 2 + Math.abs(Math.sin(time * 12)) * 6;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(0, 11, 6, dynamicOpen, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    ctx.restore();

    if (act === 'surprised') {
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', -46, -140);
      ctx.fillText('!', 46, -140);
    } else if (act === 'think') {
      ctx.fillStyle = darkBg ? '#fde047' : '#2563eb';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('?', 46, -138 + Math.sin(time * 3) * 4);
    } else if (act === 'run') {
      ctx.strokeStyle = darkBg ? 'rgba(255,255,255,0.4)' : 'rgba(15,23,42,0.28)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-68, -75); ctx.lineTo(-105, -75);
      ctx.moveTo(-62, -35); ctx.lineTo(-96, -35);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawInfoCard(ctx, x, y, w, h, title, value, darkBg, sceneTime = 1) {
    const pop = easeOutBack(sceneTime / 0.45);
    const displayValue = formatCountUpText(value, sceneTime);

    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(pop, pop);
    ctx.translate(-(x + w / 2), -(y + h / 2));

    ctx.fillStyle = darkBg ? 'rgba(30, 41, 59, 0.90)' : 'rgba(255, 255, 255, 0.94)';
    drawRoundedRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = darkBg ? 'rgba(148, 163, 184, 0.35)' : 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.textAlign = 'center';
    if (title) {
      ctx.fillStyle = darkBg ? '#94a3b8' : '#475569';
      ctx.font = '600 22px sans-serif';
      const titleLines = wrapText(ctx, title, w - 28).slice(0, 2);
      titleLines.forEach((line, idx) => {
        ctx.fillText(line, x + w / 2, y + 36 + idx * 28);
      });
    }

    if (displayValue) {
      ctx.fillStyle = darkBg ? '#38bdf8' : '#dc2626';
      ctx.font = 'bold 40px sans-serif';
      const valLines = wrapText(ctx, displayValue, w - 24).slice(0, 2);
      const baseValY = title ? y + h - 42 : y + h / 2 + 12;
      valLines.forEach((line, idx) => {
        ctx.fillText(line, x + w / 2, baseValY + idx * 42);
      });
    }
    ctx.restore();
  }

  function drawOnScreenBanner(ctx, x, y, w, text, darkBg, fontSize = 36, sceneTime = 1) {
    if (!text) return 0;
    const pop = easeOutBack(sceneTime / 0.4);
    ctx.save();
    ctx.font = `800 ${fontSize}px sans-serif`;
    const lines = wrapText(ctx, text, w - 48).slice(0, 4);
    const lineHeight = fontSize * 1.3;
    const boxH = Math.max(84, lines.length * lineHeight + 36);

    ctx.translate(x + w / 2, y + boxH / 2);
    ctx.scale(pop, pop);
    ctx.translate(-(x + w / 2), -(y + boxH / 2));

    ctx.fillStyle = darkBg ? 'rgba(15, 23, 42, 0.86)' : 'rgba(255, 255, 255, 0.94)';
    drawRoundedRect(ctx, x, y, w, boxH, 20);
    ctx.fill();
    ctx.strokeStyle = darkBg ? '#38bdf8' : '#1e293b';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = darkBg ? '#f8fafc' : '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const startY = y + boxH / 2 - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, idx) => {
      ctx.fillText(line, x + w / 2, startY + idx * lineHeight);
    });
    ctx.restore();
    return boxH;
  }

  /**
   * Vẽ trọn vẹn 1 cảnh hoạt hình 2D chi tiết theo lược đồ JSON chuẩn.
   */
  function renderScene(ctx, width, height, scene, time = 0, extra = {}) {
    if (!scene) return;
    const sceneTime = typeof extra.sceneTime === 'number' ? extra.sceneTime : 2;
    const mouthOpen = typeof extra.mouthOpen === 'number' ? extra.mouthOpen : 0;

    const background = VALID_BACKGROUNDS.includes(scene.background) ? scene.background : 'plain_color';
    const bgColor = resolveBgColor(background, scene.bgColor);
    const darkBg = background === 'night' || isDarkColor(bgColor);
    const layout = VALID_LAYOUTS.includes(scene.layout) ? scene.layout : 'character_center';
    const action = VALID_ACTIONS.includes(scene.action) ? scene.action : 'idle';
    const role = VALID_ROLES.includes(scene.role) ? scene.role : 'main';
    const prop = VALID_PROPS.includes(scene.prop) ? scene.prop : 'none';
    const numbers = Array.isArray(scene.numbers) ? scene.numbers : [];
    const onScreenText = scene.onScreenText || '';

    const camZoom = 1 + Math.min(0.06, sceneTime * 0.008);
    const shakeAmp = (action === 'surprised' && sceneTime < 0.45) ? (1 - sceneTime / 0.45) * 8 : 0;
    const shakeX = shakeAmp ? Math.sin(time * 55) * shakeAmp : 0;
    const shakeY = shakeAmp ? Math.cos(time * 48) * shakeAmp : 0;

    ctx.save();
    ctx.translate(width / 2 + shakeX, height / 2 + shakeY);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-width / 2, -height / 2);

    // 1. Vẽ nền nhiều lớp
    drawBackground(ctx, width, height, background, bgColor, time);

    // 2. Nhãn phần (section)
    if (scene.section) {
      ctx.save();
      ctx.fillStyle = darkBg ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.09)';
      drawRoundedRect(ctx, 40, 44, width - 80, 46, 23);
      ctx.fill();
      ctx.fillStyle = darkBg ? '#e2e8f0' : '#334155';
      ctx.font = '700 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(scene.section).slice(0, 42), width / 2, 67);
      ctx.restore();
    }

    const enterProgress = (action === 'walk' || action === 'run')
      ? easeOutCubic(sceneTime / 0.9)
      : 1;

    const drawCharactersAt = (cx, cy, sc) => {
      if (role === 'two_people') {
        drawStickman(ctx, cx - 75, cy, sc * 0.9, action, time, { darkBg, role: 'mom', mouthOpen });
        drawStickman(ctx, cx + 75, cy + 12, sc * 0.82, 'idle', time, { darkBg, role: 'child', flipX: true });
      } else {
        drawStickman(ctx, cx, cy, sc, action, time, { darkBg, role, mouthOpen });
      }
      if (prop !== 'none') {
        drawProp(ctx, prop, cx + 105 * sc * 0.7, cy - 40 * sc * 0.7, sc * 0.75, time);
      }
    };

    if (layout === 'character_center') {
      if (onScreenText) {
        drawOnScreenBanner(ctx, 56, 130, width - 112, onScreenText, darkBg, 34, sceneTime);
      }
      const targetX = width * 0.5;
      const curX = -100 + (targetX + 100) * enterProgress;
      drawCharactersAt(curX, height * 0.62, 1.5);
      if (numbers.length > 0) {
        const n = numbers[0];
        drawInfoCard(ctx, 130, 815, width - 260, 120, n.label, n.value, darkBg, sceneTime);
      }
    } else if (layout === 'character_left_text_right') {
      const targetX = width * 0.25;
      const curX = -90 + (targetX + 90) * enterProgress;
      drawCharactersAt(curX, height * 0.63, 1.42);
      let curY = 175;
      if (onScreenText) {
        const h = drawOnScreenBanner(ctx, width * 0.44, curY, width * 0.50, onScreenText, darkBg, 30, sceneTime);
        curY += h + 24;
      }
      numbers.slice(0, 3).forEach((n) => {
        drawInfoCard(ctx, width * 0.44, curY, width * 0.50, 125, n.label, n.value, darkBg, sceneTime);
        curY += 145;
      });
    } else if (layout === 'big_number') {
      const rawMainVal = onScreenText || (numbers[0] ? numbers[0].value : '0');
      const mainVal = formatCountUpText(rawMainVal, sceneTime);
      const subLabel = (onScreenText && numbers[0]) ? `${numbers[0].label || ''}: ${numbers[0].value || ''}` : (numbers[0]?.label || '');
      const pulseScale = easeOutBack(sceneTime / 0.45) * (1 + Math.sin(time * 3.5) * 0.025);

      ctx.save();
      ctx.translate(width / 2, 340);
      ctx.scale(pulseScale, pulseScale);
      ctx.fillStyle = darkBg ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.96)';
      drawRoundedRect(ctx, -295, -135, 590, 270, 26);
      ctx.fill();
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 6; ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 72px sans-serif';
      const bigLines = wrapText(ctx, mainVal, 540).slice(0, 2);
      const startBigY = bigLines.length > 1 ? -35 : -10;
      bigLines.forEach((line, idx) => {
        ctx.fillText(line, 0, startBigY + idx * 78);
      });

      if (subLabel) {
        ctx.fillStyle = darkBg ? '#cbd5e1' : '#334155';
        ctx.font = '700 26px sans-serif';
        ctx.fillText(subLabel.slice(0, 42), 0, 88);
      }
      ctx.restore();

      drawCharactersAt(width * 0.24, height * 0.67, 1.35);
    } else if (layout === 'compare_two') {
      if (onScreenText) {
        drawOnScreenBanner(ctx, 56, 125, width - 112, onScreenText, darkBg, 30, sceneTime);
      }
      const leftItem = numbers[0] || { label: 'Bên A', value: '---' };
      const rightItem = numbers[1] || { label: 'Bên B', value: '---' };
      drawInfoCard(ctx, 42, 310, 300, 210, leftItem.label, leftItem.value, darkBg, sceneTime);
      drawInfoCard(ctx, 378, 310, 300, 210, rightItem.label, rightItem.value, darkBg, sceneTime);

      ctx.save();
      ctx.fillStyle = '#ef4444';
      ctx.font = '900 32px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('VS', width / 2, 425);
      ctx.restore();

      drawCharactersAt(width * 0.5, height * 0.69, 1.25);
    } else if (layout === 'text_only') {
      let curY = 230;
      if (onScreenText) {
        const h = drawOnScreenBanner(ctx, 64, curY, width - 128, onScreenText, darkBg, 40, sceneTime);
        curY += h + 32;
      }
      numbers.slice(0, 3).forEach((n) => {
        drawInfoCard(ctx, 90, curY, width - 180, 130, n.label, n.value, darkBg, sceneTime);
        curY += 150;
      });
    }

    // 4. Phủ vignette điện ảnh nhẹ ở 4 góc
    drawVignette(ctx, width, height);

    ctx.restore();
  }

  global.StickmanLib = {
    VALID_ACTIONS,
    VALID_LAYOUTS,
    VALID_BACKGROUNDS,
    VALID_ROLES,
    VALID_PROPS,
    drawStickman,
    drawBackground,
    renderScene
  };
})(window);
