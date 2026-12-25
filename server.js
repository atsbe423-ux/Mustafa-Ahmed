
const express = require('express');
const path = require('path');

const app = express();

app.use(express.json({ limit: '1mb' }));

// تشغيل واجهة التطبيق من مجلد public
app.use(express.static(path.join(__dirname, 'public')));

// الصفحة الرئيسية
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// محادثة الذكاء الاصطناعي
app.post('/api/chat', async (req, res) => {
  try {
    const message = String(req.body?.message || '').trim();

    if (!message) {
      return res.status(400).json({ error: 'اكتب سؤالك أولاً.' });
    }

    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(503).json({
        error: 'لم يتم إعداد GEMINI_API_KEY في إعدادات الخادم.'
      });
    }

    const model = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';

    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          model,
          input: message,
          store: false
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      const errorMessage =
        data.error?.message || data.message || 'خطأ من Gemini API';

      return res.status(response.status).json({
        error: errorMessage
      });
    }

    const chunks = [];

    for (const step of (data.steps || [])) {
      if (step.type === 'model_output') {
        for (const part of (step.content || [])) {
          if (part.type === 'text' && part.text) {
            chunks.push(part.text);
          }
        }
      }
    }

    const reply =
      chunks.join('\n').trim() || data.output_text || '';

    return res.json({
      reply: reply || 'وصل رد فارغ من النموذج.'
    });

  } catch (error) {
    return res.status(500).json({
      error: 'تعذر الاتصال بالخادم: ' + error.message
    });
  }
});

const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`Masroofi running on ${port}`);
});
