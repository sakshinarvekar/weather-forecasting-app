// src/Navbar.js
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaUserCircle } from 'react-icons/fa';

const Navbar = () => {
  const navigate = useNavigate();
  const [userName, setUserName] = useState(null);

  useEffect(() => {
    // ✅ Check for JWT token (not just isLoggedIn flag)
    const token = localStorage.getItem('token');
    const name = localStorage.getItem('userName');
    if (token && name) {
      setUserName(name);
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('userName');
    localStorage.removeItem('favorites');
    setUserName(null);
    navigate('/login');
  };

  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between',
      padding: '10px 20px', background: '#f0f0f0', alignItems: 'center'
    }}>
      <h2 style={{ cursor: 'pointer', margin: 0 }} onClick={() => navigate('/')}>
        Weather App
      </h2>

      <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
        <button
          onClick={() => navigate('/favorites')}
          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px' }}
        >
          Favorites
        </button>

        {userName ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FaUserCircle size={24} />
            <span style={{ fontSize: '16px' }}>{userName}</span>
            <button
              onClick={handleLogout}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px' }}
            >
              Logout
            </button>
          </div>
        ) : (
          <button
            onClick={() => navigate('/login')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px' }}
          >
            Login
          </button>
        )}
      </div>
    </div>
  );
};

export default Navbar;
