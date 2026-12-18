
const express = require("express");
const helmet = require("helmet");
const multer = require("multer");
const rateLimit = require("express-rate-limit");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");

const app = express();

const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// إعدادات الحماية
app.use(helmet({
  crossOriginResourcePolicy: false
}));

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, OPTIONS"
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization"
  );

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

app.use(express.json({ limit: "15mb" }));

// تحديد عدد الطلبات
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "طلبات كثيرة جداً، يرجى الانتظار قليلاً."
  }
});

app.use("/api", apiLimiter);

// استقبال الملفات في الذاكرة دون حفظها على الخادم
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

    if (allowed.includes(file.mimetype)) {
      return cb(null, true);
    }

    cb(new Error("نوع الملف غير مدعوم. استخدم PDF أو Word أو TXT."));
  }
});

// الصفحة الرئيسية
app.get("/", (req, res) => {
  res.json({
    name: "Kelma AI Server",
    status: "running",
    version: "2.0.0"
  });
});

// فحص حالة الخادم
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    aiConfigured: Boolean(GEMINI_API_KEY)
  });
});

// تعليمات Kelma AI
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
`;

// تجهيز الرسائل والصور
function buildContents(message, history, images, attachmentsText) {
  const contents = [];

  const previousMessages = Array.isArray(history)
    ? history.slice(-20)
    : [];

  for (const item of previousMessages) {
    if (
      item &&
      ["user", "model"].includes(item.role) &&
      typeof item.text === "string"
    ) {
      contents.push({
        role: item.role,
        parts: [{
          text: item.text.slice(0, 10000)
        }]
      });
    }
  }

  const parts = [];

  if (attachmentsText) {
    parts.push({
      text:
        "محتوى الملفات المرفقة:\n" +
        String(attachmentsText).slice(0, 50000)
    });
  }

  parts.push({
    text: message.slice(0, 10000)
  });

  if (Array.isArray(images)) {
    for (const image of images.slice(0, 4)) {
      if (
        image &&
        typeof image.data === "string" &&
        /^image\/(jpeg|png|webp|gif)$/.test(image.mimeType || "") &&
        image.data.length <= 8 * 1024 * 1024
      ) {
        parts.push({
          inlineData: {
            mimeType: image.mimeType,
            data: image.data.replace(/^data:image\/[^;]+;base64,/, "")
          }
        });
      }
    }
  }

  contents.push({
    role: "user",
    parts
  });

  return contents;
}

// الاتصال بـ Gemini
async function askGemini(contents) {
  if (!GEMINI_API_KEY) {
    throw new Error("مفتاح Gemini غير مضبوط على الخادم.");
  }

  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": GEMINI_API_KEY
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text: SYSTEM_INSTRUCTION
          }]
        },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2048
        }
      })
    }
  );

  const data = await response.json();

  if (!response.ok) {
    console.error("Gemini error:", data);

    throw new Error(
      data.error?.message || "حدث خطأ من خدمة Gemini"
    );
  }

  const answer = data.candidates?.[0]?.content?.parts
    ?.map(part => part.text || "")
    .join("")
    .trim();

  return answer || "لم يصل رد من Gemini.";
}

// المحادثة النصية وتحليل الصور
app.post("/api/chat", async (req, res) => {
  try {
    const message = req.body.message;

    if (!message || typeof message !== "string") {
      return res.status(400).json({
        error: "اكتب رسالتك أولاً."
      });
    }

    const history = req.body.history || [];
    const images = req.body.images || [];
    const attachmentsText = req.body.attachmentsText || "";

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

    return res.status(500).json({
      error: "تعذر إكمال الطلب. يرجى المحاولة مرة أخرى."
    });
  }
});

// قراءة ملفات PDF وWord وTXT
app.post(
  "/api/files/extract",
  upload.single("file"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: "لم يتم إرسال ملف."
        });
      }

      let extractedText = "";

      if (req.file.mimetype === "application/pdf") {
        const result = await pdfParse(req.file.buffer);
        extractedText = result.text;
      }

      else if (
        req.file.mimetype ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      ) {
        const result = await mammoth.extractRawText({
          buffer: req.file.buffer
        });

        extractedText = result.value;
      }

      else if (req.file.mimetype === "text/plain") {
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

// معالجة أخطاء رفع الملفات
app.use((error, req, res, next) => {
  console.error("Server error:", error.message);

  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      error: "حجم الملف كبير أو عدد الملفات غير مسموح."
    });
  }

  if (error.message && error.message.includes("نوع الملف")) {
    return res.status(400).json({
      error: error.message
    });
  }

  return res.status(500).json({
    error: "حدث خطأ في الخادم."
  });
});

// تشغيل الخادم
app.listen(PORT, () => {
  console.log(`Kelma AI running on port ${PORT}`);
});
