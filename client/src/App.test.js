import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import App from './App';

jest.mock('axios', () => ({ post: jest.fn() }));

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
  window.history.replaceState({}, '', '/');
  jest.resetAllMocks();
});

test('shows the Sky Box home and its file actions', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false });
  await act(async () => render(<App />));

  expect(screen.getByRole('heading', { level: 1, name: /your files.*within reach/i })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /upload files/i })).toHaveAttribute('href', '/login');
  expect(screen.getByRole('link', { name: /browse files/i })).toHaveAttribute('href', '/login');
});

test('uploads the selected file while the legacy setup request is pending', async () => {
  window.history.replaceState({}, '', '/detail');
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ email: 'demo@example.test' }),
  });
  axios.post.mockImplementation(url => url.endsWith('/api/upload/user')
    ? new Promise(() => {})
    : Promise.resolve({ data: 'done' }));

  const { container } = render(<App />);
  const file = new File(['test'], 'example.txt', { type: 'text/plain' });
  fireEvent.change(container.querySelector('input[type=file]'), { target: { files: [file] } });

  const upload = screen.getByRole('button', { name: 'Upload file' });
  await waitFor(() => expect(upload).toBeEnabled());
  fireEvent.click(upload);

  expect(await screen.findByText('Upload complete.')).toBeInTheDocument();
  expect(axios.post.mock.calls[0][0]).toMatch(/\/api\/upload\/user$/);
  expect(axios.post.mock.calls[1][0]).toMatch(/\/api\/upload$/);
  expect(axios.post.mock.calls[1][1].get('file').name).toBe('example.txt');
});
