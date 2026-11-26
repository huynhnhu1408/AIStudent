import { useState, useEffect } from 'react';
import { FileQuestion, BookOpen, Sparkles, CheckSquare, TrendingUp, Clock, Users } from 'lucide-react';
import { getSubjects } from '../../services/subjectService';
import { getQuestions } from '../../services/questionService';
import { getExams } from '../../services/examService';
import { getLecturerStats } from '../../services/statsService';
import useAuthStore from '../../store/authStore';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';

export default function LecturerDashboard() {
  const { user } = useAuthStore();
  const [stats, setStats] = useState({ subjects: 0, questions: 0, pending: 0, exams: 0, totalStudents: 0, inProgress: 0 });
  const [recentExams, setRecentExams] = useState([]);
  const [subjectOutcomes, setSubjectOutcomes] = useState([]);

  useEffect(() => {
    Promise.all([
      getSubjects(),
      getQuestions({ limit: 1 }),
      getQuestions({ status: 'pending', limit: 1 }),
      getExams(),
      getLecturerStats(),
    ]).then(([s, q, p, e, lecturerStats]) => {
      const outcomes = lecturerStats.data.data;
      setStats({
        subjects: s.data.data.length,
        questions: q.data.pagination?.total || 0,
        pending: p.data.pagination?.total || 0,
        exams: e.data.data.length,
        totalStudents: outcomes.totalStudents,
        inProgress: outcomes.inProgress,
      });
      setRecentExams(e.data.data.slice(0, 5));
      setSubjectOutcomes(outcomes.subjects);
    }).catch(error => {
      toast.error(error.response?.data?.message || 'Không thể tải dữ liệu tổng quan');
    });
  }, []);

  const statCards = [
    { label: 'Môn học', value: stats.subjects, icon: BookOpen, color: '#6366f1', bg: 'rgba(99,102,241,0.1)' },
    { label: 'Câu hỏi', value: stats.questions, icon: FileQuestion, color: '#06b6d4', bg: 'rgba(6,182,212,0.1)' },
    { label: 'Chờ duyệt', value: stats.pending, icon: CheckSquare, color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
    { label: 'Bài thi', value: stats.exams, icon: TrendingUp, color: '#10b981', bg: 'rgba(16,185,129,0.1)' },
    { label: 'Sinh viên tham gia', value: stats.totalStudents, icon: Users, color: '#3b82f6', bg: 'rgba(59,130,246,0.1)' },
    { label: 'Đang làm bài', value: stats.inProgress, icon: Clock, color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  ];

  const statusMap = { draft: { label: 'Nháp', class: 'badge-secondary' }, active: { label: 'Đang mở', class: 'badge-success' }, closed: { label: 'Đã đóng', class: 'badge-danger' }, expired: { label: 'Hết hạn', class: 'badge-danger' } };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Xin chào, {user?.name}! 👋</h1>
          <p className="page-subtitle">Tổng quan hoạt động giảng dạy của bạn</p>
        </div>
        <Link to="/lecturer/ai-generate" className="btn btn-primary">
          <Sparkles size={16} /> Tạo câu hỏi AI
        </Link>
      </div>

      <div className="stats-grid">
        {statCards.map(s => (
          <div key={s.label} className="stat-card" style={{ '--accent-color': s.color }}>
            <div className="stat-icon" style={{ background: s.bg }}>
              <s.icon size={22} color={s.color} />
            </div>
            <div className="stat-value">{s.value}</div>
            <div className="stat-label">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="card" style={{ marginBottom: 24 }}>
          <h3 style={{ fontWeight: 700, marginBottom: 16, fontSize: 16 }}>📋 Bài thi gần đây</h3>
          {recentExams.length === 0 ? (
            <div className="empty-state" style={{ padding: 20 }}>
              <p style={{ fontSize: 13 }}>Chưa có bài thi nào</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentExams.map(exam => {
                const expired = exam.end_time && new Date(exam.end_time).getTime() <= Date.now();
                const status = expired ? statusMap.expired : statusMap[exam.status];
                return (
                  <div key={exam.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 500 }}>{exam.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                        <Clock size={12} /> {exam.duration_minutes} phút · {exam.total_questions} câu
                      </div>
                    </div>
                    <span className={`badge ${status?.class}`}>{status?.label}</span>
                  </div>
                );
              })}
            </div>
          )}
      </div>

      <div className="card" style={{ marginBottom: 24 }}>
        <h3 style={{ fontWeight: 700, marginBottom: 8, fontSize: 16 }}>📊 Kết quả theo môn học</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: 12, marginBottom: 16 }}>
          Mỗi sinh viên được tính một lần theo bài thi mới nhất trong từng môn.
        </p>
        {subjectOutcomes.length === 0 ? (
          <div className="empty-state" style={{ padding: 20 }}><p style={{ fontSize: 13 }}>Chưa có dữ liệu bài thi</p></div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead><tr><th>Môn học</th><th>Tổng sinh viên</th><th>Đang làm</th><th>Đạt</th><th>Rớt</th></tr></thead>
              <tbody>
                {subjectOutcomes.map(subject => (
                  <tr key={subject.id}>
                    <td>{subject.name}</td>
                    <td>{subject.totalStudents}</td>
                    <td>{subject.inProgress}</td>
                    <td>{subject.passed}</td>
                    <td>{subject.failed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
