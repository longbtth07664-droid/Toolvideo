/**
 * Preset definitions for Actors, Environments, and Subtitles.
 */
const PRESETS = {
  // Actor Types
  actors: {
    human: { id: "human", name: "🚶 Con Người (Đi bộ / Chạy)" },
    car: { id: "car", name: "🚗 Siêu Xe Thể Thao (Bánh quay, phun lửa)" },
    boat: { id: "boat", name: "⛵ Thuyền Buồm Lướt Sóng Biển" },
    spaceship: { id: "spaceship", name: "🚀 Phi Thuyền Không Gian (Động cơ plasma)" },
    pet: { id: "pet", name: "🐶 Thú Cưng Bốn Chân (Chạy tung tăng)" }
  },

  // Environments
  environments: {
    highway: { id: "highway", name: "🛣️ Cao Tốc / Phố Đêm" },
    ocean: { id: "ocean", name: "🌊 Đại Dương & Sóng Biển" },
    space: { id: "space", name: "🌌 Không Gian Vũ Trụ" },
    nature: { id: "nature", name: "🌲 Rừng Cây & Đồi Cỏ" },
    snow: { id: "snow", name: "❄️ Mùa Đông Tuyết Trắng" }
  },

  characters: {
    chibi_boy: {
      id: "chibi_boy",
      name: "👦 Cậu bé Chibi",
      headColor: "#ffd6ba",
      hairColor: "#4a3525",
      hairStyle: "spiky",
      shirtColor: "#3b82f6",
      pantsColor: "#1e293b",
      shoeColor: "#ef4444",
      scale: 1.0
    },
    anime_girl: {
      id: "anime_girl",
      name: "👧 Cô gái Anime",
      headColor: "#ffe5d9",
      hairColor: "#ec4899",
      hairStyle: "ponytail",
      shirtColor: "#f43f5e",
      pantsColor: "#0f172a",
      shoeColor: "#ffffff",
      scale: 0.95
    },
    office_worker: {
      id: "office_worker",
      name: "💼 Dân công sở / Sếp",
      headColor: "#fed7aa",
      hairColor: "#1e293b",
      hairStyle: "neat",
      shirtColor: "#334155",
      tieColor: "#ef4444",
      pantsColor: "#0f172a",
      shoeColor: "#1e1e1e",
      scale: 1.05,
      hasGlasses: true
    }
  },

  backgrounds: {
    anime_daylight: {
      id: "anime_daylight",
      name: "🏙️ Phố Anime Ban Ngày",
      skyTop: "#38bdf8",
      skyBottom: "#bae6fd",
      hasClouds: true,
      groundColor: "#475569",
      roadLinesColor: "#ffffff"
    },
    cyberpunk_city: {
      id: "cyberpunk_city",
      name: "🌃 Cyberpunk Phố Đêm",
      skyTop: "#0b0c1b",
      skyBottom: "#271b4d",
      hasStars: true,
      neonColor: "#ec4899",
      groundColor: "#111422",
      roadLinesColor: "#06b6d4"
    },
    sunset_road: {
      id: "sunset_road",
      name: "🌅 Hoàng Hôn Lãng Mạn",
      skyTop: "#7c2d12",
      skyBottom: "#f97316",
      sunColor: "#fde047",
      groundColor: "#1c1917",
      roadLinesColor: "#fbbf24"
    },
    winter_snow: {
      id: "winter_snow",
      name: "❄️ Mùa Đông Tuyết Rơi",
      skyTop: "#0f172a",
      skyBottom: "#334155",
      weather: "snow",
      groundColor: "#e2e8f0",
      roadLinesColor: "#93c5fd"
    },
    green_forest: {
      id: "green_forest",
      name: "🌲 Rừng Cây & Đồi Cỏ",
      skyTop: "#60a5fa",
      skyBottom: "#bfdbfe",
      weather: "leaves",
      groundColor: "#15803d",
      roadLinesColor: "#86efac"
    },
    cosmic_galaxy: {
      id: "cosmic_galaxy",
      name: "🌌 Ngân Hà Vũ Trụ",
      skyTop: "#030712",
      skyBottom: "#311042",
      hasStars: true,
      hasPlanet: true,
      groundColor: "#1e1b4b",
      roadLinesColor: "#c084fc"
    }
  },

  subtitleStyles: {
    tiktok: {
      name: "⭐ TikTok Vàng Nổi Bật",
      fontFamily: "'Impact', 'Arial Black', sans-serif",
      textColor: "#facc15",
      highlightColor: "#22c55e",
      strokeColor: "#000000",
      strokeWidth: 8,
      fontSize: 42,
      yPos: 0.82
    },
    modern_white: {
      name: "⚪ Trắng Viền Đen Nét",
      fontFamily: "'Arial Black', 'Impact', sans-serif",
      textColor: "#ffffff",
      highlightColor: "#facc15",
      strokeColor: "#000000",
      strokeWidth: 8,
      fontSize: 40,
      yPos: 0.82
    },
    fire_neon: {
      name: "🔥 Hồng Neon Sôi Động",
      fontFamily: "'Impact', sans-serif",
      textColor: "#ec4899",
      highlightColor: "#06b6d4",
      strokeColor: "#1e1b4b",
      strokeWidth: 8,
      fontSize: 42,
      yPos: 0.82
    },
    gradient_cyan: {
      name: "💎 Xanh Cyan Hiện Đại",
      fontFamily: "'Impact', sans-serif",
      textColor: "#38bdf8",
      highlightColor: "#ffffff",
      strokeColor: "#0f172a",
      strokeWidth: 8,
      fontSize: 42,
      yPos: 0.82
    },
    gold_luxury: {
      name: "👑 Vàng Kim Hoàng Gia",
      fontFamily: "'Arial Black', sans-serif",
      textColor: "#f59e0b",
      highlightColor: "#ef4444",
      strokeColor: "#451a03",
      strokeWidth: 8,
      fontSize: 42,
      yPos: 0.82
    }
  }
};
