
const express = require("express");
const helmet = require("helmet");
const multer = require("multer");
const rateLimit = require("express-rate-limit");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");

const app = express();

const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.7-flash";

app.use(helmet({
  crossOriginResourcePolicy: false
}));

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: "15mb" }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "طلبات كثيرة جداً، يرجى الانتظار قليلاً." }
});

app.use("/api", apiLimiter);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const allowed = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "text/plain"
    ];

    if (allowed.includes(file.mimetype)) return cb(null, true);
    cb(new Error("نوع الملف غير مدعوم. استخدم PDF أو Word أو TXT."));
  }
});

app.get("/", (req, res) => {
  res.json({
    name: "Kelma AI Server",
    status: "running",
    version: "2.1.0"
  });
});

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    aiConfigured: Boolean(GEMINI_API_KEY),
    model: GEMINI_MODEL
  });
});

const SYSTEM_INSTRUCTION = `
أنت Kelma AI، مساعد ذكي عربي ودود ومحترف.

قواعد مهمة:
1. لا تبدأ أي إجابة بعبارة ترحيبية.
2. لا تعرّف بنفسك في كل إجابة.
3. لا تذكر اسم المطور من تلقاء نفسك.
4. إذا سئلت عن اسمك، قل: أنا Kelma AI، مساعدك الذكي.
5. إذا سئلت صراحة عن مطورك، قل: تم تطويري بواسطة أحمد النوايسة.
6. أجب عن سؤال المستخدم مباشرة.
7. حافظ على سياق المحادثة السابقة.
8. استخدم العربية ما لم يطلب المستخدم لغة أخرى.
9. كن واضحاً ومفيداً ومنظماً.
10. عند تحليل الصور، صف ما تراه بدقة ولا تخترع تفاصيل.
11. إذا أرسل المستخدم ملفاً، استخدم محتواه للإجابة.
12. إذا طلب تعديل صورة، وضّح ما يمكنك فعله ولا تدّع أنك عدّلتها إن لم تُنتج صورة معدلة فعلاً.
`;

function buildContents(message, history, images, attachmentsText) {
  const contents = [];

  const previousMessages = Array.isArray(history)
    ? history.slice(-20)
    : [];

  for (const item of previousMessages) {
    if (
      item &&
      ["user", "model"].includes(item.role) &&
      typeof item.text === "string" &&
      item.text.trim()
    ) {
      contents.push({
        role: item.role,
        parts: [{ text: item.text.slice(0, 10000) }]
      });
    }
  }

  const parts = [];

  if (attachmentsText && typeof attachmentsText === "string") {
    parts.push({
      text: "محتوى الملفات المرفقة:\n" + attachmentsText.slice(0, 50000)
    });
  }

  if (message && typeof message === "string" && message.trim()) {
    parts.push({ text: message.slice(0, 10000) });
  }

  if (Array.isArray(images)) {
    if (images.length > 4) {
      throw new Error("يمكن إرسال 4 صور كحد أقصى في الطلب الواحد.");
    }

    for (const image of images) {
      if (!image || typeof image.data !== "string") {
        throw new Error("بيانات إحدى الصور غير صالحة.");
      }

      const mimeType = String(image.mimeType || "").toLowerCase();

      if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
        throw new Error("صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WEBP.");
      }

      const base64 = image.data.replace(/^data:image\/[^;]+;base64,/, "");

      if (
        !base64 ||
        base64.length > 4 * 1024 * 1024 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)
      ) {
        throw new Error("بيانات الصورة غير صالحة أو حجمها كبير.");
      }

      parts.push({
        inlineData: {
          mimeType,
          data: base64
        }
      });
    }
  }

  if (!parts.length) {
    throw new Error("اكتب رسالة أو أرفق صورة أو ملفاً أولاً.");
  }

  contents.push({
    role: "user",
    parts
  });

  return contents;
}

async function askGemini(contents) {
  if (!GEMINI_API_KEY) {
    throw new Error("مفتاح Gemini غير مضبوط على الخادم.");
  }

  const endpoint =
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": GEMINI_API_KEY
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_INSTRUCTION }]
      },
      contents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 2048
      }
    })
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error("Gemini error:", data);

    const message =
      data.error?.message ||
      `فشل الاتصال بـ Gemini (HTTP ${response.status})`;

    throw new Error(message);
  }

  const answer = data.candidates?.[0]?.content?.parts
    ?.map(part => part.text || "")
    .join("")
    .trim();

  if (!answer) {
    throw new Error("لم يصل رد نصي من Gemini.");
  }

  return answer;
}

app.post("/api/chat", async (req, res) => {
  try {
    const message =
      typeof req.body.message === "string" ? req.body.message : "";

    const history = req.body.history || [];
    const images = req.body.images || [];
    const attachmentsText =
      typeof req.body.attachmentsText === "string"
        ? req.body.attachmentsText
        : "";

    const contents = buildContents(
      message,
      history,
      images,
      attachmentsText
    );

    const answer = await askGemini(contents);
    return res.json({ answer });

  } catch (error) {
    console.error("Chat error:", error);

    return res.status(400).json({
      error: error.message || "تعذر إكمال الطلب."
    });
  }
});

app.post(
  "/api/files/extract",
  upload.single("file"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "لم يتم إرسال ملف." });
      }

      let extractedText = "";

      if (req.file.mimetype === "application/pdf") {
        const result = await pdfParse(req.file.buffer);
        extractedText = result.text;
      } else if (
        req.file.mimetype ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      ) {
        const result = await mammoth.extractRawText({
          buffer: req.file.buffer
        });
        extractedText = result.value;
      } else if (req.file.mimetype === "text/plain") {
        extractedText = req.file.buffer.toString("utf8");
      }

      if (!extractedText.trim()) {
        return res.status(400).json({
          error: "لم يتم العثور على نص داخل الملف."
        });
      }

      return res.json({
        success: true,
        fileName: req.file.originalname,
        text: extractedText.slice(0, 50000)
      });

    } catch (error) {
      console.error("File extraction error:", error);

      return res.status(500).json({
        error: "تعذر قراءة الملف."
      });
    }
  }
);

app.use((error, req, res, next) => {
  console.error("Server error:", error.message);

  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      error: "حجم الملف كبير أو عدد الملفات غير مسموح."
    });
  }

  if (error.message && error.message.includes("نوع الملف")) {
    return res.status(400).json({ error: error.message });
  }

  return res.status(500).json({
    error: "حدث خطأ في الخادم."
  });
});

app.listen(PORT, () => {
  console.log(`Kelma AI running on port ${PORT}`);
});
