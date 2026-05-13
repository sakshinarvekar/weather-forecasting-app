import React, { useState } from 'react';
import { MdFavoriteBorder, MdFavorite } from 'react-icons/md';
import { useNavigate } from 'react-router-dom';
import Navbar from './Navbar';
import './App.css';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const HomePage = () => {
  const [cityInput, setCityInput] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [selectedCity, setSelectedCity] = useState(null);
  const [forecast, setForecast] = useState(null);
  const [hourlyData, setHourlyData] = useState([]);
  const [toastMessage, setToastMessage] = useState('');
  const [cacheInfo, setCacheInfo] = useState(null); // ✅ Shows cache hit/miss for demo
  const navigate = useNavigate();

  const showToast = (message) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage(''), 2500);
  };

  // ─── City Autocomplete (Open-Meteo Geocoding — public, no auth needed) ───────
  const autocompleteCity = async (e) => {
    const input = e.target.value.trim();
    setCityInput(input);
    setSuggestions([]);
    if (input.length < 2) return;

    try {
      const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(input)}&count=5`);
      const data = await res.json();
      if (data.results) setSuggestions(data.results);
    } catch (err) {
      console.error('Autocomplete error:', err);
    }
  };

  // ─── Weather Fetch — goes through backend (JWT protected + Memcached cached) ──
  const getWeather = async () => {
    setForecast(null);
    setHourlyData([]);
    setCacheInfo(null);

    const cityName = cityInput.split(',')[0].trim();
    if (!cityInput) return;

    // Check for token
    const token = localStorage.getItem('token');
    if (!token) {
      alert('Please login to view weather forecasts.');
      navigate('/login');
      return;
    }

    try {
      // Step 1: Geocode the city (public API — no auth needed)
      let geo;
      if (selectedCity && selectedCity.name.toLowerCase() === cityName.toLowerCase()) {
        geo = selectedCity;
      } else {
        const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=1`);
        const geoData = await geoRes.json();
        if (!geoData.results || geoData.results.length === 0) {
          showToast('City not found. Try another name.');
          return;
        }
        geo = geoData.results[0];
      }

      const { latitude, longitude, name, country, timezone } = geo;

      // Step 2: Fetch weather through our backend (JWT auth + Memcached caching)
      const weatherRes = await fetch(
        `${API_URL}/weather?lat=${latitude}&lon=${longitude}&timezone=${encodeURIComponent(timezone)}&city=${encodeURIComponent(name)}`,
        {
          headers: {
            'Authorization': `Bearer ${token}` // ✅ JWT token in header
          }
        }
      );

      if (weatherRes.status === 401 || weatherRes.status === 403) {
        localStorage.removeItem('token');
        alert('Session expired. Please login again.');
        navigate('/login');
        return;
      }

      const data = await weatherRes.json();
      setCacheInfo(data.fromCache ? '⚡ Served from Memcached cache' : '🌐 Fetched from Open-Meteo API');

      // Step 3: Parse weather data
      const dateObj = new Date();
      const dateStr = dateObj.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'long' });

      const forecastData = {
        name,
        country,
        dateStr,
        current: Math.round(data.current.temperature_2m),
        feelsLike: Math.round(data.current.apparent_temperature),
        high: Math.round(data.daily.temperature_2m_max[0]),
        low: Math.round(data.daily.temperature_2m_min[0]),
        wind: Math.round(data.current.wind_speed_10m),
      };

      setForecast(forecastData);

      const now = new Date();
      const today = data.daily.time[0];
      const allHours = data.hourly.time.map((t, i) => ({
        time: t,
        temp: data.hourly.temperature_2m[i],
        feels: data.hourly.apparent_temperature[i],
        code: data.hourly.weathercode[i],
      }));

      const fromNow = allHours
        .filter(h => new Date(h.time) >= now && h.time.startsWith(today))
        .slice(0, 24);
      setHourlyData(fromNow);
    } catch (err) {
      console.error(err);
      showToast('Error fetching weather. Please try again.');
    }
  };

  const scrollHourly = (direction) => {
    const container = document.getElementById('hourScrollContainer');
    container.scrollBy({ left: direction * 150, behavior: 'smooth' });
  };

  const getWeatherIcon = (code) => {
    if (code === 0) return '☀️';
    if ([1, 2].includes(code)) return '🌤️';
    if (code === 3) return '☁️';
    if ([45, 48].includes(code)) return '🌫️';
    if ([51, 53, 55].includes(code)) return '🌦️';
    if ([61, 63, 65, 80, 81, 82].includes(code)) return '🌧️';
    if ([71, 73, 75, 77].includes(code)) return '❄️';
    if ([95, 96, 99].includes(code)) return '⛈️';
    return '🌡️';
  };

  // ─── Favorites — now saved to DB via backend ──────────────────────────────
  const handleFavoriteToggle = async (cityName) => {
    const token = localStorage.getItem('token');
    if (!token) {
      alert('Please login first!');
      navigate('/login');
      return;
    }

    const savedFavorites = JSON.parse(localStorage.getItem('favorites') || '[]');
    const isFav = savedFavorites.includes(cityName);

    try {
      if (isFav) {
        // Remove from DB
        await fetch(`${API_URL}/favorites/${encodeURIComponent(cityName)}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const updated = savedFavorites.filter(c => c !== cityName);
        localStorage.setItem('favorites', JSON.stringify(updated));
        showToast(`Removed ${cityName} from favorites ❌`);
      } else {
        // Add to DB
        await fetch(`${API_URL}/favorites`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ city: cityName })
        });
        const updated = [...savedFavorites, cityName];
        localStorage.setItem('favorites', JSON.stringify(updated));
        showToast(`Added ${cityName} to favorites ❤️`);
      }
    } catch (err) {
      console.error('Favorites error:', err);
      showToast('Error updating favorites');
    }
  };

  const isFavorite = (cityName) => {
    const savedFavorites = JSON.parse(localStorage.getItem('favorites') || '[]');
    return savedFavorites.includes(cityName);
  };

  return (
    <div className="app">
      <Navbar />

      <h1 style={{ fontSize: '22px' }}>Weather Forecast</h1>
      <input
        type="text"
        value={cityInput}
        onChange={autocompleteCity}
        placeholder="Enter city name"
      />
      <ul>
        {suggestions.map((city, i) => (
          <li
            key={i}
            onClick={() => {
              setCityInput(`${city.name}, ${city.country}`);
              setSuggestions([]);
              setSelectedCity(city);
            }}
            style={{ cursor: 'pointer' }}
          >
            {city.name}, {city.country}
          </li>
        ))}
      </ul>
      <button onClick={getWeather}>Search</button>

      {/* ✅ Cache indicator — great to show in video walkthrough */}
      {cacheInfo && (
        <div style={{
          fontSize: '12px', color: '#666', marginTop: '6px',
          padding: '4px 8px', background: '#f0f0f0', borderRadius: '4px', display: 'inline-block'
        }}>
          {cacheInfo}
        </div>
      )}

      {forecast && (
        <div className="forecast">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: '500' }}>{forecast.name}, {forecast.country}</h2>
            <button
              onClick={() => handleFavoriteToggle(forecast.name)}
              style={{ border: 'none', background: 'none', cursor: 'pointer' }}
              title={isFavorite(forecast.name) ? 'Remove from favorites' : 'Add to favorites'}
            >
              {isFavorite(forecast.name)
                ? <MdFavorite size={22} color="red" />
                : <MdFavoriteBorder size={22} />}
            </button>
          </div>

          <div className="day" style={{ fontSize: '15px' }}>
            {forecast.dateStr}<br />
            {forecast.current}°C • Feels like {forecast.feelsLike}°<br />
            Wind: {forecast.wind} km/h<br />
            High: {forecast.high}° • Low: {forecast.low}°
            <div style={{ fontSize: '24px', marginTop: '6px' }}>{getWeatherIcon(hourlyData[0]?.code)}</div>
          </div>
        </div>
      )}

      {hourlyData.length > 0 && (
        <div className="hourly">
          <h3 style={{ fontSize: '16px' }}>Hourly Forecast</h3>
          <div className="hourly-wrapper">
            <button className="scroll-btn" onClick={() => scrollHourly(-1)}>&#8592;</button>
            <div id="hourScrollContainer" className="hour-scroll">
              {hourlyData.map((h, i) => {
                const hourDate = new Date(h.time);
                const hourLabel = i === 0 ? 'Now' : hourDate.toLocaleTimeString('en-US', { hour: 'numeric', hour12: true });
                return (
                  <div key={i} className={`hour-box${i === 0 ? ' now' : ''}`}>
                    <div className="hour-label">{hourLabel}</div>
                    <div className="hour-icon">{getWeatherIcon(h.code)}</div>
                    <div className="hour-temp">{Math.round(h.temp)}°</div>
                    <div className="hour-feels">Feels {Math.round(h.feels)}°</div>
                  </div>
                );
              })}
            </div>
            <button className="scroll-btn" onClick={() => scrollHourly(1)}>&#8594;</button>
          </div>
        </div>
      )}

      {toastMessage && (
        <div style={{
          position: 'fixed', bottom: '30px', left: '50%', transform: 'translateX(-50%)',
          backgroundColor: 'red', color: 'white', padding: '10px 20px',
          borderRadius: '20px', fontSize: '16px', fontWeight: 'bold', zIndex: 9999
        }}>
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default HomePage;
