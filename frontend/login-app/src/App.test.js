import { render, screen } from '@testing-library/react';
import App from './App';

test('renders login page by default for unauthenticated users', () => {
  // Clear any stored token to simulate unauthenticated state
  localStorage.clear();
  render(<App />);
  // App routes to login for unauthenticated users
  expect(screen.getByText(/Login \/ Register/i)).toBeInTheDocument();
});
