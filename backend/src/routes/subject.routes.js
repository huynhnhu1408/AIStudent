const express = require('express');
const router = express.Router();
const multer = require('multer');
const { getSubjects, getSubject, createSubject, updateSubject, deleteSubject, createTopic, updateTopic, deleteTopic } = require('../controllers/subjectController');
const { authenticate, requireRole } = require('../middlewares/auth.middleware');

const subjectCoverUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const supportedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (supportedTypes.includes(file.mimetype)) return callback(null, true);
    const error = new Error('Ảnh bìa chỉ hỗ trợ định dạng JPG, PNG, GIF hoặc WEBP');
    error.code = 'UNSUPPORTED_FILE_TYPE';
    callback(error);
  },
});

router.use(authenticate);

router.get('/', getSubjects);
router.get('/:id', getSubject);
router.post('/', requireRole('lecturer', 'admin'), subjectCoverUpload.single('cover'), createSubject);
router.put('/:id', requireRole('lecturer', 'admin'), subjectCoverUpload.single('cover'), updateSubject);
router.delete('/:id', requireRole('lecturer', 'admin'), deleteSubject);
router.post('/:id/topics', requireRole('lecturer', 'admin'), createTopic);

const topicRouter = express.Router();
topicRouter.put('/:id', authenticate, requireRole('lecturer', 'admin'), updateTopic);
topicRouter.delete('/:id', authenticate, requireRole('lecturer', 'admin'), deleteTopic);

module.exports = { subjectRouter: router, topicRouter };
