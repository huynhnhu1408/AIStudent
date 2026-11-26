import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { getMe } from '../../services/authService';
import useAuthStore from '../../store/authStore';

export default function OAuthCallback() {
  const navigate = useNavigate();
  const setAuth = useAuthStore(state => state.setAuth);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const finishLogin = async () => {
      const params = new URLSearchParams(window.location.hash.slice(1));
      const accessToken = params.get('accessToken');
      const refreshToken = params.get('refreshToken');
      window.history.replaceState(null, '', window.location.pathname);

      if (!accessToken || !refreshToken) {
        toast.error('Đăng nhập mạng xã hội thất bại. Vui lòng thử lại.');
        navigate('/login', { replace: true });
        return;
      }

      try {
        localStorage.setItem('accessToken', accessToken);
        const { data } = await getMe();
        setAuth(data.data, accessToken, refreshToken);
        toast.success(`Chào mừng, ${data.data.name}!`);
        navigate(data.data.role === 'lecturer' ? '/lecturer' : '/student', { replace: true });
      } catch {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        toast.error('Không thể hoàn tất đăng nhập. Vui lòng thử lại.');
        navigate('/login', { replace: true });
      }
    };

    finishLogin();
  }, [navigate, setAuth]);

  return <div className="loading-overlay"><div style={{ textAlign: 'center' }}><div className="spinner" style={{ margin: '0 auto 16px' }} /><p style={{ color: 'var(--text-muted)' }}>Đang hoàn tất đăng nhập...</p></div></div>;
}
