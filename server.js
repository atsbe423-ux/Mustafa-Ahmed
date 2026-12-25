
const express = require('express');
const path = require('path');
const os = require('os');
const fs = require('fs/promises');
const multer = require('multer');
const { GoogleGenAI } = require('@google/genai');

const app = express();

app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.post('/api/chat', upload.single('file'), async (req, res) => {
  let tempPath;

  try {
    const message = String(req.body?.message || '').trim();
    const file = req.file;
    const apiKey = process.env.GEMINI_API_KEY;

    if (!message && !file) {
      return res.status(400).json({
        error: 'اكتب سؤالك أو أرفق ملفاً.'
      });
    }

    if (!apiKey) {
      return res.status(503).json({
        error: 'مفتاح Gemini غير موجود.'
      });
    }

    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.GEMINI_MODEL;

    const input = [{
      type: 'text',
      text: message || 'حلل الملف المرفق واشرح محتواه بالعربية.'
    }];

    if (file) {
      const mime = file.mimetype;
      const name = file.originalname.toLowerCase();

      if (['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
        input.push({
          type: 'image',
          data: file.buffer.toString('base64'),
          mime_type: mime
        });
      } else if (mime === 'application/pdf' || name.endsWith('.pdf')) {
        tempPath = path.join(os.tmpdir(), `masroofi-${Date.now()}.pdf`);
        await fs.writeFile(tempPath, file.buffer);

        const uploaded = await ai.files.upload({
          file: tempPath,
          config: { mimeType: 'application/pdf' }
        });

        input.push({
          type: 'document',
          uri: uploaded.uri,
          mime_type: 'application/pdf'
        });
      } else if (
        mime === 'text/plain' ||
        name.endsWith('.txt') ||
        name.endsWith('.md')
      ) {
        input.push({
          type: 'text',
          text: '\nمحتوى الملف:\n' + file.buffer.toString('utf8').slice(0, 30000)
        });
      } else {
        return res.status(400).json({
          error: 'الصيغ المدعومة: JPG وPNG وWEBP وPDF وTXT وMD.'
        });
      }
    }

    const result = await ai.interactions.create({
      model,
      input,
      store: false
    });

    const reply = result.output_text ||
      (result.steps || [])
        .filter(s => s.type === 'model_output')
        .flatMap(s => s.content || [])
        .filter(p => p.type === 'text')
        .map(p => p.text)
        .join('\n');

    return res.json({
      reply: reply || 'لم يصل رد من النموذج.'
    });

  } catch (error) {
    console.error('Masroofi error:', error);
    return res.status(500).json({
      error: error.message || 'حدث خطأ أثناء معالجة الملف.'
    });
  } finally {
    if (tempPath) {
      await fs.unlink(tempPath).catch(() => {});
    }
  }
});

const port = process.env.PORT || 3000;
app.listen(port, '0.0.0.0', () => {
  console.log(`Masroofi running on ${port}`);
});
