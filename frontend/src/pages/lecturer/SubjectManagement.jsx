import { useState, useEffect, useRef } from 'react';
import { Plus, Trash2, BookOpen, Tag, ImagePlus, X, ChevronDown, Pencil, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { getSubjects, createSubject, updateSubject, deleteSubject, createTopic, getSubjectCoverUrl } from '../../services/subjectService';

const normalizeSearchText = value => value
  .toLocaleLowerCase('vi')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/g, 'd');

export default function SubjectManagement() {
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [form, setForm] = useState({ name: '', description: '' });
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState('');
  const [topicForm, setTopicForm] = useState({});
  const coverInputRef = useRef(null);

  useEffect(() => {
    if (!coverFile) {
      setCoverPreview('');
      return undefined;
    }
    const previewUrl = URL.createObjectURL(coverFile);
    setCoverPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [coverFile]);

  const load = async () => {
    try { const { data } = await getSubjects(); setSubjects(data.data); }
    catch { toast.error('Không thể tải môn học'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleSaveSubject = async (e) => {
    e.preventDefault();
    try {
      const subjectData = new FormData();
      subjectData.append('name', form.name.trim());
      subjectData.append('description', form.description.trim());
      if (coverFile) subjectData.append('cover', coverFile);
      if (editingId) {
        await updateSubject(editingId, subjectData);
        toast.success('Cập nhật môn học thành công');
      } else {
        await createSubject(subjectData);
        toast.success('Tạo môn học thành công');
      }
      setShowAdd(false);
      setEditingId(null);
      setForm({ name: '', description: '' });
      setCoverFile(null);
      if (coverInputRef.current) coverInputRef.current.value = '';
      load();
    } catch (err) { toast.error(err.response?.data?.message || 'Lỗi'); }
  };

  const resetSubjectForm = () => {
    setShowAdd(false);
    setEditingId(null);
    setForm({ name: '', description: '' });
    setCoverFile(null);
    if (coverInputRef.current) coverInputRef.current.value = '';
  };

  const openAddForm = () => {
    if (showAdd) {
      resetSubjectForm();
      return;
    }
    setEditingId(null);
    setForm({ name: '', description: '' });
    setCoverFile(null);
    setShowAdd(true);
  };

  const handleEditSubject = (subject) => {
    setEditingId(subject.id);
    setForm({ name: subject.name, description: subject.description || '' });
    setCoverFile(null);
    if (coverInputRef.current) coverInputRef.current.value = '';
    setShowAdd(true);
  };

  const handleCoverSelect = (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      setCoverFile(null);
      return;
    }
    const supportedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (!supportedTypes.includes(file.type)) {
      toast.error('Ảnh bìa chỉ hỗ trợ định dạng JPG, PNG, GIF hoặc WEBP');
      event.target.value = '';
      setCoverFile(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ảnh bìa không được vượt quá 5 MB');
      event.target.value = '';
      setCoverFile(null);
      return;
    }
    setCoverFile(file);
  };

  const handleDeleteSubject = async (id) => {
    if (!confirm('Xóa môn học này?')) return;
    try { await deleteSubject(id); toast.success('Đã xóa'); load(); }
    catch { toast.error('Không thể xóa'); }
  };

  const handleAddTopic = async (subjectId) => {
    const name = topicForm[subjectId];
    if (!name?.trim()) return;
    try {
      await createTopic(subjectId, { name });
      toast.success('Thêm chủ đề thành công');
      setTopicForm({ ...topicForm, [subjectId]: '' });
      load();
    } catch { toast.error('Lỗi'); }
  };

  const searchTerm = normalizeSearchText(search.trim());
  const filteredSubjects = subjects.filter(subject => {
    if (!searchTerm) return true;
    return normalizeSearchText(subject.name || '').includes(searchTerm);
  });
  const editingSubject = subjects.find(subject => subject.id === editingId);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Môn học & Chủ đề</h1>
          <p className="page-subtitle">Quản lý danh sách môn học và chủ đề</p>
        </div>
        <button className="btn btn-primary" onClick={openAddForm}>
          <Plus size={16} /> Thêm môn học
        </button>
      </div>

      {showAdd && (
        <div className="card" style={{ marginBottom: 20 }}>
          <h3 style={{ fontWeight: 700, marginBottom: 16 }}>{editingId ? 'Chỉnh sửa môn học' : 'Thêm môn học mới'}</h3>
          <form onSubmit={handleSaveSubject}>
            <div className="form-group">
              <label className="form-label">Tên môn học *</label>
              <input className="form-input" placeholder="VD: Lập trình Web" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div className="form-group">
              <label className="form-label">Mô tả</label>
              <textarea className="form-textarea" rows={2} placeholder="Mô tả ngắn..." value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <ImagePlus size={14} /> Ảnh bìa môn học (JPG, PNG, GIF, WEBP — tối đa 5 MB)
              </label>
              <div className="subject-file-picker">
                <input
                  id="subject-cover-file"
                  className="subject-file-input"
                  type="file"
                  ref={coverInputRef}
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  onChange={handleCoverSelect}
                />
                <label className="btn btn-secondary subject-file-button" htmlFor="subject-cover-file">
                  <ImagePlus size={16} /> Chọn ảnh
                </label>
                <span className="subject-file-name" title={coverFile?.name || 'Chưa chọn ảnh'}>
                  {coverFile?.name || 'Chưa chọn ảnh'}
                </span>
              </div>
              {(coverPreview || editingSubject?.cover_image) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12 }}>
                  <img
                    src={coverPreview || getSubjectCoverUrl(editingSubject.cover_image)}
                    alt="Xem trước ảnh bìa"
                    style={{ width: 96, height: 64, objectFit: 'cover', borderRadius: 8 }}
                  />
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => {
                    setCoverFile(null);
                    if (coverInputRef.current) coverInputRef.current.value = '';
                  }} disabled={!coverFile}>
                    <X size={14} /> Bỏ ảnh
                  </button>
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              <button type="submit" className="btn btn-primary">{editingId ? 'Lưu thay đổi' : 'Tạo môn học'}</button>
              <button type="button" className="btn btn-secondary" onClick={resetSubjectForm}>Hủy</button>
            </div>
          </form>
        </div>
      )}

      {subjects.length > 0 && (
        <div className="search-bar subject-search">
          <Search size={16} className="search-icon" />
          <input
            className="form-input"
            type="search"
            placeholder="Tìm theo tên môn học..."
            aria-label="Tìm môn học theo tên"
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><div className="spinner" /></div>
      ) : subjects.length === 0 ? (
        <div className="empty-state card">
          <BookOpen size={48} />
          <h3>Chưa có môn học nào</h3>
          <p>Nhấn &quot;Thêm môn học&quot; để bắt đầu</p>
        </div>
      ) : filteredSubjects.length === 0 ? (
        <div className="empty-state card">
          <Search size={36} />
          <h3>Không tìm thấy môn học</h3>
          <p>Thử tìm bằng tên môn học khác.</p>
        </div>
      ) : (
        <div className="subject-grid">
          {filteredSubjects.map(subject => (
            <article key={subject.id} className="card subject-card">
              <div className="subject-card-image">
                  {subject.cover_image ? (
                    <img className="subject-card-cover" src={getSubjectCoverUrl(subject.cover_image)} alt={`Ảnh bìa ${subject.name}`} />
                  ) : (
                    <div className="subject-cover-placeholder" style={{ background: `linear-gradient(145deg, ${subject.color || '#6366f1'}66, var(--bg-input))` }}>
                      <BookOpen size={48} color={subject.color || '#6366f1'} strokeWidth={1.5} />
                    </div>
                  )}
                <div className="subject-card-actions">
                  <button className="btn btn-secondary btn-sm btn-icon" aria-label={`Chỉnh sửa môn ${subject.name}`} title="Chỉnh sửa môn học" onClick={() => handleEditSubject(subject)}>
                    <Pencil size={14} />
                  </button>
                  <button className="btn btn-danger btn-sm btn-icon" aria-label={`Xóa môn ${subject.name}`} title="Xóa môn học" onClick={() => handleDeleteSubject(subject.id)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <button
                type="button"
                className="subject-card-summary"
                aria-expanded={expandedId === subject.id}
                onClick={() => setExpandedId(expandedId === subject.id ? null : subject.id)}
              >
                <span className="subject-card-name">{subject.name}</span>
                <span className="subject-card-meta">
                  {subject.topics?.length || 0} chủ đề
                  <ChevronDown size={16} className={expandedId === subject.id ? 'subject-card-chevron expanded' : 'subject-card-chevron'} />
                </span>
              </button>

              {expandedId === subject.id && (
                <div className="subject-topic-panel">
                  <div className="subject-topic-list">
                    {subject.topics?.map(t => (
                      <span key={t.id} className="badge badge-primary" style={{ padding: '6px 12px', fontSize: 13 }}>
                        <Tag size={12} /> {t.name}
                      </span>
                    ))}
                  </div>
                  <div className="subject-topic-form">
                    <input className="form-input" placeholder="Tên chủ đề mới..." value={topicForm[subject.id] || ''} onChange={e => setTopicForm({ ...topicForm, [subject.id]: e.target.value })}
                      onKeyDown={e => e.key === 'Enter' && handleAddTopic(subject.id)} />
                    <button className="btn btn-primary" onClick={() => handleAddTopic(subject.id)}><Plus size={14} /> Thêm</button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
