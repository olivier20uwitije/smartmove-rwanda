import api from './api';

export async function getApiHealth() {
  const { data } = await api.get('/health');
  return data?.data ?? null;
}
