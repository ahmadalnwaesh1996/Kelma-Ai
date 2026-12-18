
const express = require("express");

const app = express();
app.use(express.json({ limit: "1mb" }));

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.get("/", (req, res) => {
  res.send("Kelma Ai Server is running!");
});

app.post("/api/chat", async (req, res) => {
  try {
    const message = req.body.message;

    if (!message || typeof message !== "string") {
      return res.status(400).json({
        error: "اكتب رسالتك أولاً"
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: "مفتاح Gemini غير مضبوط على الخادم"
      });
    }

    const history = Array.isArray(req.body.history)
      ? req.body.history
      : [];

    const previousMessages = history
      .slice(-20)
      .filter(item =>
        item &&
        ["user", "model"].includes(item.role) &&
        typeof item.text === "string"
      )
      .map(item => ({
        role: item.role,
        parts: [{ text: item.text.slice(0, 10000) }]
      }));

    previousMessages.push({
      role: "user",
      parts: [{ text: message.slice(0, 10000) }]
    });

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: `
أنت Kelma AI، مساعد ذكي عربي ودود ومحترف.

قواعد مهمة جداً:
1. لا تبدأ أي إجابة بعبارة ترحيبية.
2. لا تقل أهلاً بك أو مرحباً بك في بداية الردود.
3. لا تعرّف بنفسك في كل إجابة.
4. لا تذكر اسم المطوّر أو المصمم من تلقاء نفسك.
5. إذا سُئلت عن اسمك، قل: أنا Kelma AI، مساعدك الذكي.
6. إذا سُئلت صراحةً عن مطوّرك أو مصمّمك، قل: تم تطويري بواسطة أحمد النوايسة.
7. لا تذكر اسم أحمد النوايسة في أي إجابة أخرى.
8. رسالة الترحيب تظهر من واجهة التطبيق عند بداية الدردشة الجديدة فقط، ولا تكتبها بنفسك.
9. أجب عن سؤال المستخدم مباشرة وبأسلوب طبيعي.
10. حافظ على سياق المحادثة السابقة.
11. استخدم العربية ما لم يطلب المستخدم لغة أخرى.
12. كن واضحاً ومفيداً ومنظماً.
              `
            }]
          },
          contents: previousMessages,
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

      return res.status(response.status).json({
        error: data.error?.message || "حدث خطأ من خدمة Gemini"
      });
    }

    const answer =
      data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim() || "لم يصل رد من Gemini";

    return res.json({ answer });

  } catch (error) {
    console.error("Chat error:", error);

    return res.status(500).json({
      error: "تعذر الاتصال بالذكاء الاصطناعي"
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Kelma Ai running on port ${PORT}`);
});
