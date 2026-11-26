const express = require('express');
const router = express.Router();
const multer = require('multer');
const { generateQuestions, extractAndGenerate } = require('../controllers/aiController');
const { authenticate, requireRole } = require('../middlewares/auth.middleware');

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    const extension = file.originalname.toLowerCase().split('.').pop();
    const allowedTypes = {
      pdf: ['application/pdf'],
      txt: ['text/plain'],
      docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    };
    if (allowedTypes[extension]?.includes(file.mimetype)) cb(null, true);
    else {
      const error = new Error('Chỉ hỗ trợ file PDF, DOCX và TXT');
      error.code = 'UNSUPPORTED_FILE_TYPE';
      cb(error);
    }
  },
});

router.use(authenticate, requireRole('lecturer', 'admin'));
router.post('/generate', generateQuestions);
router.post('/extract', upload.single('file'), extractAndGenerate);

module.exports = router;
