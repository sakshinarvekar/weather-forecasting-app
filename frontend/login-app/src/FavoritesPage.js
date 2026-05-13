import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from './Navbar';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const FavoritePage = () => {
  const [cityData, setCityData] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }
    loadFavorites(token);
  }, []);

  const loadFavorites = async (token) => {
    try {
      // ✅ Fetch favorites from backend DB (not just localStorage)
      const res = await fetch(`${API_URL}/favorites`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('token');
        navigate('/login');
        return;
      }

      const data = await res.json();
      const favs = data.favorites || [];

      // Sync to localStorage for offline access
      localStorage.setItem('favorites', JSON.stringify(favs));

      // Fetch temperatures for each favorite city
      await fetchCityTemperatures(favs, token);
    } catch (err) {
      console.error('Error loading favorites:', err);
      // Fallback to localStorage if backend is down
      const saved = JSON.parse(localStorage.getItem('favorites') || '[]');
      await fetchCityTemperatures(saved, token);
    } finally {
      setLoading(false);
    }
  };

  const fetchCityTemperatures = async (cities, token) => {
    if (cities.length === 0) {
      setCityData([]);
      return;
    }

    try {
      const promises = cities.map(async (city) => {
        // Geocode first
        const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`);
        const geoData = await geoRes.json();

        if (geoData.results && geoData.results.length > 0) {
          const { latitude, longitude, timezone } = geoData.results[0];

          // ✅ Weather via backend (JWT protected + Memcached cached)
          const weatherRes = await fetch(
            `${API_URL}/weather?lat=${latitude}&lon=${longitude}&timezone=${encodeURIComponent(timezone)}&city=${encodeURIComponent(city)}`,
            { headers: { 'Authorization': `Bearer ${token}` } }
          );
          const weatherData = await weatherRes.json();
          const temp = weatherData.current?.temperature_2m;
          return { city, temp };
        } else {
          return { city, temp: null };
        }
      });

      const results = await Promise.all(promises);
      setCityData(results);
    } catch (err) {
      console.error('Error fetching temperatures:', err);
    }
  };

  const removeFavorite = async (city) => {
    const token = localStorage.getItem('token');
    try {
      await fetch(`${API_URL}/favorites/${encodeURIComponent(city)}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      const updated = cityData.filter(item => item.city !== city);
      setCityData(updated);

      const favList = updated.map(item => item.city);
      localStorage.setItem('favorites', JSON.stringify(favList));
    } catch (err) {
      console.error('Error removing favorite:', err);
    }
  };

  return (
    <div>
      <Navbar />
      <h1 style={{ fontSize: '22px', marginTop: '20px', padding: '0 20px' }}>My Favorite Cities</h1>

      {loading ? (
        <p style={{ padding: '20px' }}>Loading favorites...</p>
      ) : (
        <ul style={{ fontSize: '16px', padding: '0 20px', listStyle: 'none' }}>
          {cityData.length === 0 ? (
            <p>No favorites yet. Search for a city and click ❤️ to save it!</p>
          ) : (
            cityData.map((item, idx) => (
              <li
                key={idx}
                style={{
                  marginBottom: '10px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: '#f9f9f9',
                  padding: '10px',
                  borderRadius: '8px'
                }}
              >
                <span>
                  {item.city} — {item.temp !== null ? `${Math.round(item.temp)}°C` : 'N/A'}
                </span>
                <span
                  onClick={() => removeFavorite(item.city)}
                  style={{ fontSize: '18px', color: '#ff4d4d', cursor: 'pointer', padding: '4px' }}
                  title="Remove"
                >
                  ❌
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
};

export default FavoritePage;
