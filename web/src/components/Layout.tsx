import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout(): void {
    logout();
    navigate('/');
  }

  return (
    <div className="app">
      <header className="header">
        <Link to="/" className="logo">
          🐩 Груминг-салон
        </Link>

        <nav className="nav">
          <NavLink to="/" end>
            Запись
          </NavLink>
          {user && (
            <NavLink to="/account">Личный кабинет</NavLink>
          )}
          {user?.role === 'ADMIN' && <NavLink to="/admin">Админ-панель</NavLink>}
        </nav>

        <div className="header-right">
          {user ? (
            <>
              <span className="user-name">{user.name}</span>
              <button type="button" className="btn btn-ghost" onClick={handleLogout}>
                Выйти
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost">
                Войти
              </Link>
              <Link to="/register" className="btn btn-primary">
                Регистрация
              </Link>
            </>
          )}
        </div>
      </header>

      <main className="main">{children}</main>

      <footer className="footer">
        <span className="muted">Учёт записей в собачью парикмахерскую</span>
      </footer>
    </div>
  );
}