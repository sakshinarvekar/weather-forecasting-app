// src/LoginPage.js
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (type) => {
    setError('');
    setLoading(true);
    const endpoint = type === 'register' ? 'register' : 'login';

    try {
      const res = await fetch(`${API_URL}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await res.json();

      if (data.success) {
        if (type === 'login') {
          // ✅ Store JWT token (not just a boolean flag)
          localStorage.setItem('token', data.token);
          localStorage.setItem('userName', data.userName || email.split('@')[0]);
          navigate('/');
        } else {
          alert('Registered successfully! Please log in.');
          navigate('/login');
        }
      } else {
        setError(data.error || 'Something went wrong');
      }
    } catch (err) {
      console.error(err);
      setError('Cannot connect to server. Is the backend running?');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: '2rem', maxWidth: '400px', margin: '0 auto' }}>
      <h2>Login / Register</h2>

      {error && (
        <div style={{ color: 'red', marginBottom: '1rem', padding: '8px', background: '#ffe0e0', borderRadius: '6px' }}>
          {error}
        </div>
      )}

      <input
        type="email"
        placeholder="Email"
        value={email}
        onChange={e => setEmail(e.target.value)}
        style={{ display: 'block', width: '100%', marginBottom: '12px', padding: '8px' }}
      />

      <input
        type="password"
        placeholder="Password (min 6 characters)"
        value={password}
        onChange={e => setPassword(e.target.value)}
        style={{ display: 'block', width: '100%', marginBottom: '16px', padding: '8px' }}
      />

      <button
        onClick={() => handleSubmit('login')}
        disabled={loading}
        style={{ marginRight: '10px', padding: '8px 16px' }}
      >
        {loading ? 'Loading...' : 'Login'}
      </button>

      <button
        onClick={() => handleSubmit('register')}
        disabled={loading}
        style={{ padding: '8px 16px' }}
      >
        {loading ? 'Loading...' : 'Register'}
      </button>
    </div>
  );
};

export default LoginPage;
