const { Exam, ExamQuestion, Question, Choice, Subject, User, Topic } = require('../models');
const { Op } = require('sequelize');

// GET /api/exams
const getExams = async (req, res, next) => {
  try {
    const { status, subject_id } = req.query;
    const where = {};
    if (status) where.status = status;
    if (subject_id) where.subject_id = subject_id;
    if (req.user.role === 'lecturer') where.created_by = req.user.id;
    if (req.user.role === 'student') {
      const now = new Date();
      where[Op.and] = [
        { [Op.or]: [{ start_time: null }, { start_time: { [Op.lte]: now } }] },
        { [Op.or]: [{ end_time: null }, { end_time: { [Op.gt]: now } }] },
      ];
    }

    const exams = await Exam.findAll({
      where,
      include: [
        { model: Subject, as: 'subject' },
        { model: User, as: 'creator', attributes: ['id', 'name'] },
      ],
      order: [['createdAt', 'DESC']],
    });
    res.json({ success: true, data: exams });
  } catch (err) { next(err); }
};

// GET /api/exams/:id
const getExam = async (req, res, next) => {
  try {
    const exam = await Exam.findByPk(req.params.id, {
      include: [
        { model: Subject, as: 'subject' },
        { model: User, as: 'creator', attributes: ['id', 'name'] },
        {
          model: Question, as: 'questions',
          include: [{ model: Choice, as: 'choices' }, { model: Topic, as: 'topic' }],
        },
      ],
    });
    if (!exam) return res.status(404).json({ success: false, message: 'Bài thi không tồn tại' });
    res.json({ success: true, data: exam });
  } catch (err) { next(err); }
};

// POST /api/exams
const createExam = async (req, res, next) => {
  try {
    const {
      subject_id,
      title,
      description,
      duration_minutes,
      shuffle_questions,
      shuffle_choices,
      start_time,
      end_time,
      pass_score,
      question_ids,
      required_question_count,
      total_students_required,
    } = req.body;

    if (!Array.isArray(question_ids) || question_ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn ít nhất 1 câu hỏi' });
    }
    if (new Set(question_ids).size !== question_ids.length) {
      return res.status(400).json({ success: false, message: 'Không thể chọn trùng câu hỏi' });
    }
    const requiredCount = Number(required_question_count ?? question_ids.length);
    if (!Number.isInteger(requiredCount) || requiredCount < 1) {
      return res.status(400).json({ success: false, message: 'Số câu hỏi yêu cầu không hợp lệ' });
    }
    if (question_ids.length !== requiredCount) {
      return res.status(400).json({
        success: false,
        message: `Cần chọn đúng ${requiredCount} câu hỏi nhưng hiện có ${question_ids.length} câu`,
      });
    }
    const requiredStudents = Number(total_students_required);
    if (!Number.isSafeInteger(requiredStudents) || requiredStudents < 1 || requiredStudents > 2147483647) {
      return res.status(400).json({
        success: false,
        message: 'Tổng số sinh viên cần thi phải là số nguyên lớn hơn 0',
      });
    }
    if (!start_time || !end_time) {
      return res.status(400).json({
        success: false,
        message: 'Thời gian mở và thời gian đóng là bắt buộc',
      });
    }
    const startDate = new Date(start_time);
    const endDate = new Date(end_time);
    if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime()) || endDate <= startDate) {
      return res.status(400).json({
        success: false,
        message: 'Thời gian đóng phải sau thời gian mở',
      });
    }
    if (endDate.getTime() <= Date.now()) {
      return res.status(400).json({
        success: false,
        message: 'Thời gian đóng phải ở trong tương lai',
      });
    }
    
    const exam = await Exam.create({
      subject_id, title, description, duration_minutes,
      shuffle_questions, shuffle_choices, start_time, end_time, pass_score,
      total_students_required: requiredStudents,
      total_questions: question_ids?.length || 0,
      created_by: req.user.id,
      status: 'draft',
    });

    if (question_ids && question_ids.length > 0) {
      await ExamQuestion.bulkCreate(
        question_ids.map((qid, i) => ({ exam_id: exam.id, question_id: qid, order_index: i }))
      );
    }

    res.status(201).json({ success: true, data: exam, message: 'Tạo bài thi thành công' });
  } catch (err) { next(err); }
};

// PUT /api/exams/:id
const updateExam = async (req, res, next) => {
  try {
    const exam = await Exam.findOne({ where: { id: req.params.id, created_by: req.user.id } });
    if (!exam) return res.status(404).json({ success: false, message: 'Bài thi không tồn tại' });
    if (exam.status === 'active') {
      return res.status(400).json({ success: false, message: 'Không thể chỉnh sửa bài thi đang hoạt động' });
    }
    const { question_ids, ...rest } = req.body;
    if (Object.prototype.hasOwnProperty.call(rest, 'start_time') || Object.prototype.hasOwnProperty.call(rest, 'end_time')) {
      const startTime = Object.prototype.hasOwnProperty.call(rest, 'start_time') ? rest.start_time : exam.start_time;
      const endTime = Object.prototype.hasOwnProperty.call(rest, 'end_time') ? rest.end_time : exam.end_time;
      if (!startTime || !endTime) {
        return res.status(400).json({ success: false, message: 'Thời gian mở và thời gian đóng là bắt buộc' });
      }
      const startDate = new Date(startTime);
      const endDate = new Date(endTime);
      if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime()) || endDate <= startDate) {
        return res.status(400).json({ success: false, message: 'Thời gian mở và thời gian đóng hợp lệ là bắt buộc; giờ đóng phải sau giờ mở' });
      }
      if (endDate.getTime() <= Date.now()) {
        return res.status(400).json({ success: false, message: 'Thời gian đóng phải ở trong tương lai' });
      }
    }
    await exam.update({ ...rest, total_questions: question_ids?.length || exam.total_questions });
    if (question_ids) {
      await ExamQuestion.destroy({ where: { exam_id: exam.id } });
      await ExamQuestion.bulkCreate(question_ids.map((qid, i) => ({ exam_id: exam.id, question_id: qid, order_index: i })));
    }
    res.json({ success: true, data: exam });
  } catch (err) { next(err); }
};

// PATCH /api/exams/:id/activate
const activateExam = async (req, res, next) => {
  try {
    const exam = await Exam.findOne({ where: { id: req.params.id, created_by: req.user.id } });
    if (!exam) return res.status(404).json({ success: false, message: 'Bài thi không tồn tại' });
    if (exam.end_time && new Date(exam.end_time).getTime() <= Date.now()) {
      return res.status(400).json({ success: false, message: 'Đã quá thời gian đóng, không thể mở bài thi' });
    }
    await exam.update({ status: 'active' });
    res.json({ success: true, data: exam, message: 'Bài thi đã được kích hoạt' });
  } catch (err) { next(err); }
};

// PATCH /api/exams/:id/close
const closeExam = async (req, res, next) => {
  try {
    const exam = await Exam.findOne({ where: { id: req.params.id, created_by: req.user.id } });
    if (!exam) return res.status(404).json({ success: false, message: 'Bài thi không tồn tại' });
    if (exam.end_time && new Date(exam.end_time).getTime() <= Date.now()) {
      return res.status(400).json({ success: false, message: 'Đã quá thời gian đóng, không thể đóng bài thi' });
    }
    await exam.update({ status: 'closed' });
    res.json({ success: true, data: exam, message: 'Bài thi đã đóng' });
  } catch (err) { next(err); }
};

module.exports = { getExams, getExam, createExam, updateExam, activateExam, closeExam };
