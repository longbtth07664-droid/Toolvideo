/**
 * Intelligent Storyteller & Procedural Scene Synthesizer
 * Reads natural language prompts and automatically constructs procedural 2D scenes:
 * - Actor: 'car', 'boat', 'spaceship', 'pet', 'human'
 * - Environment: 'ocean', 'space', 'highway', 'nature', 'snow'
 * - Weather: 'rain', 'snow', 'none'
 */
const Storyteller = {
  analyzePrompt(promptText) {
    if (!promptText || promptText.trim().length === 0) {
      promptText = "Siêu xe thể thao chạy trên cao tốc";
    }

    const lower = promptText.toLowerCase();

    // 1. Detect Actor Type
    let actor = "human";
    let defaultColor = "#ef4444";

    if (lower.includes("xe") || lower.includes("ô tô") || lower.includes("đua") || lower.includes("car") || lower.includes("drift")) {
      actor = "car";
      defaultColor = "#ef4444"; // red sports car
    } else if (lower.includes("thuyền") || lower.includes("tàu") || lower.includes("biển") || lower.includes("sóng") || lower.includes("boat") || lower.includes("ship")) {
      actor = "boat";
      defaultColor = "#78350f"; // wooden brown
    } else if (lower.includes("phi thuyền") || lower.includes("tên lửa") || lower.includes("ufo") || lower.includes("vũ trụ") || lower.includes("hố đen") || lower.includes("không gian") || lower.includes("sao hỏa")) {
      actor = "spaceship";
      defaultColor = "#0284c7"; // sci-fi blue
    } else if (lower.includes("mèo") || lower.includes("chó") || lower.includes("cún") || lower.includes("thú cưng") || lower.includes("pet")) {
      actor = "pet";
      defaultColor = "#ea580c"; // golden brown
    }

    // 2. Detect Color in prompt
    if (lower.includes("đỏ")) defaultColor = "#ef4444";
    else if (lower.includes("vàng")) defaultColor = "#eab308";
    else if (lower.includes("xanh dương") || lower.includes("xanh biển")) defaultColor = "#0284c7";
    else if (lower.includes("xanh lá")) defaultColor = "#16a34a";
    else if (lower.includes("đen")) defaultColor = "#0f172a";
    else if (lower.includes("trắng")) defaultColor = "#f8fafc";
    else if (lower.includes("cam")) defaultColor = "#ea580c";
    else if (lower.includes("tím")) defaultColor = "#a855f7";

    // 3. Detect Environment & Weather
    let env = "highway";
    let weather = "none";

    if (actor === "boat" || lower.includes("biển") || lower.includes("đại dương")) {
      env = "ocean";
    } else if (actor === "spaceship" || lower.includes("vũ trụ") || lower.includes("sao")) {
      env = "space";
    } else if (lower.includes("rừng") || lower.includes("cỏ") || lower.includes("cây") || actor === "pet") {
      env = "nature";
    } else if (lower.includes("tuyết") || lower.includes("mùa đông") || lower.includes("lạnh")) {
      env = "snow";
      weather = "snow";
    }

    if (lower.includes("mưa") || lower.includes("bão")) {
      weather = "rain";
    }

    // 4. Generate Story Arc
    const scenes = this.generateArc(actor, env, weather, defaultColor, promptText);

    // Summary
    const actorNames = {
      car: "🚗 Siêu xe thể thao",
      boat: "⛵ Thuyền buồm lướt sóng",
      spaceship: "🚀 Phi thuyền không gian",
      pet: "🐶 Thú cưng hoạt hình",
      human: "🚶 Nhân vật hoạt họa"
    };

    const envNames = {
      highway: "🛣️ Đường cao tốc / Phố đêm",
      ocean: "🌊 Sóng biển đại dương",
      space: "🌌 Không gian dải ngân hà",
      nature: "🌲 Rừng cây đồi cỏ",
      snow: "❄️ Mùa đông tuyết rơi"
    };

    return {
      actor: actor,
      env: env,
      weather: weather,
      actorColor: defaultColor,
      scenes: scenes,
      summary: `✨ JS Tự Động Vẽ: [Vật thể: ${actorNames[actor]}] • [Bối cảnh: ${envNames[env]}]`
    };
  },

  generateArc(actor, env, weather, color, prompt) {
    if (actor === "car") {
      return [
        {
          text: "Tiếng gầm rú của khối động cơ vang lên báo hiệu một cuộc đua nghẹt thở sắp sửa bắt đầu.",
          actor: "car",
          actorColor: color,
          env: env,
          weather: weather,
          action: "walk",
          speed: 1.0
        },
        {
          text: "Nhấn hết ga, chiếc siêu xe lao vun vút trên đường cao tốc như một tia chớp xé toạc màn đêm!",
          actor: "car",
          actorColor: color,
          env: env,
          weather: weather,
          action: "run",
          speed: 1.6
        },
        {
          text: "Khúc cua tử thần dần hiện ra, bánh xe ma sát mặt đường bốc khói tạo nên pha drift đỉnh cao!",
          actor: "car",
          actorColor: color,
          env: env,
          weather: weather,
          action: "run",
          speed: 1.4
        },
        {
          text: "Và người đầu tiên cán đích ngoạn mục chính là bạn! Hãy ăn mừng chiến thắng này nào!",
          actor: "car",
          actorColor: color,
          env: env,
          weather: weather,
          action: "bounce",
          speed: 1.1
        }
      ];
    }

    if (actor === "boat") {
      return [
        {
          text: "Bình minh vừa hé rạng trên biển cả, cánh buồm trắng no gió chuẩn bị cho chuyến hải trình vươn khơi.",
          actor: "boat",
          actorColor: color,
          env: "ocean",
          weather: weather,
          action: "walk",
          speed: 1.0
        },
        {
          text: "Từng con sóng lớn dồn dập ập đến, chiếc thuyền lướt sóng dũng mãnh giữa đại dương bao la!",
          actor: "boat",
          actorColor: color,
          env: "ocean",
          weather: weather,
          action: "run",
          speed: 1.4
        },
        {
          text: "Dưới ánh hoàng hôn vàng rực rỡ, mặt biển bừng sáng lấp lánh như một bức tranh huyền ảo.",
          actor: "boat",
          actorColor: color,
          env: "ocean",
          weather: weather,
          action: "walk",
          speed: 1.0
        },
        {
          text: "Đại dương luôn ẩn chứa những điều kỳ diệu và bình yên. Hãy thả tim để cùng mình vươn khơi nhé!",
          actor: "boat",
          actorColor: color,
          env: "ocean",
          weather: weather,
          action: "bounce",
          speed: 1.1
        }
      ];
    }

    if (actor === "spaceship") {
      return [
        {
          text: "Đếm ngược chuẩn bị rời bệ phóng: Ba, hai, một! Động cơ phản lực plasma rực sáng khai hỏa!",
          actor: "spaceship",
          actorColor: color,
          env: "space",
          weather: "meteors",
          action: "walk",
          speed: 1.0
        },
        {
          text: "Con tàu lao vút qua bầu khí quyển, tiến thẳng vào không gian vũ trụ với vận tốc ánh sáng!",
          actor: "spaceship",
          actorColor: color,
          env: "space",
          weather: "meteors",
          action: "run",
          speed: 1.6
        },
        {
          text: "Băng qua những dải ngân hà rực rỡ sắc màu và chiêm ngưỡng các hành tinh quay quanh quỹ đạo.",
          actor: "spaceship",
          actorColor: color,
          env: "space",
          weather: "meteors",
          action: "walk",
          speed: 1.0
        },
        {
          text: "Vũ trụ bao la quả thực tuyệt đẹp! Nhớ bấm theo dõi để cùng mình du hành khám phá tiếp nhé!",
          actor: "spaceship",
          actorColor: color,
          env: "space",
          weather: "meteors",
          action: "bounce",
          speed: 1.1
        }
      ];
    }

    if (actor === "pet") {
      return [
        {
          text: "Một buổi sáng đẹp trời trên thảm cỏ xanh, chú cún cưng bắt đầu một ngày mới tràn đầy năng lượng!",
          actor: "pet",
          actorColor: color,
          env: "nature",
          weather: weather,
          action: "walk",
          speed: 1.0
        },
        {
          text: "Thấy quả bóng lăn đi, chú ta cắm đầu cắm cổ phóng hết tốc lực đuổi theo không ngừng nghỉ!",
          actor: "pet",
          actorColor: color,
          env: "nature",
          weather: weather,
          action: "run",
          speed: 1.5
        },
        {
          text: "Đuổi kịp quả bóng rồi thì tung tăng vẫy đuôi hớn hở, khoe chiến tích với nụ cười rạng rỡ.",
          actor: "pet",
          actorColor: color,
          env: "nature",
          weather: weather,
          action: "walk",
          speed: 1.0
        },
        {
          text: "Sự đáng yêu của các bé cưng luôn mang lại nụ cười cho chúng ta. Chúc bạn một ngày thật hạnh phúc!",
          actor: "pet",
          actorColor: color,
          env: "nature",
          weather: weather,
          action: "bounce",
          speed: 1.1
        }
      ];
    }

    // Default Humanoid Story
    return [
      {
        text: `Chào các bạn, hôm nay chúng ta cùng bắt đầu hành trình: ${prompt}!`,
        actor: "human",
        actorColor: color,
        env: env,
        weather: weather,
        action: "walk",
        speed: 1.0
      },
      {
        text: "Những bước chạy bứt tốc đưa ta vượt qua mọi rào cản và áp lực để tiến nhanh về phía trước!",
        actor: "human",
        actorColor: color,
        env: env,
        weather: weather,
        action: "run",
        speed: 1.5
      },
      {
        text: "Mỗi chặng đường đi qua đều để lại những trải nghiệm và bài học vô cùng quý giá.",
        actor: "human",
        actorColor: color,
        env: env,
        weather: weather,
        action: "walk",
        speed: 1.0
      },
      {
        text: "Cảm ơn các bạn đã đồng hành. Hãy mỉm cười và tiếp tục vững bước nhé!",
        actor: "human",
        actorColor: color,
        env: env,
        weather: weather,
        action: "bounce",
        speed: 1.1
      }
    ];
  }
};
