import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, Mail, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import { getSocialLoginUrl, login } from '../../services/authService';
import useAuthStore from '../../store/authStore';

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { setAuth } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ email: '', password: '' });

  useEffect(() => {
    const error = searchParams.get('oauth_error');
    if (!error) return;
    toast.error(error === 'configuration'
      ? 'Đăng nhập mạng xã hội chưa được cấu hình.'
      : 'Đăng nhập mạng xã hội thất bại. Vui lòng thử lại.');
    searchParams.delete('oauth_error');
    setSearchParams(searchParams, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await login(form);
      setAuth(data.data.user, data.data.accessToken, data.data.refreshToken);
      toast.success(`Chào mừng, ${data.data.user.name}!`);
      navigate(data.data.user.role === 'lecturer' ? '/lecturer' : '/student');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Đăng nhập thất bại');
    } finally { setLoading(false); }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 56, height: 56, borderRadius: 16, background: 'linear-gradient(135deg, var(--primary), var(--primary-dark))', marginBottom: 16 }}>
            <BookOpen size={28} color="#fff" />
          </div>
          <h1>QuizAI</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>Ôn tập thông minh cùng AI</p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Email</label>
            <div style={{ position: 'relative' }}>
              <Mail size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
              <input className="form-input" style={{ paddingLeft: 38 }} type="email" placeholder="email@example.com" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Mật khẩu</label>
            <div style={{ position: 'relative' }}>
              <Lock size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
              <input className="form-input" style={{ paddingLeft: 38 }} type="password" placeholder="Nhập mật khẩu" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} required />
            </div>
          </div>

          <button type="submit" className="btn btn-primary btn-block btn-lg" style={{ marginTop: 8 }} disabled={loading}>
            {loading ? <div className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} /> : 'Đăng nhập'}
          </button>
        </form>

        <div className="divider" />
        <p style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 13, marginBottom: 14 }}>Hoặc đăng nhập bằng</p>
        <div style={{ display: 'flex', gap: 10 }}>
          <a className="btn btn-secondary btn-block" href={getSocialLoginUrl('google')} style={{ justifyContent: 'center' }}>
            <span aria-hidden="true" style={{ fontWeight: 800, color: '#4285f4' }}>G</span> Google
          </a>
          <a className="btn btn-secondary btn-block" href={getSocialLoginUrl('facebook')} style={{ justifyContent: 'center' }}>
            <span aria-hidden="true" style={{ fontWeight: 800, color: '#1877f2' }}>f</span> Facebook
          </a>
        </div>

        {import.meta.env.DEV && (
          <div style={{ marginTop: 24, padding: 16, background: 'var(--bg-input)', borderRadius: 8, border: '1px solid var(--border)' }}>
            <p style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 8, fontWeight: 600 }}>DEMO ACCOUNTS</p>
            {[
              { label: 'Giảng viên', email: 'lecturer@demo.com', pw: '123456' },
              { label: 'Sinh viên', email: 'student@demo.com', pw: '123456' },
            ].map(d => (
              <div key={d.email} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{d.label}: {d.email}</span>
                <button className="btn btn-secondary btn-sm" onClick={() => setForm({ email: d.email, password: d.pw })}>Dùng</button>
              </div>
            ))}
          </div>
        )}

        <p style={{ textAlign: 'center', marginTop: 20, fontSize: 14, color: 'var(--text-muted)' }}>
          Chưa có tài khoản?{' '}
          <Link to="/register" style={{ color: 'var(--primary-light)', fontWeight: 600 }}>Đăng ký ngay</Link>
        </p>
      </div>
    </div>
  );
}
