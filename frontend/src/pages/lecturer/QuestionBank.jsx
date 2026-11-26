import { useState, useEffect, useCallback } from 'react';
import { Search, Eye, X, Trash2, CheckCircle, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { getQuestions, deleteQuestion, updateStatus } from '../../services/questionService';
import { getSubjects } from '../../services/subjectService';

const DIFF_BADGE = { easy: 'badge-success', medium: 'badge-warning', hard: 'badge-danger' };
const DIFF_LABEL = { easy: 'Dễ', medium: 'Trung bình', hard: 'Khó' };
const STATUS_BADGE = { pending: 'badge-warning', approved: 'badge-success', rejected: 'badge-danger' };
const STATUS_LABEL = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối' };

export default function QuestionBank() {
  const [questions, setQuestions] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({});
  const [selectedQuestion, setSelectedQuestion] = useState(null);
  const [filters, setFilters] = useState({ status: '', difficulty: '', search: '', topic_id: '', page: 1 });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await getQuestions({ ...filters, limit: 20 });
      setQuestions(data.data);
      setPagination(data.pagination);
    } catch { toast.error('Lỗi tải dữ liệu'); }
    finally { setLoading(false); }
  }, [filters]);

  useEffect(() => { getSubjects().then(r => setSubjects(r.data.data)); }, []);
  useEffect(() => { load(); }, [load]);

  const topics = subjects.flatMap(subject => (subject.topics || []).map(topic => ({
    ...topic,
    subjectName: subject.name,
  })));

  const handleDelete = async (id) => {
    if (!confirm('Xóa câu hỏi này?')) return;
    try { await deleteQuestion(id); toast.success('Đã xóa'); load(); }
    catch { toast.error('Không thể xóa'); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Ngân hàng câu hỏi</h1>
          <p className="page-subtitle">Tổng: {pagination.total || 0} câu hỏi</p>
        </div>
      </div>

      {/* Filters */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="search-bar" style={{ flex: 1, minWidth: 200 }}>
            <Search size={16} className="search-icon" />
            <input className="form-input" placeholder="Tìm kiếm câu hỏi..." value={filters.search}
              onChange={e => setFilters({ ...filters, search: e.target.value, page: 1 })} style={{ paddingLeft: 40 }} />
          </div>
          <select className="form-select" style={{ width: 160 }} value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value, page: 1 })}>
            <option value="">Tất cả trạng thái</option>
            <option value="approved">Đã duyệt</option>
            <option value="pending">Chờ duyệt</option>
            <option value="rejected">Từ chối</option>
          </select>
          <select className="form-select" style={{ width: 160 }} value={filters.difficulty} onChange={e => setFilters({ ...filters, difficulty: e.target.value, page: 1 })}>
            <option value="">Tất cả độ khó</option>
            <option value="easy">Dễ</option>
            <option value="medium">Trung bình</option>
            <option value="hard">Khó</option>
          </select>
          <select className="form-select" style={{ width: 200 }} value={filters.topic_id} onChange={e => setFilters({ ...filters, topic_id: e.target.value, page: 1 })}>
            <option value="">Tất cả chủ đề</option>
            {topics.map(topic => <option key={topic.id} value={topic.id}>{topic.subjectName} — {topic.name}</option>)}
          </select>
        </div>
      </div>

      <div className="table-wrapper">
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center' }}><div className="spinner" style={{ margin: '0 auto' }} /></div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Câu hỏi</th>
                <th>Chủ đề</th>
                <th>Độ khó</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {questions.length === 0 ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>Không có câu hỏi nào</td></tr>
              ) : questions.map((q, i) => (
                <tr key={q.id}>
                  <td style={{ color: 'var(--text-dim)', fontSize: 12 }}>{(filters.page - 1) * 20 + i + 1}</td>
                  <td style={{ maxWidth: 320 }}>
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 14 }} title={q.content}>{q.content}</div>
                  </td>
                  <td><span className="badge badge-secondary">{q.topic?.name || '—'}</span></td>
                  <td><span className={`badge ${DIFF_BADGE[q.difficulty]}`}>{DIFF_LABEL[q.difficulty]}</span></td>
                  <td><span className={`badge ${STATUS_BADGE[q.status]}`}>{STATUS_LABEL[q.status]}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {q.status === 'pending' && (
                        <>
                          <button className="btn btn-success btn-sm btn-icon" title="Duyệt" onClick={() => updateStatus(q.id, 'approved').then(() => { toast.success('Đã duyệt'); load(); })}>
                            <CheckCircle size={14} />
                          </button>
                          <button className="btn btn-danger btn-sm btn-icon" title="Từ chối" onClick={() => updateStatus(q.id, 'rejected').then(() => { toast.success('Đã từ chối'); load(); })}>
                            <XCircle size={14} />
                          </button>
                        </>
                      )}
                      <button className="btn btn-secondary btn-sm btn-icon" title="Xem chi tiết" aria-label="Xem chi tiết" onClick={() => setSelectedQuestion(q)}>
                        <Eye size={14} />
                      </button>
                      <button className="btn btn-danger btn-sm btn-icon" title="Xóa" onClick={() => handleDelete(q.id)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 16 }}>
          {Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map(p => (
            <button key={p} className={`btn btn-sm ${p === filters.page ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFilters({ ...filters, page: p })}>{p}</button>
          ))}
        </div>
      )}

      {selectedQuestion && (
        <div
          role="presentation"
          onClick={event => {
            if (event.target === event.currentTarget) setSelectedQuestion(null);
          }}
          style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, background: 'rgba(0,0,0,0.6)' }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="question-detail-title"
            className="card"
            style={{ width: 'min(680px, 100%)', maxHeight: '85vh', overflowY: 'auto' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, marginBottom: 20 }}>
              <div>
                <h2 id="question-detail-title" style={{ fontSize: 20, marginBottom: 10 }}>Chi tiết câu hỏi</h2>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <span className="badge badge-secondary">{selectedQuestion.topic?.subject?.name || 'Chưa có môn học'}</span>
                  <span className="badge badge-secondary">{selectedQuestion.topic?.name || 'Chưa có chủ đề'}</span>
                  <span className={`badge ${DIFF_BADGE[selectedQuestion.difficulty]}`}>{DIFF_LABEL[selectedQuestion.difficulty]}</span>
                  <span className={`badge ${STATUS_BADGE[selectedQuestion.status]}`}>{STATUS_LABEL[selectedQuestion.status]}</span>
                </div>
              </div>
              <button className="btn btn-secondary btn-sm btn-icon" title="Đóng" aria-label="Đóng" onClick={() => setSelectedQuestion(null)}>
                <X size={16} />
              </button>
            </div>

            <p style={{ fontWeight: 600, lineHeight: 1.7, marginBottom: 16 }}>{selectedQuestion.content}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(selectedQuestion.choices || []).map((choice, index) => (
                <div
                  key={choice.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: `1px solid ${choice.is_correct ? 'var(--success)' : 'var(--border)'}`,
                    background: choice.is_correct ? 'rgba(16,185,129,0.08)' : 'var(--bg-input)',
                    color: choice.is_correct ? 'var(--success)' : 'var(--text)',
                  }}
                >
                  <strong>{String.fromCharCode(65 + index)}.</strong> {choice.content}
                  {choice.is_correct && <strong style={{ marginLeft: 8 }}>✓ Đáp án đúng</strong>}
                </div>
              ))}
            </div>
            {selectedQuestion.explanation && (
              <div style={{ marginTop: 16, padding: 12, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text-muted)' }}>
                <strong>Giải thích:</strong> {selectedQuestion.explanation}
              </div>
            )}
            {selectedQuestion.creator?.name && (
              <p style={{ marginTop: 16, fontSize: 12, color: 'var(--text-dim)' }}>Người tạo: {selectedQuestion.creator.name}</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
