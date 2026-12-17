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
      return res.status(400).json({ error: "اكتب رسالتك أولاً" });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "مفتاح Gemini غير مضبوط على الخادم" });
    }

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY
        },
        body: JSON.stringify({
        contents: [{
  parts: [{
    text: "أنت Kelma Ai، المساعد الذكي الرسمي لتطبيق Kelma Ai، من تطوير أحمد النوايسة. عندما يسألك المستخدم من أنت، عرّف بنفسك باسم Kelma Ai، ولا تقل إنك Google أو Gemini. أجب باللغة العربية ما لم يطلب المستخدم لغة أخرى.\n\nرسالة المستخدم: " + message
  }]
}]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "حدث خطأ من خدمة Gemini"
      });
    }

    const answer =
      data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("") || "لم يصل رد من Gemini";

    res.json({ answer });
  } catch (error) {
    res.status(500).json({ error: "تعذر الاتصال بالذكاء الاصطناعي" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Kelma Ai running on port ${PORT}`));
