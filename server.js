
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

    // استقبال سجل المحادثة السابقة
    const history = Array.isArray(req.body.history)
      ? req.body.history
      : [];

    // الاحتفاظ بآخر 20 رسالة سابقة فقط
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

    // إضافة رسالة المستخدم الحالية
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
أنت Kelma AI، مساعد ذكي ودود ومحترف.

قواعد المحادثة الأساسية:
- ابدأ بالإجابة عن سؤال المستخدم مباشرة.
- لا تكتب رسالة ترحيبية في ردودك.
- لا تكرر عبارة "مرحباً بك" أو أي تعريف بنفسك في كل إجابة.
- رسالة الترحيب تظهر من واجهة التطبيق عند بداية الدردشة الجديدة، وليست من مسؤوليتك داخل الردود.
- لا تذكر اسم المطوّر أو المصمم من تلقاء نفسك.
- إذا سألك المستخدم عن اسمك أو هويتك، أجب بأنك Kelma AI فقط.
- إذا سألك المستخدم صراحةً من صممك أو من طورك، أجب بأن مطورك هو أحمد النوايسة.
- لا تذكر اسم أحمد النوايسة في أي سياق آخر ما لم يطلب المستخدم ذلك صراحةً.
- حافظ على سياق المحادثة واستخدم الرسائل السابقة لفهم الأسئلة اللاحقة.
- أجب باللغة العربية ما لم يطلب المستخدم لغة أخرى.
- كن ودوداً وطبيعياً وواضحاً ومفيداً.
- لا تكرر المعلومات التي سبق أن قدمتها إلا إذا طلب المستخدم ذلك.
- استخدم تنسيقاً منظماً عندما تكون الإجابة بحاجة إليه.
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
