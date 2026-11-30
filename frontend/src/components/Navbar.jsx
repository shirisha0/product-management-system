import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Package, Users, LogOut, ShieldCheck, Crown, Eye } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const location = useLocation();

  return (
    <header className={`navbar ${isAdmin ? 'role-admin' : 'role-user'}`}>
      <div className="navbar-inner">
        <Link to="/products" className="brand">
          <ShieldCheck size={20} />
          <span>SecurePMS</span>
        </Link>

        <nav className="nav-links">
          <Link
            to="/products"
            className={`nav-link ${location.pathname === '/products' ? 'active' : ''}`}
          >
            <Package size={16} />
            Products
          </Link>
          {isAdmin && (
            <Link
              to="/users"
              className={`nav-link ${location.pathname === '/users' ? 'active' : ''}`}
            >
              <Users size={16} />
              Users
            </Link>
          )}
        </nav>

        <div className="nav-user">
          <span className={`role-badge ${isAdmin ? 'admin' : 'user'}`}>
            {isAdmin ? <Crown size={13} /> : <Eye size={13} />}
            {isAdmin ? 'Admin' : 'User'}
          </span>
          <span className="user-name">{user?.name}</span>
          <button type="button" className="btn-ghost" onClick={logout} title="Logout">
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
