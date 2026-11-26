const { Attempt, AttemptAnswer, Exam, Question, Topic, Subject } = require('../models');
const { Op } = require('sequelize');

const saveLatestAttempt = (attemptsByStudent, attempt, passScore) => {
  const timestamp = new Date(attempt.started_at || attempt.createdAt).getTime() || 0;
  const previous = attemptsByStudent.get(attempt.student_id);
  if (!previous || timestamp > previous.timestamp ||
    (timestamp === previous.timestamp && attempt.id > previous.attempt.id)) {
    attemptsByStudent.set(attempt.student_id, { attempt, timestamp, passScore });
  }
};

// GET /api/stats/me — student stats
const getMyStats = async (req, res, next) => {
  try {
    const attempts = await Attempt.findAll({
      where: { student_id: req.user.id, status: { [Op.in]: ['submitted', 'timed_out'] } },
      include: [
        { model: Exam, as: 'exam' },
        {
          model: AttemptAnswer,
          as: 'answers',
          attributes: ['is_correct'],
          include: [{
            model: Question,
            as: 'question',
            attributes: ['topic_id'],
            include: [{
              model: Topic,
              as: 'topic',
              attributes: ['id', 'name'],
              include: [{ model: Subject, as: 'subject', attributes: ['name'] }],
            }],
          }],
        },
      ],
      order: [['createdAt', 'ASC']],
    });

    const totalAttempts = attempts.length;
    const avgScore = totalAttempts ? Math.round(attempts.reduce((s, a) => s + a.score, 0) / totalAttempts) : 0;
    const passed = attempts.filter(a => a.score >= (a.exam?.pass_score ?? 50)).length;

    const scoreHistory = attempts.map(a => ({
      date: a.submitted_at || a.createdAt,
      score: a.score,
      exam_title: a.exam?.title,
    }));

    const topics = new Map();
    for (const attempt of attempts) {
      for (const answer of attempt.answers || []) {
        const topic = answer.question?.topic;
        if (!topic) continue;

        if (!topics.has(topic.id)) {
          topics.set(topic.id, {
            id: topic.id,
            name: topic.name,
            subjectName: topic.subject?.name || 'Môn học không xác định',
            totalQuestions: 0,
            correct: 0,
          });
        }

        const topicStats = topics.get(topic.id);
        topicStats.totalQuestions += 1;
        if (answer.is_correct) topicStats.correct += 1;
      }
    }

    const topicResults = Array.from(topics.values())
      .map(topic => ({
        ...topic,
        incorrect: topic.totalQuestions - topic.correct,
        accuracy: Math.round((topic.correct / topic.totalQuestions) * 100),
      }))
      .sort((a, b) => a.subjectName.localeCompare(b.subjectName, 'vi') || a.name.localeCompare(b.name, 'vi'));

    res.json({
      success: true,
      data: {
        totalAttempts,
        avgScore,
        passed,
        failed: totalAttempts - passed,
        scoreHistory,
        topicResults,
      },
    });
  } catch (err) { next(err); }
};

// GET /api/stats/exam/:id — lecturer view class results
const getExamStats = async (req, res, next) => {
  try {
    const exam = await Exam.findByPk(req.params.id);
    if (!exam) return res.status(404).json({ success: false, message: 'Bài thi không tồn tại' });
    const attempts = await Attempt.findAll({ where: { exam_id: req.params.id } });

    const completedAttempts = attempts.filter(a => ['submitted', 'timed_out'].includes(a.status));
    const scores = completedAttempts.map(a => a.score);
    const avg = scores.length ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length) : 0;
    const distribution = { '0-49': 0, '50-69': 0, '70-89': 0, '90-100': 0 };
    scores.forEach(s => {
      if (s < 50) distribution['0-49']++;
      else if (s < 70) distribution['50-69']++;
      else if (s < 90) distribution['70-89']++;
      else distribution['90-100']++;
    });

    const latestByStudent = new Map();
    attempts.forEach(attempt => saveLatestAttempt(latestByStudent, attempt, exam.pass_score));
    const latestAttempts = Array.from(latestByStudent.values()).map(item => item.attempt);
    const latestCompleted = latestAttempts.filter(attempt => ['submitted', 'timed_out'].includes(attempt.status));
    const inProgress = latestAttempts.filter(attempt => attempt.status === 'in_progress').length;
    const passed = latestCompleted.filter(attempt => attempt.score >= (exam.pass_score ?? 50)).length;
    const totalStudentsRequired = exam.total_students_required || 0;
    const taken = new Set(attempts.map(attempt => attempt.student_id)).size;
    const notTaken = totalStudentsRequired > 0 ? Math.max(totalStudentsRequired - taken, 0) : null;
    const expired = exam.end_time && new Date(exam.end_time).getTime() <= Date.now();
    const defaultFailed = expired && notTaken !== null ? notTaken : 0;

    res.json({
      success: true,
      data: {
        totalStudents: taken,
        totalStudentsRequired,
        notTaken,
        defaultFailed,
        expired: Boolean(expired),
        inProgress,
        totalAttempts: completedAttempts.length,
        passed,
        failed: latestCompleted.length - passed + defaultFailed,
        avgScore: avg,
        distribution,
        attempts: completedAttempts,
      },
    });
  } catch (err) { next(err); }
};

// GET /api/stats/lecturer — aggregate results for the current lecturer
const getLecturerStats = async (req, res, next) => {
  try {
    const exams = await Exam.findAll({
      where: req.user.role === 'lecturer' ? { created_by: req.user.id } : {},
      attributes: ['id', 'title', 'pass_score', 'subject_id', 'total_students_required', 'end_time'],
      include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }],
    });
    const examIds = exams.map(exam => exam.id);
    const attempts = examIds.length
      ? await Attempt.findAll({ where: { exam_id: { [Op.in]: examIds } } })
      : [];
    const examById = new Map(exams.map(exam => [exam.id, exam]));
    const subjects = new Map();
    const examResults = new Map();

    for (const exam of exams) {
      examResults.set(exam.id, {
        id: exam.id,
        title: exam.title,
        totalStudentsRequired: exam.total_students_required,
        endTime: exam.end_time,
        studentIds: new Set(),
        latestAttempts: new Map(),
      });
      if (!subjects.has(exam.subject_id)) {
        subjects.set(exam.subject_id, {
          id: exam.subject_id,
          name: exam.subject?.name || 'Môn học không xác định',
          studentIds: new Set(),
          latestAttempts: new Map(),
        });
      }
    }

    for (const attempt of attempts) {
      const exam = examById.get(attempt.exam_id);
      if (!exam) continue;

      const examStats = examResults.get(exam.id);
      examStats.studentIds.add(attempt.student_id);
      saveLatestAttempt(examStats.latestAttempts, attempt, exam.pass_score);

      const subjectStats = subjects.get(exam.subject_id);
      subjectStats.studentIds.add(attempt.student_id);
      saveLatestAttempt(subjectStats.latestAttempts, attempt, exam.pass_score);
    }

    const inProgressStudentIds = new Set();
    const subjectResults = Array.from(subjects.values()).map(subjectStats => {
      let passed = 0;
      let failed = 0;
      let inProgress = 0;

      for (const { attempt, passScore } of subjectStats.latestAttempts.values()) {
        if (attempt.status === 'in_progress') {
          inProgress++;
          inProgressStudentIds.add(attempt.student_id);
        } else if (['submitted', 'timed_out'].includes(attempt.status)) {
          if (attempt.score >= (passScore ?? 50)) passed++;
          else failed++;
        }
      }

      return {
        id: subjectStats.id,
        name: subjectStats.name,
        totalStudents: subjectStats.studentIds.size,
        inProgress,
        passed,
        failed,
      };
    }).sort((a, b) => a.name.localeCompare(b.name, 'vi'));

    const examResultsList = Array.from(examResults.values()).map(examStats => {
      let inProgress = 0;
      let passed = 0;
      let failed = 0;

      for (const { attempt, passScore } of examStats.latestAttempts.values()) {
        if (attempt.status === 'in_progress') inProgress++;
        else if (['submitted', 'timed_out'].includes(attempt.status)) {
          if (attempt.score >= (passScore ?? 50)) passed++;
          else failed++;
        }
      }

      const totalStudentsRequired = examStats.totalStudentsRequired || 0;
      const taken = examStats.studentIds.size;
      const notTaken = totalStudentsRequired > 0 ? Math.max(totalStudentsRequired - taken, 0) : null;
      const expired = examStats.endTime && new Date(examStats.endTime).getTime() <= Date.now();
      const defaultFailed = expired && notTaken !== null ? notTaken : 0;
      return {
        id: examStats.id,
        title: examStats.title,
        totalStudentsRequired,
        taken,
        notTaken,
        inProgress,
        passed,
        failed: failed + defaultFailed,
        defaultFailed,
        expired: Boolean(expired),
      };
    });

    res.json({
      success: true,
      data: {
        totalStudents: new Set(attempts.map(attempt => attempt.student_id)).size,
        inProgress: inProgressStudentIds.size,
        subjects: subjectResults,
        exams: examResultsList,
      },
    });
  } catch (err) { next(err); }
};

module.exports = { getMyStats, getExamStats, getLecturerStats };
